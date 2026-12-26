// ts/admin/index.ts (se sirve como /js/admin/index.js): listado de "Gestión de mensajes".
/* exported irAPagina, editarFila */ // se llaman desde onclick en el HTML generado

/** Fila del listado (POST /api/messages sin messageCompleto). */
type MensajeListado = Pick<Mensaje, 'id' | 'title' | 'estado' | 'compartido' | 'created_at' | 'link_song'> & { propio: boolean };

let currentPage = 1;
let entriesPerPage = 10;
// Mensajes propios: los que otros comparten se ven en el inicio y no se pueden editar.
let misMensajes: MensajeListado[] = [];
let idUsuarioA: number | null = null;

const tbodyMessages = document.getElementById("tbody-messages");
const tableSearchInput = document.getElementById('table-search') as HTMLInputElement;
const entriesPerPageSelect = document.getElementById('entries-per-page') as HTMLSelectElement | null;
const paginationControls = document.getElementById("pagination-controls");
const gmEmpty = document.getElementById("gm-empty");
const gmEmptyTitle = document.getElementById("gm-empty-title")!;
const gmEmptyText = document.getElementById("gm-empty-text")!;
const gmTableWrap = document.querySelector(".gm-table-wrap table");

const btnAgregar = document.getElementById('btn-agregar');
const btnAgregarEmpty = document.getElementById('btn-agregar-empty');
const btnBuscarForm = document.getElementById('btn-buscar');
const btnLimpiar = document.getElementById('btn-limpiar');
const btnExportar = document.getElementById('btn-exportar');

const statTotal = document.getElementById('stat-total');
const statActivos = document.getElementById('stat-activos');
const statCompartidos = document.getElementById('stat-compartidos');

const filterEstado = document.getElementById('filter-estado') as HTMLSelectElement | null;
const filterStartDate = document.getElementById('filter-start-date') as HTMLInputElement | null;
const filterEndDate = document.getElementById('filter-end-date') as HTMLInputElement | null;
const btnAplicarFiltros = document.getElementById('btn-aplicar-filtros');

document.addEventListener("DOMContentLoaded", async () => {
    cargarUsuarioDesdeSessionStorage();

    if (!idUsuarioA) return; // core/shell.ts recupera la sesión o lleva al ingreso

    try {
        const response = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({idUsuario: idUsuarioA})
        });

        const datos: { messages?: MensajeListado[] } = await response.json();
        if (response.ok) {
            misMensajes = (datos.messages || []).filter(m => m.propio);
            actualizarEstadisticas(misMensajes);
            // Cargar la primera página
            cargarCatalogo();
        } else {
            mostrarVacio('No se pudieron cargar tus mensajes', window.gmTextoError!(response.status, null, 'Recarga la página para intentarlo de nuevo.'));
        }

    } catch (error) {
        console.error('Error al cargar los datos:', error);
        mostrarVacio('No se pudieron cargar tus mensajes', 'Revisa tu conexión y recarga la página.');
    }

    // Botón Agregar (header y estado vacío)
    [btnAgregar, btnAgregarEmpty].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => {
                window.location.href = '/admin/creacionmensajes';
            });
        }
    });

    // Botón Buscar
    if (btnBuscarForm) {
        btnBuscarForm.addEventListener('click', () => {
            cargarCatalogo();
        });
    }

    if (btnAplicarFiltros) {
        btnAplicarFiltros.addEventListener('click', () => {
            cargarCatalogo();
        });
    }

    // Buscar también al presionar Enter en el campo
    if (tableSearchInput) {
        tableSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                cargarCatalogo();
            }
        });
    }

    // Botón Limpiar
    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', () => {
            tableSearchInput.value = "";
            if (filterEstado) filterEstado.value = "";
            if (filterStartDate) filterStartDate.value = "";
            if (filterEndDate) filterEndDate.value = "";
            cargarCatalogo();
        });
    }

    // Botón Exportar
    if (btnExportar) {
        btnExportar.addEventListener('click', exportarCsv);
    }

    // Cambio de número de filas por página
    if (entriesPerPageSelect) {
        entriesPerPageSelect.addEventListener('change', () => {
            entriesPerPage = parseInt(entriesPerPageSelect.value);
            cargarCatalogo();
        });
    }
});




// 🔹 Renderiza la tabla con los datos recibidos
function renderizarTabla(dataToRender: MensajeListado[]): void {
    if (!tbodyMessages) return;
    tbodyMessages.innerHTML = "";

    const hayDatos = dataToRender.length > 0;
    if (gmTableWrap) gmTableWrap.classList.toggle("d-none", !hayDatos);
    if (gmEmpty) gmEmpty.classList.toggle("d-none", hayDatos);

    if (!hayDatos) {
        if (misMensajes.length > 0) mostrarVacio('Ningún mensaje coincide', 'Cambia la búsqueda o limpia los filtros.');
        else mostrarVacio('Aún no tienes mensajes', 'Crea tu primer mensaje para generar su enlace y código QR.', true);
        return;
    }

    dataToRender.forEach(item => {
        const tr = document.createElement("tr");

        // Botón editar
        const celdaBoton = tr.insertCell();
        celdaBoton.className = "gm-col-edit";
        celdaBoton.innerHTML = `
            <button onclick="editarFila('${item.id}')" type="button" class="btn btn-sm btn-outline-primary" title="Editar mensaje">
                <i class="fa-solid fa-pen"></i>
            </button>`;

        const tdDescripcion = document.createElement("td");
        tdDescripcion.textContent = item.title ?? "";

        const tdCompartido = document.createElement("td");
        tdCompartido.innerHTML = item.compartido
            ? `<span class="gm-badge gm-badge-compartido">Compartido</span>`
            : `<span class="gm-badge gm-badge-privado">Privado</span>`;

        const tdEstado = document.createElement("td");
        tdEstado.innerHTML = item.estado
            ? `<span class="gm-badge gm-badge-activo">Activo</span>`
            : `<span class="gm-badge gm-badge-inactivo">Inactivo</span>`;

        tr.appendChild(celdaBoton);
        tr.appendChild(tdDescripcion);
        tr.appendChild(tdCompartido);
        tr.appendChild(tdEstado);

        tbodyMessages!.appendChild(tr);
    });
}


function mostrarVacio(titulo: string, texto: string, ofrecerCrear = false): void {
    gmEmptyTitle.textContent = titulo;
    gmEmptyText.textContent = texto;
    btnAgregarEmpty?.classList.toggle("d-none", !ofrecerCrear);
    gmTableWrap?.classList.add("d-none");
    gmEmpty?.classList.remove("d-none");
}


// 🔹 Calcula y pinta el resumen de estadísticas del header
function actualizarEstadisticas(data: MensajeListado[]): void {
    if (!statTotal || !statActivos || !statCompartidos) return;

    const total = data.length;
    const activos = data.filter(item => item.estado).length;
    const compartidos = data.filter(item => item.compartido).length;

    statTotal.textContent = String(total);
    statActivos.textContent = String(activos);
    statCompartidos.textContent = String(compartidos);
}


// 🔹 Mensajes que cumplen la búsqueda y los filtros de la pantalla
function mensajesFiltrados(): MensajeListado[] {
    const search = tableSearchInput.value.trim().toLowerCase();

    return misMensajes.filter(item => {
        const title = (item.title || '').toLowerCase();
        const matchesSearch = title.includes(search);

        const matchesEstado = !filterEstado || !filterEstado.value ||
            (filterEstado.value === 'activo' && Boolean(item.estado)) ||
            (filterEstado.value === 'inactivo' && !item.estado) ||
            (filterEstado.value === 'compartido' && Boolean(item.compartido)) ||
            (filterEstado.value === 'privado' && !item.compartido);

        const createdAt = item.created_at ? new Date(item.created_at) : null;
        const start = filterStartDate && filterStartDate.value ? new Date(filterStartDate.value + 'T00:00:00') : null;
        const end = filterEndDate && filterEndDate.value ? new Date(filterEndDate.value + 'T23:59:59') : null;
        const matchesStartDate = !start || !createdAt || createdAt >= start;
        const matchesEndDate = !end || !createdAt || createdAt <= end;

        return matchesSearch && matchesEstado && matchesStartDate && matchesEndDate;
    });
}


// 🔹 Pinta una página del listado
function cargarCatalogo(page = 1): void {
    currentPage = page;
    const datosFiltrados = mensajesFiltrados();

    // Calcular datos para la página
    const start = (page - 1) * entriesPerPage;
    const end = start + entriesPerPage;
    const datosPagina = datosFiltrados.slice(start, end);

    // Renderizar tabla y paginación
    renderizarTabla(datosPagina);
    actualizarPaginacion(datosFiltrados.length);
}


// 🔹 Control de paginación
function actualizarPaginacion(totalItems: number): void {
    if (!paginationControls) return;
    paginationControls.innerHTML = "";
    const totalPages = Math.ceil(totalItems / entriesPerPage);

    if (totalPages <= 1) return;

    // Botón anterior
    const liPrev = document.createElement("li");
    liPrev.classList.add("page-item");
    if (currentPage === 1) liPrev.classList.add("disabled");
    liPrev.innerHTML = `<a class="page-link" href="#" onclick="irAPagina(${currentPage - 1}); return false;">&laquo;</a>`;
    paginationControls.appendChild(liPrev);

    // Máximo 5 páginas visibles
    const maxPagesToShow = 5;
    let startPage = Math.max(currentPage - Math.floor(maxPagesToShow / 2), 1);
    const endPage = Math.min(startPage + maxPagesToShow - 1, totalPages);

    if (endPage - startPage < maxPagesToShow - 1) {
        startPage = Math.max(endPage - maxPagesToShow + 1, 1);
    }

    // Números de página
    for (let i = startPage; i <= endPage; i++) {
        const li = document.createElement("li");
        li.classList.add("page-item");
        if (i === currentPage) li.classList.add("active");
        li.innerHTML = `<a class="page-link" href="#" onclick="irAPagina(${i}); return false;">${i}</a>`;
        paginationControls.appendChild(li);
    }

    // Botón siguiente
    const liNext = document.createElement("li");
    liNext.classList.add("page-item");
    if (currentPage === totalPages) liNext.classList.add("disabled");
    liNext.innerHTML = `<a class="page-link" href="#" onclick="irAPagina(${currentPage + 1}); return false;">&raquo;</a>`;
    paginationControls.appendChild(liNext);
}


function irAPagina(page: number): void {
    if (page < 1 || page > Math.ceil(mensajesFiltrados().length / entriesPerPage)) return;
    cargarCatalogo(page);
}


// 🔹 Descarga en CSV los mensajes que se están viendo (con la búsqueda y los filtros)
function exportarCsv(): void {
    // Un texto que empieza por = + - @ sería una fórmula para Excel: el apóstrofo lo evita.
    const celda = (valor: string) => `"${valor.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const filas = mensajesFiltrados().map(m => [
        m.title || '',
        m.compartido ? 'Compartido' : 'Privado',
        m.estado ? 'Activo' : 'Inactivo',
        m.created_at ? new Date(m.created_at).toLocaleDateString('es-CO') : ''
    ]);
    const csv = [['Título', 'Compartido', 'Estado', 'Creado'], ...filas].map(fila => fila.map(celda).join(';')).join('\r\n');

    // La marca inicial (BOM) hace que Excel lea bien las tildes.
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'mis-mensajes.csv';
    enlace.click();
    URL.revokeObjectURL(url);
}



// 🔹 Redirección para editar fila
function editarFila(id: number | string): void {
    window.location.href = `/admin/creacionmensajes?id=${id}`;
}


// 📌 Cargar usuario desde sessionStorage
function cargarUsuarioDesdeSessionStorage(): void {
    const storedInfoUsuario = sessionStorage.getItem('infoUsuario');
    if (storedInfoUsuario) {
        try {
            const infoUsuario: InfoUsuario = JSON.parse(storedInfoUsuario);
            idUsuarioA = infoUsuario.id || null;
        } catch (error) {
            console.error("Error al parsear infoUsuario:", error);
        }
    }
}
