// ts/admin/contenedores.ts (se sirve como /js/admin/contenedores.js): panel de contenedores.
// Un contenedor agrupa varios mensajes propios bajo un mismo enlace y código QR.

interface Contenedor {
    id: number;
    user_id: number;
    title: string;
    description: string | null;
    estado: boolean;
    theme: string | null;
    hash_link_id: string | null;
    link: string | null;
    qr_code: string | null;
    created_at: string;
    message_ids: number[];
}

type MensajePropio = Pick<Mensaje, 'id' | 'title' | 'estado' | 'theme' | 'created_at'>;

interface RespuestaContenedores {
    success: boolean;
    error?: string;
    containers?: Contenedor[];
    messages?: MensajePropio[];
}

interface RespuestaGuardar {
    success: boolean;
    error?: string;
    container?: Contenedor;
}

(function () {
    let contenedores: Contenedor[] = [];
    let mensajes: MensajePropio[] = [];
    let editando: Contenedor | null = null;
    let seleccion: number[] = [];
    let aEliminar: Contenedor | null = null;
    // Cambia cada vez que se abre el formulario: un guardado lento no toca el siguiente.
    let apertura = 0;

    const grid = document.getElementById('ct-grid')!;
    const vacio = document.getElementById('ct-empty')!;

    // Deshabilitados hasta tener la lista de mensajes que se pueden elegir.
    const botonesNuevo = ['btn-nuevo', 'btn-nuevo-empty'].map((id) => document.getElementById(id) as HTMLButtonElement);

    const form = document.getElementById('formContenedor') as HTMLFormElement;
    const tituloModal = document.getElementById('modalContenedorLabel')!;
    const inputTitulo = document.getElementById('ct-title') as HTMLInputElement;
    const inputDescripcion = document.getElementById('ct-description') as HTMLTextAreaElement;
    const inputEstado = document.getElementById('ct-estado') as HTMLInputElement;
    const inputBuscar = document.getElementById('ct-search') as HTMLInputElement;
    const listaDisponibles = document.getElementById('ct-disponibles')!;
    const disponiblesVacio = document.getElementById('ct-disponibles-vacio')!;
    const listaSeleccionados = document.getElementById('ct-seleccionados')!;
    const seleccionadosVacio = document.getElementById('ct-seleccionados-vacio')!;
    const contador = document.getElementById('ct-count')!;
    const errorForm = document.getElementById('ct-error')!;
    const btnGuardar = document.getElementById('btn-guardar') as HTMLButtonElement;

    const apariencia = window.gmApariencia!;
    const vistaPrevia = document.getElementById('ct-preview')!;
    const previaNombre = document.getElementById('ct-preview-name')!;
    const previaTitulo = document.getElementById('ct-preview-title')!;
    const previaDescripcion = document.getElementById('ct-preview-description')!;
    const previaLista = document.getElementById('ct-preview-list')!;
    const selectorTemas = apariencia.crearSelectorTemas(document.getElementById('ct-themes')!, 'ct-theme', (_tema, muestra) => {
        pintarTemaPrevia();
        window.gmMotion?.destello(muestra);
    });

    const qrImg = document.getElementById('qr-img') as HTMLImageElement;
    const qrTitulo = document.getElementById('modalQrLabel')!;
    const qrLink = document.getElementById('qr-link') as HTMLAnchorElement;
    const qrCopy = document.getElementById('qr-copy') as HTMLButtonElement;
    const qrDownload = document.getElementById('qr-download') as HTMLAnchorElement;
    const qrOpen = document.getElementById('qr-open') as HTMLAnchorElement;

    const eliminarNombre = document.getElementById('eliminar-nombre')!;
    const btnConfirmarEliminar = document.getElementById('btn-confirmar-eliminar') as HTMLButtonElement;

    const modalContenedor = new bootstrap.Modal(document.getElementById('modalContenedor')!);
    const modalQr = new bootstrap.Modal(document.getElementById('modalQr')!);
    const modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar')!);

    function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, texto?: string): HTMLElementTagNameMap[K] {
        const nodo = document.createElement(tag);
        if (className) nodo.className = className;
        if (texto !== undefined) nodo.textContent = texto;
        return nodo;
    }

    function icono(clase: string): HTMLElement {
        const i = el('i', clase);
        i.setAttribute('aria-hidden', 'true');
        return i;
    }

    function boton(clase: string, iconoClase: string, texto: string, titulo?: string): HTMLButtonElement {
        const b = el('button', clase);
        b.type = 'button';
        b.append(icono(iconoClase));
        if (texto) b.append(el('span', '', texto));
        if (titulo) {
            b.title = titulo;
            b.setAttribute('aria-label', titulo);
        }
        return b;
    }

    function mostrarToast(texto: string, tipo: 'success' | 'error' | 'info' = 'info'): void {
        const pila = document.getElementById('toast-container')!;
        const toast = el('div', `toast-message toast-${tipo}`, texto);
        pila.append(toast);
        setTimeout(() => toast.remove(), 5000);
    }

    function mensajePorId(id: number): MensajePropio | undefined {
        return mensajes.find((m) => m.id === id);
    }

    function colorTema(theme: string | null | undefined): string {
        const tema = window.gmApariencia?.obtenerTema(theme);
        return tema ? `linear-gradient(135deg, ${tema.colores.fondo1}, ${tema.colores.fondo2})` : 'var(--gm-gold-gradient)';
    }

    // ── Listado ────────────────────────────────────────────────────────────

    function crearTarjeta(c: Contenedor): HTMLElement {
        const card = el('article', 'gm-card ct-card');

        const cabecera = el('div', 'ct-card-head');
        const marca = el('span', 'ct-card-mark gm-theme-preview');
        apariencia.aplicarTema(marca, c.theme);
        marca.title = `Tema: ${apariencia.obtenerTema(c.theme).nombre}`;
        marca.append(icono('fa-solid fa-box-open'));
        const textos = el('div', 'ct-card-text');
        textos.append(el('h2', 'ct-card-title', c.title));
        if (c.description) textos.append(el('p', 'ct-card-desc', c.description));
        const badge = el('span', `gm-badge ${c.estado ? 'gm-badge-activo' : 'gm-badge-inactivo'}`, c.estado ? 'Activo' : 'Inactivo');
        cabecera.append(marca, textos, badge);

        const cuerpo = el('div', 'ct-card-body');
        const qr = el('button', 'ct-card-qr');
        qr.type = 'button';
        qr.setAttribute('aria-label', `Ver el código QR de ${c.title}`);
        const img = el('img');
        img.src = c.qr_code ?? '';
        img.alt = '';
        qr.append(img);
        qr.addEventListener('click', () => abrirQr(c));

        const lista = el('ol', 'ct-card-list');
        const ids = c.message_ids.slice(0, 4);
        ids.forEach((id) => {
            const m = mensajePorId(id);
            const li = el('li');
            const punto = el('span', 'ct-dot');
            punto.style.background = colorTema(m?.theme);
            li.append(punto, el('span', 'ct-card-list-title', m?.title ?? 'Mensaje'));
            if (m && !m.estado) li.append(el('small', 'ct-muted', ' (inactivo)'));
            lista.append(li);
        });
        if (c.message_ids.length > ids.length) {
            lista.append(el('li', 'ct-muted', `y ${c.message_ids.length - ids.length} más…`));
        }
        const resumen = el('div', 'ct-card-summary');
        const total = c.message_ids.length;
        resumen.append(el('span', 'ct-count', `${total} ${total === 1 ? 'mensaje' : 'mensajes'}`), lista);
        cuerpo.append(qr, resumen);

        const acciones = el('div', 'ct-card-actions');
        const bQr = boton('btn btn-sm btn-outline-secondary', 'fa-solid fa-qrcode', 'QR');
        bQr.addEventListener('click', () => abrirQr(c));
        const bEditar = boton('btn btn-sm btn-outline-secondary', 'fa-solid fa-pen', 'Editar');
        bEditar.addEventListener('click', () => abrirFormulario(c));
        const bEliminar = boton('btn btn-sm btn-outline-danger', 'fa-solid fa-trash', '', `Eliminar ${c.title}`);
        bEliminar.addEventListener('click', () => pedirEliminar(c));
        acciones.append(bQr, bEditar, bEliminar);

        card.append(cabecera, cuerpo, acciones);
        return card;
    }

    function pintarListado(): void {
        grid.replaceChildren(...contenedores.map(crearTarjeta));
        vacio.classList.toggle('d-none', contenedores.length > 0);
    }

    async function cargar(): Promise<void> {
        try {
            const respuesta = await fetch('/api/containers', { credentials: 'include' });
            if (respuesta.status === 401) {
                window.location.href = '/login';
                return;
            }
            const datos = await respuesta.json() as RespuestaContenedores;
            if (!datos.success) throw new Error(datos.error || `HTTP ${respuesta.status}`);
            botonesNuevo.forEach((b) => { b.disabled = false; });
            contenedores = datos.containers ?? [];
            mensajes = datos.messages ?? [];
            pintarListado();
        } catch (error) {
            console.error('Error al cargar los contenedores:', error);
            mostrarToast('No se pudieron cargar los contenedores. Recarga la página.', 'error');
        }
    }

    // ── Apariencia ─────────────────────────────────────────────────────────

    function pintarTemaPrevia(): void {
        const tema = apariencia.obtenerTema(selectorTemas.valor());
        previaNombre.textContent = tema.nombre;
        apariencia.aplicarTema(vistaPrevia, tema.id);
        apariencia.iniciarAmbiente(vistaPrevia, tema.id);
    }

    /** Título, descripción y primeros mensajes, como los verá quien abra el QR. */
    function pintarContenidoPrevia(): void {
        previaTitulo.textContent = inputTitulo.value.trim() || 'Título del contenedor';
        previaDescripcion.textContent = inputDescripcion.value.trim();
        const titulos = seleccion.length > 0
            ? seleccion.slice(0, 2).map((id) => mensajePorId(id))
            : [undefined];
        previaLista.replaceChildren(...titulos.map((m, indice) => {
            const item = el('div', 'ct-item');
            const numero = el('span', 'ct-item-number', String(indice + 1));
            const { colores } = apariencia.obtenerTema(m?.theme);
            numero.style.background = `linear-gradient(135deg, ${colores.fondo1}, ${colores.fondo2})`;
            numero.style.color = colores.texto1;
            item.append(numero, el('span', 'ct-item-title', m?.title || 'Tu primer mensaje'), icono('fa-solid fa-chevron-right'));
            return item;
        }));
    }

    // ── Formulario ─────────────────────────────────────────────────────────

    function pintarDisponibles(): void {
        const filtro = inputBuscar.value.trim().toLowerCase();
        const visibles = mensajes.filter((m) => (m.title || '').toLowerCase().includes(filtro));

        listaDisponibles.replaceChildren(...visibles.map((m) => {
            const li = el('li', 'ct-pick-item');
            const id = `ct-msg-${m.id}`;
            const check = el('input', 'form-check-input');
            check.type = 'checkbox';
            check.id = id;
            check.checked = seleccion.includes(m.id);
            check.addEventListener('change', () => {
                seleccion = check.checked ? [...seleccion, m.id] : seleccion.filter((s) => s !== m.id);
                pintarSeleccionados();
            });
            const label = el('label', 'ct-pick-label');
            label.htmlFor = id;
            const punto = el('span', 'ct-dot');
            punto.style.background = colorTema(m.theme);
            label.append(punto, el('span', 'ct-pick-title', m.title || 'Mensaje sin título'));
            if (!m.estado) label.append(el('small', 'ct-muted', 'inactivo'));
            li.append(check, label);
            return li;
        }));
        disponiblesVacio.classList.toggle('d-none', visibles.length > 0);
    }

    function mover(indice: number, delta: number): void {
        const destino = indice + delta;
        if (destino < 0 || destino >= seleccion.length) return;
        const copia = [...seleccion];
        [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
        seleccion = copia;
        pintarSeleccionados();
    }

    function pintarSeleccionados(): void {
        listaSeleccionados.replaceChildren(...seleccion.map((id, indice) => {
            const m = mensajePorId(id);
            const li = el('li', 'ct-pick-item');
            const numero = el('span', 'ct-order', String(indice + 1));
            numero.style.background = colorTema(m?.theme);
            const titulo = el('span', 'ct-pick-title', m?.title ?? 'Mensaje');
            const acciones = el('span', 'ct-order-actions');
            const subir = boton('gm-copy-btn', 'fa-solid fa-arrow-up', '', 'Subir');
            subir.disabled = indice === 0;
            subir.addEventListener('click', () => mover(indice, -1));
            const bajar = boton('gm-copy-btn', 'fa-solid fa-arrow-down', '', 'Bajar');
            bajar.disabled = indice === seleccion.length - 1;
            bajar.addEventListener('click', () => mover(indice, 1));
            const quitar = boton('gm-copy-btn', 'fa-solid fa-xmark', '', 'Quitar');
            quitar.addEventListener('click', () => {
                seleccion = seleccion.filter((s) => s !== id);
                pintarSeleccionados();
                pintarDisponibles();
            });
            acciones.append(subir, bajar, quitar);
            li.append(numero, titulo, acciones);
            return li;
        }));
        contador.textContent = String(seleccion.length);
        seleccionadosVacio.classList.toggle('d-none', seleccion.length > 0);
        pintarContenidoPrevia();
    }

    function abrirFormulario(c: Contenedor | null): void {
        apertura++;
        btnGuardar.disabled = false;
        editando = c;
        tituloModal.textContent = c ? 'Editar contenedor' : 'Nuevo contenedor';
        inputTitulo.value = c?.title ?? '';
        inputDescripcion.value = c?.description ?? '';
        inputEstado.checked = c?.estado ?? true;
        inputBuscar.value = '';
        selectorTemas.seleccionar(c?.theme);
        pintarTemaPrevia();
        // Solo los mensajes que siguen existiendo entre los propios.
        seleccion = (c?.message_ids ?? []).filter((id) => mensajePorId(id));
        errorForm.classList.add('d-none');
        pintarDisponibles();
        pintarSeleccionados();
        modalContenedor.show();
    }

    function mostrarErrorForm(texto: string): void {
        errorForm.textContent = texto;
        errorForm.classList.remove('d-none');
    }

    async function guardar(evento: SubmitEvent): Promise<void> {
        evento.preventDefault();
        const title = inputTitulo.value.trim();
        if (title.length < 2) {
            mostrarErrorForm('Escribe un título de al menos 2 caracteres.');
            inputTitulo.focus();
            return;
        }
        if (seleccion.length === 0) {
            mostrarErrorForm('Agrega al menos un mensaje al contenedor.');
            return;
        }

        const cuerpo = {
            title,
            description: inputDescripcion.value.trim() || null,
            estado: inputEstado.checked,
            theme: selectorTemas.valor(),
            message_ids: seleccion
        };
        const esNuevo = !editando;
        const estaApertura = apertura;
        const sigueAbierto = () => apertura === estaApertura && document.getElementById('modalContenedor')!.classList.contains('show');
        errorForm.classList.add('d-none');
        btnGuardar.disabled = true;
        try {
            const respuesta = await fetch(esNuevo ? '/api/containers' : `/api/containers/${editando!.id}`, {
                method: esNuevo ? 'POST' : 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(cuerpo)
            });
            const datos = await respuesta.json() as RespuestaGuardar;
            if (!datos.success || !datos.container) {
                const motivo = window.gmTextoError!(respuesta.status, datos, 'No se pudo guardar el contenedor.');
                if (sigueAbierto()) mostrarErrorForm(motivo);
                else mostrarToast(motivo, 'error');
                return;
            }

            const guardado = datos.container;
            contenedores = esNuevo
                ? [guardado, ...contenedores]
                : contenedores.map((c) => (c.id === guardado.id ? guardado : c));
            pintarListado();
            mostrarToast(esNuevo ? 'Contenedor creado.' : 'Contenedor actualizado.', 'success');
            if (sigueAbierto()) {
                modalContenedor.hide();
                if (esNuevo) abrirQr(guardado);
            }
        } catch (error) {
            console.error('Error al guardar el contenedor:', error);
            const motivo = 'No se pudo guardar el contenedor. Inténtalo de nuevo.';
            if (sigueAbierto()) mostrarErrorForm(motivo);
            else mostrarToast(motivo, 'error');
        } finally {
            if (apertura === estaApertura) btnGuardar.disabled = false;
        }
    }

    // ── QR ─────────────────────────────────────────────────────────────────

    function abrirQr(c: Contenedor): void {
        qrTitulo.textContent = c.title;
        qrImg.src = c.qr_code ?? '';
        qrLink.href = c.link ?? '#';
        qrLink.textContent = c.link ?? '';
        qrOpen.href = c.link ?? '#';
        qrDownload.href = c.qr_code ?? '#';
        qrDownload.download = `contenedor-${c.id}-qr.png`;
        qrCopy.classList.remove('copied');
        modalQr.show();
    }

    qrCopy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(qrLink.href);
            qrCopy.classList.add('copied');
            mostrarToast('Enlace copiado.', 'success');
        } catch {
            mostrarToast('No se pudo copiar el enlace.', 'error');
        }
    });

    // ── Eliminar ───────────────────────────────────────────────────────────

    function pedirEliminar(c: Contenedor): void {
        aEliminar = c;
        eliminarNombre.textContent = c.title;
        modalEliminar.show();
    }

    btnConfirmarEliminar.addEventListener('click', async () => {
        if (!aEliminar) return;
        const objetivo = aEliminar;
        btnConfirmarEliminar.disabled = true;
        try {
            const respuesta = await fetch(`/api/containers/${objetivo.id}`, { method: 'DELETE', credentials: 'include' });
            const datos = await respuesta.json() as { success: boolean; error?: string };
            if (!datos.success) {
                mostrarToast(window.gmTextoError!(respuesta.status, datos, 'No se pudo eliminar el contenedor.'), 'error');
                return;
            }
            aEliminar = null;
            contenedores = contenedores.filter((c) => c.id !== objetivo.id);
            pintarListado();
            modalEliminar.hide();
            mostrarToast('Contenedor eliminado.', 'success');
        } catch (error) {
            console.error('Error al eliminar el contenedor:', error);
            mostrarToast('No se pudo eliminar el contenedor.', 'error');
        } finally {
            btnConfirmarEliminar.disabled = false; // si falló, se puede volver a intentar
        }
    });

    // ── Eventos ────────────────────────────────────────────────────────────

    form.addEventListener('submit', (evento) => { void guardar(evento); });
    inputBuscar.addEventListener('input', pintarDisponibles);
    // Enter en el buscador no debe guardar el contenedor a medias.
    inputBuscar.addEventListener('keydown', (evento) => { if (evento.key === 'Enter') evento.preventDefault(); });
    inputTitulo.addEventListener('input', pintarContenidoPrevia);
    inputDescripcion.addEventListener('input', pintarContenidoPrevia);
    botonesNuevo.forEach((b) => b.addEventListener('click', () => abrirFormulario(null)));

    void cargar();
})();
