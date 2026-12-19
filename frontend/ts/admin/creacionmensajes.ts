// ts/admin/creacionmensajes.ts (se sirve como /js/admin/creacionmensajes.js): crear y editar mensajes.

/** Respuesta de POST /api/message. */
interface RespuestaCrearMensaje {
    message?: Mensaje;
    messages?: string;
    link?: string;
    qrUrl?: string;
    error?: string;
}

/** Respuesta de PUT /api/messagesupdate/:id. */
interface RespuestaActualizarMensaje {
    success?: boolean;
    message?: string;
    messages?: string;
    data?: Partial<Mensaje>;
    error?: string;
}

type TipoAviso = 'success' | 'error' | 'info' | 'warning';

/** Respuesta de GET /api/messagesone/:id/reactions (solo el creador del mensaje). */
interface RespuestaReaccionesRecibidas {
    success?: boolean;
    total?: number;
    totalComments?: number;
    counts?: Record<TipoReaccion, number>;
    reactions?: {
        id: number;
        reactionType: TipoReaccion;
        viewerName: string | null;
        comment: string | null;
        createdAt: string;
        updatedAt: string;
    }[];
    error?: string;
}

// Mismos iconos y etiquetas que la pantalla final de la vista pública (views.ts).
const TIPOS_REACCION: { type: TipoReaccion; icon: string; label: string }[] = [
    { type: 'like', icon: 'fa-thumbs-up', label: 'Me gusta' },
    { type: 'love', icon: 'fa-heart', label: 'Me encanta' },
    { type: 'smile', icon: 'fa-face-smile', label: 'Sonrisa' },
    { type: 'clap', icon: 'fa-hands-clapping', label: 'Aplausos' },
    { type: 'star', icon: 'fa-star', label: 'Especial' }
];

const valor = (id: string): string => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value;
const campoEntrada = (id: string) => document.getElementById(id) as HTMLInputElement | HTMLSelectElement;

// Elementos fijos de "creacion mensajes.html".
const form = document.getElementById('messageForm') as HTMLFormElement;
let idUsuarioA: number | null = null;
const resultDiv = document.getElementById('result')!;
const messageLink = document.getElementById('messageLink') as HTMLAnchorElement;
const qrImage = document.getElementById('qrImage') as HTMLImageElement;
const genQrBtn = document.getElementById('generar-qr')!;
const contActualizar = document.getElementById('actionButtons')!;
let idMensaje: string | null = null;
const btnCrearDetalles = document.getElementById('btn-crear-detalles')!;
let idMensajeEditar: number | null = null;
const resultDivEdit = document.getElementById('result-edit')!;
const messageLinkEdit = document.getElementById('messageLinkEdit') as HTMLAnchorElement;
const qrImageEdit = document.getElementById('qrImageEdit') as HTMLImageElement;
const copyMessageLinkBtn = document.getElementById('copyMessageLink');
const copyMessageLinkEditBtn = document.getElementById('copyMessageLinkEdit');
const btnActualizarDetalles = document.getElementById('btn-actualizar-detalles')!;
// Catálogo de temas: lo publica /js/core/apariencia.js, que se carga antes.
const apariencia = window.gmApariencia!;
const themeOptions = document.getElementById('themeOptions')!;
const themePreview = document.getElementById('themePreview')!;
const themePreviewItem = document.getElementById('themePreviewItem')!;
const themePreviewText = document.getElementById('themePreviewText')!;
let cancelarVistaPrevia: () => void = () => {};
let repetirVistaPrevia: ReturnType<typeof setTimeout> | undefined;

document.addEventListener('DOMContentLoaded', () => {
    cargarUsuarioDesdeSessionStorage();
    renderizarOpcionesTema();
    verificarEditarMenssage();
    inicializarReproductorYoutube();
    inicializarBotonesCopiar();
});

// 📌 Captura y formatea el enlace de YouTube

function obtenerYoutubeEmbed(): string {
    const youtubeInput = document.getElementById("youtubeLink") as HTMLInputElement | null;
    const url = youtubeInput ? youtubeInput.value.trim() : "";
    if (!url) return "";

    // Expresión regular para extraer el ID del video
    const youtubeRegex = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/ ]{11})/;
    const match = url.match(youtubeRegex);

    if (match && match[1]) {
        const videoId = match[1];
        // Devuelve la URL completa del embed con autoplay, loop, playlist y otros parámetros
        return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&loop=1&playlist=${videoId}&controls=1&modestbranding=1&rel=0`;
    }

    return "";
}


async function verificarEditarMenssage(): Promise<void> {
    const urlParams = new URLSearchParams(window.location.search);
    idMensaje = urlParams.get('id');

    if (idMensaje) {
        document.getElementById('qrTextGroup')!.hidden = true;
        document.getElementById('pageEyebrow')!.textContent = 'Edición';
        document.getElementById('pageTitle')!.textContent = 'Editar mensaje';

        try {
            const response = await fetch(`/api/messagesone/${idMensaje}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });

            if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);

            const data: { message?: Mensaje } = await response.json();
            // Sin mensaje se pasa un objeto vacío: los campos quedan en blanco.
            const message: Partial<Mensaje> = data.message || {};

            cargarDatosEditarMenssage(message);
            cargarReaccionesRecibidas(idMensaje);

            genQrBtn.classList.add("d-none");
            contActualizar.classList.remove("d-none");

        } catch (error) {
            console.error("Error al cargar los datos:", error);
        }
    }
}

function cargarDatosEditarMenssage(message: Partial<Mensaje>): void {
    campoEntrada('title').value = message.title || '';
    campoEntrada('viewsLimit').value = String(message.max_views ?? ''); // vacío = sin límite
    campoEntrada('startDate').value = message.start_date ? new Date(message.start_date).toISOString().slice(0, 16) : '';
    campoEntrada('expiresAt').value = message.expires_at ? new Date(message.expires_at).toISOString().slice(0, 16) : '';
    campoEntrada('status').value = String(message.estado);
    campoEntrada('compartido').value = String(message.compartido);
    campoEntrada('youtubeLink').value = message.link_song || '';
    seleccionarTema(message.theme);

    messageLinkEdit.href = message.link ?? '';
    messageLinkEdit.textContent = message.link ?? '';
    qrImageEdit.src = message.qr_code ?? '';
    btnCrearDetalles.classList.add('d-none');
    resultDivEdit.classList.remove('d-none');

    btnActualizarDetalles.addEventListener('click', (e) => {
        e.preventDefault();
        editarDetalles(message.id ?? '');
    });

    const btnActualizarMensaje = document.getElementById("btn-update-message");
    if (btnActualizarMensaje) {
        btnActualizarMensaje.addEventListener("click", actualizarMensaje);
    }

        // ⬇️ Si hay un link de YouTube, mostramos el reproductor automáticamente
    if (message.link_song) {
        mostrarReproductorYoutubeInicial(message.link_song);
    }

}

// 📌 Reacciones y comentarios que ha recibido el mensaje (solo visible al editar)
async function cargarReaccionesRecibidas(id: string): Promise<void> {
    const card = document.getElementById('reactionsCard');
    if (!card) return;

    try {
        const response = await fetch(`/api/messagesone/${encodeURIComponent(id)}/reactions`);
        if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
        const data: RespuestaReaccionesRecibidas = await response.json();
        pintarReaccionesRecibidas(data);
    } catch (error) {
        console.error('Error al cargar las reacciones del mensaje:', error);
        document.getElementById('reactionsSummary')!.textContent = 'No se pudieron cargar las reacciones. Vuelve a cargar la página para intentarlo de nuevo.';
    }
    card.classList.remove('d-none');
}

function pintarReaccionesRecibidas(data: RespuestaReaccionesRecibidas): void {
    const contadores = document.getElementById('reactionCounts')!;
    const lista = document.getElementById('commentList')!;
    const vacio = document.getElementById('reactionsEmpty')!;
    const resumen = document.getElementById('reactionsSummary')!;
    const reacciones = data.reactions || [];
    const total = data.total ?? reacciones.length;
    const totalComentarios = data.totalComments ?? reacciones.filter(r => r.comment).length;

    contadores.replaceChildren();
    lista.replaceChildren();
    vacio.classList.toggle('d-none', total > 0);
    resumen.textContent = total > 0
        ? `${total} ${total === 1 ? 'reacción' : 'reacciones'} · ${totalComentarios} ${totalComentarios === 1 ? 'comentario' : 'comentarios'}`
        : 'Lo que han dejado quienes abrieron tu mensaje.';

    if (total === 0) return;

    for (const tipo of TIPOS_REACCION) {
        const chip = document.createElement('span');
        chip.className = 'gm-reaction-count';
        chip.title = tipo.label;
        const icono = document.createElement('i');
        icono.className = `fa-solid ${tipo.icon}`;
        icono.setAttribute('aria-hidden', 'true');
        const cantidad = document.createElement('strong');
        cantidad.textContent = String(data.counts?.[tipo.type] ?? 0);
        chip.append(icono, cantidad, document.createTextNode(tipo.label));
        contadores.appendChild(chip);
    }

    // Lista de quienes dejaron nombre o comentario; las reacciones anónimas sin texto solo suman en los contadores.
    for (const reaccion of reacciones) {
        if (!reaccion.comment && !reaccion.viewerName) continue;
        const tipo = TIPOS_REACCION.find(t => t.type === reaccion.reactionType);

        const item = document.createElement('li');
        item.className = 'gm-comment';

        const cabecera = document.createElement('div');
        cabecera.className = 'gm-comment-head';
        const icono = document.createElement('i');
        icono.className = `fa-solid ${tipo?.icon ?? 'fa-heart'}`;
        icono.title = tipo?.label ?? '';
        const nombre = document.createElement('strong');
        nombre.textContent = reaccion.viewerName || 'Anónimo';
        const fecha = document.createElement('time');
        fecha.className = 'gm-comment-date';
        fecha.dateTime = reaccion.updatedAt;
        fecha.textContent = new Date(reaccion.updatedAt).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });
        cabecera.append(icono, nombre, fecha);
        item.appendChild(cabecera);

        if (reaccion.comment) {
            const texto = document.createElement('p');
            texto.className = 'gm-comment-text';
            texto.textContent = reaccion.comment;
            item.appendChild(texto);
        }

        lista.appendChild(item);
    }
}

// 🔹 Redirección para editar los detalles del mensaje
function editarDetalles(id: number | string): void {
    window.location.href = `/admin/detallemensajes?id=${id}`;
}

// 📌 ACTUALIZAR MENSAJE
async function actualizarMensaje(e: Event): Promise<void> {
    e.preventDefault();

    if (!idMensaje) {
        alert("No se puede actualizar el mensaje porque no se encontró un ID válido.");
        return;
    }

    const title = valor('title');
    const viewsLimit = valor('viewsLimit');
    const startDate = valor('startDate');
    const expiresAt = valor('expiresAt');
    const status = valor('status');
    const compartido = valor('compartido');
    const password = valor('password');
    const youtubeLink = obtenerYoutubeEmbed();

    if (!title || !expiresAt || !startDate) {
        alert("Por favor completa todos los campos obligatorios.");
        return;
    }

    const botonActualizar = e.currentTarget as HTMLButtonElement | null;
    window.gmMotion?.cargando(botonActualizar, true, 'Guardando cambios…');
    try {
        const response = await fetch(`/api/messagesupdate/${idMensaje}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title,
                viewsLimit,
                startDate,
                expiresAt,
                status,
                link_song: youtubeLink,
                user_id: idUsuarioA,
                password, 
                compartido,
                theme: temaSeleccionado()
            })
        });

        const info: RespuestaActualizarMensaje = await response.json();
        const data = info.data || {};

        if (response.ok) {
            mostrarMensaje("info", info.messages || "Mensaje actualizado correctamente");
            messageLinkEdit.href = data.link ?? '';
            messageLinkEdit.textContent = data.link ?? '';
            qrImageEdit.src = data.qr_code ?? '';
            resultDivEdit.classList.remove("d-none");
            window.gmMotion?.celebrar('¡Cambios guardados!', 'El mensaje ya muestra la nueva versión.');
            window.gmMotion?.revelar(resultDivEdit);
        } else {
            mostrarMensaje("error", info.error || "Error al actualizar el mensaje");
        }

    } catch (error) {
        mostrarMensaje("error", String(error || "Error al actualizar el mensaje"));
    } finally {
        window.gmMotion?.cargando(botonActualizar, false);
    }
}

// Función para mostrar mensajes dinámicos
function mostrarMensaje(tipo: TipoAviso, mensaje: string): void {
    const divMensajes = document.querySelector<HTMLElement>('.mensajes')!;

    // Definir clases según el tipo de mensaje
    let clase: string;
    switch (tipo) {
        case 'success':
            clase = 'alert alert-success';
            break;
        case 'error':
            clase = 'alert alert-danger';
            break;
        case 'info':
            clase = 'alert alert-info';
            break;
        case 'warning':
            clase = 'alert alert-warning';
            break;
        default:
            clase = 'alert alert-secondary';
            break;
    }

    // Insertar mensaje en el div
    divMensajes.className = `mensajes ${clase}`;
    // El texto puede venir del servidor: se inserta como texto, nunca como HTML.
    const fila = document.createElement('div');
    fila.className = 'd-flex justify-content-between align-items-center gap-2';
    const texto = document.createElement('span');
    texto.textContent = mensaje;
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'btn-close';
    cerrar.setAttribute('aria-label', 'Cerrar');
    fila.append(texto, cerrar);
    divMensajes.replaceChildren(fila);
    divMensajes.classList.remove('d-none', 'gm-reveal-in');
    void divMensajes.offsetWidth;
    divMensajes.classList.add('gm-reveal-in');

    // Permitir cerrar manualmente el mensaje
    divMensajes.querySelector('.btn-close')!.addEventListener('click', () => {
        divMensajes.classList.add('d-none');
    });

    // Ocultar mensaje automáticamente después de 4 segundos
    setTimeout(() => {
        divMensajes.classList.add('d-none');
    }, 4000);
}

function inicializarBotonesCopiar(): void {
    configurarBotonCopiar(copyMessageLinkBtn, messageLink);
    configurarBotonCopiar(copyMessageLinkEditBtn, messageLinkEdit);
}

function configurarBotonCopiar(boton: HTMLElement | null, enlace: HTMLAnchorElement | null): void {
    if (!boton || !enlace) return;

    boton.addEventListener('click', async () => {
        const url = enlace.href || (enlace.textContent ?? '').trim();
        if (!url) return;

        try {
            await copiarTexto(url);
            mostrarEstadoCopiado(boton);
        } catch (error) {
            mostrarMensaje("error", "No se pudo copiar el enlace");
        }
    });
}

async function copiarTexto(texto: string): Promise<void> {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(texto);
        return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = texto;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
}

function mostrarEstadoCopiado(boton: HTMLElement): void {
    const icono = boton.querySelector('i');
    const claseOriginal = icono ? icono.className : '';

    boton.classList.add('copied');
    boton.setAttribute('title', 'Enlace copiado');
    if (icono) icono.className = 'fa-solid fa-check';

    setTimeout(() => {
        boton.classList.remove('copied');
        boton.setAttribute('title', 'Copiar enlace');
        if (icono) icono.className = claseOriginal;
    }, 1600);
}



// 📌 CREAR MENSAJE
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = valor('title');
    const viewsLimit = valor('viewsLimit');
    const startDate = valor('startDate');
    const expiresAt = valor('expiresAt');
    const status = valor('status');
    const compartido = valor('compartido');
    const password = valor('password');
    const nameQr = valor('qrText');
    const youtubeLink = obtenerYoutubeEmbed();

    const motion = window.gmMotion;
    const botonEnviar = genQrBtn as HTMLButtonElement;
    if (botonEnviar.disabled) return;
    motion?.cargando(botonEnviar, true);

    let res: Response;
    let data: RespuestaCrearMensaje;
    try {
        res = await fetch('/api/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, viewsLimit, expiresAt, startDate, status, link_song: youtubeLink, user_id: idUsuarioA, password, compartido, nameQr, theme: temaSeleccionado() })
        });
        data = await res.json();
    } catch (error) {
        motion?.cargando(botonEnviar, false);
        mostrarMensaje("error", "No se pudo conectar con el servidor. Inténtalo de nuevo.");
        return;
    }
    motion?.cargando(botonEnviar, false);

    if (res.ok) {
        mostrarMensaje("success", data.messages || "Mensaje creado correctamente");
        messageLink.href = data.link ?? '';
        messageLink.textContent = data.link ?? '';
        qrImage.src = data.qrUrl ?? '';
        genQrBtn.classList.add("d-none");
        resultDiv.classList.remove('d-none');
        btnCrearDetalles.classList.remove('d-none');
        idMensajeEditar = data.message!.id;
        btnCrearDetalles.addEventListener('click', redirigirCrearDetalles);
        motion?.celebrar('¡Mensaje sellado!', 'Tu enlace y tu QR ya están listos.');
        motion?.revelar(resultDiv);
    } else {
        mostrarMensaje("error", data.error || "Error al crear el mensaje");
    }
});

function redirigirCrearDetalles(): void {
    if (idMensajeEditar) {
        window.location.href = `/admin/detallemensajes?idnuevo=${idMensajeEditar}`;
    } else {
        alert("Primero debes generar un mensaje antes de crear detalles.");
    }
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

// 📌 Inicializa el reproductor de YouTube en tiempo real
function inicializarReproductorYoutube(): void {
    const youtubeInput = document.getElementById("youtubeLink") as HTMLInputElement;
    const reproductorContainer = document.getElementById("reproductorYoutubeContainer")!;
    const youtubePlayer = document.getElementById("youtubePlayer") as HTMLIFrameElement;

    reproductorContainer.style.display = "none";

    youtubeInput.addEventListener("input", () => {
        const url = youtubeInput.value.trim();
        if (!url) {
            reproductorContainer.style.display = "none";
            youtubePlayer.src = "";
            return;
        }

        const youtubeRegex = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/ ]{11})/;
        const match = url.match(youtubeRegex);

        if (match && match[1]) {
            const videoId = match[1];
            youtubePlayer.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&loop=1&playlist=${videoId}&controls=1&modestbranding=1&rel=0`;
            reproductorContainer.style.display = "block";
        } else {
            reproductorContainer.style.display = "none";
            youtubePlayer.src = "";
        }
    });
}

function mostrarReproductorYoutubeInicial(link: string): void {
    const reproductorContainer = document.getElementById("reproductorYoutubeContainer")!;
    const youtubePlayer = document.getElementById("youtubePlayer") as HTMLIFrameElement;

    // Expresión regular para capturar el ID del video
    const youtubeRegex = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/ ]{11})/;
    const match = link.match(youtubeRegex);

    if (match && match[1]) {
        const videoId = match[1];
        youtubePlayer.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&loop=1&playlist=${videoId}&controls=1&modestbranding=1&rel=0`;
        reproductorContainer.style.display = "block";
    } else {
        reproductorContainer.style.display = "none";
        youtubePlayer.src = "";
    }
}


// ─── Apariencia: selector de tema con vista previa ──────────────────────────

function renderizarOpcionesTema(): void {
    themeOptions.innerHTML = '';

    apariencia.TEMAS.forEach((tema) => {
        const opcion = document.createElement('label');
        opcion.className = 'gm-theme-option';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'theme';
        radio.value = tema.id;
        radio.checked = tema.id === apariencia.TEMA_POR_DEFECTO;
        radio.addEventListener('change', () => {
            actualizarVistaPreviaTema();
            window.gmMotion?.destello(muestra);
            animarCambioDeTema();
        });

        const muestra = document.createElement('span');
        muestra.className = 'gm-theme-swatch gm-theme-preview';
        muestra.setAttribute('data-gm-msg-theme', tema.id);
        muestra.setAttribute('aria-hidden', 'true');
        const letra = document.createElement('span');
        letra.textContent = 'Aa';
        letra.style.fontFamily = tema.colores.fuente;
        letra.style.background = `linear-gradient(135deg, ${tema.colores.texto1}, ${tema.colores.texto2})`;
        letra.style.setProperty('-webkit-background-clip', 'text');
        letra.style.setProperty('-webkit-text-fill-color', 'transparent');
        muestra.appendChild(letra);

        const nombre = document.createElement('strong');
        nombre.textContent = tema.nombre;
        const descripcion = document.createElement('small');
        descripcion.textContent = tema.descripcion;

        opcion.append(radio, muestra, nombre, descripcion);
        themeOptions.appendChild(opcion);
    });

    actualizarVistaPreviaTema();
}

function temaSeleccionado(): IdTema {
    const marcado = themeOptions.querySelector<HTMLInputElement>('input[name="theme"]:checked');
    return apariencia.normalizarTema(marcado?.value);
}

function seleccionarTema(tema: unknown): void {
    const id = apariencia.normalizarTema(tema);
    themeOptions.querySelectorAll<HTMLInputElement>('input[name="theme"]').forEach((radio) => {
        radio.checked = radio.value === id;
    });
    actualizarVistaPreviaTema();
}

function actualizarVistaPreviaTema(): void {
    const tema = apariencia.obtenerTema(temaSeleccionado());
    const { colores } = tema;

    const nombreTema = document.getElementById('themePreviewName');
    if (nombreTema) nombreTema.textContent = tema.nombre;

    apariencia.aplicarTema(themePreview, tema.id);
    apariencia.iniciarAmbiente(themePreview, tema.id);

    themePreviewItem.style.background = `linear-gradient(135deg, ${colores.fondo1}, ${colores.fondo2})`;
    themePreviewItem.style.fontFamily = colores.fuente;
    themePreviewText.style.background = `linear-gradient(135deg, ${colores.texto1}, ${colores.texto2})`;
    themePreviewText.style.setProperty('-webkit-background-clip', 'text');
    themePreviewText.style.setProperty('-webkit-text-fill-color', 'transparent');

    reproducirVistaPrevia();
}

// Pequeño "pop" del escenario de vista previa al elegir otro tema.
function animarCambioDeTema(): void {
    themePreview.classList.remove('is-swapping');
    void themePreview.offsetWidth;
    themePreview.classList.add('is-swapping');
}

// La frase de ejemplo se repite cada pocos segundos con la animación por defecto.
function reproducirVistaPrevia(): void {
    cancelarVistaPrevia();
    clearTimeout(repetirVistaPrevia);
    const texto = valor('title').trim() || 'Este mensaje es para ti ✨';
    cancelarVistaPrevia = apariencia.animarTexto(themePreviewText, texto, apariencia.ANIMACION_POR_DEFECTO, () => {
        repetirVistaPrevia = setTimeout(reproducirVistaPrevia, 3500);
    });
}
