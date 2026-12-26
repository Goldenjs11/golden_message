// ts/admin/detallemensajes.ts (se sirve como /js/admin/detallemensajes.js): "Detalle de mensajes".

/** Valores de una tarjeta de detalle tal como se leen del formulario (todo texto). */
interface DetalleFormulario {
    id?: string | number | null;
    detail: string;
    position: string | number;
    priority: string;
    display_time: string;
    font_size: string;
    font_family: string;
    background_color: string;
    background_color2: string;
    text_color: string;
    text_color2: string;
    animation: string;
}

/** Datos con los que se pinta una tarjeta (de la API, del formulario o por defecto). */
type DatosTarjeta = { [K in keyof DetalleFormulario]?: string | number | null };

// Solo sirve para dar un id único a los campos de cada tarjeta.
let siguienteTarjeta = 1;

const DEFAULT_DETAIL: DetalleFormulario = {
    id: "",
    detail: "",
    position: "",
    priority: "2",
    display_time: "5",
    font_size: "18",
    font_family: "Arial",
    background_color: "#ffffff",
    background_color2: "#ffffff",
    text_color: "#000000",
    text_color2: "#000000",
    animation: "typewriter"
};

// Catálogo de animaciones y temas: lo publica /js/core/apariencia.js, que se carga antes.
const apariencia = window.gmApariencia!;
// Tema del mensaje: propone colores y fuente para los detalles nuevos.
let temaMensaje: TemaMensaje = apariencia.obtenerTema(apariencia.TEMA_POR_DEFECTO);
const cancelacionesVistaPrevia = new WeakMap<HTMLElement, () => void>();

// Elementos fijos de "detalle mensajes.html".
const inputIdMessage = document.getElementById("message_id") as HTMLInputElement;
const detailsContainer = document.getElementById("detailsContainer")!;
const addDetailBtn = document.getElementById("addDetail")!;
const createQuickDetailsBtn = document.getElementById("createQuickDetails")!;
const quickDetailsInput = document.getElementById("quickDetails") as HTMLTextAreaElement;
const detailsCounter = document.getElementById("detailsCounter");
const formularioDetalles = document.getElementById("detailsForm") as HTMLFormElement;
const btnGuardarDetalles = document.getElementById("submitDetails") as HTMLButtonElement;
const animationAllSelect = document.getElementById("animationAll") as HTMLSelectElement;
const applyAnimationAllBtn = document.getElementById("applyAnimationAll")!;
const applyThemeColorsBtn = document.getElementById("applyThemeColors")!;
const themeNameLabel = document.getElementById("themeName")!;

document.addEventListener("DOMContentLoaded", () => {
    animationAllSelect.innerHTML = animationOptions(apariencia.ANIMACION_POR_DEFECTO);
    cargarDetallesGuardados();
    updateDetailsCounter();
    cargarTemaDelMensaje();
});

/** Mensaje cuyos detalles se editan (`idnuevo` cuando se llega justo después de crearlo). */
function idDelMensaje(): string | null {
    const parametros = new URLSearchParams(window.location.search);
    return parametros.get("id") || parametros.get("idnuevo");
}

// Lee el tema del mensaje para proponer sus colores en los detalles nuevos.
async function cargarTemaDelMensaje(): Promise<void> {
    const id = idDelMensaje();
    if (!id) return;

    try {
        const response = await fetch(`/api/messagesone/${encodeURIComponent(id)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
        });
        if (!response.ok) return;

        const data: { message?: Partial<Mensaje> } = await response.json();
        temaMensaje = apariencia.obtenerTema(data.message?.theme);
    } catch (error) {
        console.error("No se pudo cargar el tema del mensaje:", error);
    }

    const { colores } = temaMensaje;
    DEFAULT_DETAIL.background_color = colores.fondo1;
    DEFAULT_DETAIL.background_color2 = colores.fondo2;
    DEFAULT_DETAIL.text_color = colores.texto1;
    DEFAULT_DETAIL.text_color2 = colores.texto2;
    DEFAULT_DETAIL.font_family = colores.fuente;
    themeNameLabel.textContent = temaMensaje.nombre;
}

// Al guardar se envía la lista completa y lo que falte se borra: si no se pudo leer lo
// que ya había, el botón queda bloqueado para no perderlo.
async function cargarDetallesGuardados(): Promise<void> {
    btnGuardarDetalles.disabled = true;
    const id = idDelMensaje();
    if (!id) {
        showToast("Falta el mensaje. Entra desde «Gestión de mensajes».", "error");
        return;
    }
    inputIdMessage.value = id;

    try {
        const response = await fetch(`/api/detailsone/${encodeURIComponent(id)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
        });
        const data: { message: DetalleMensaje[] | null } = await response.json();
        if (!response.ok) {
            showToast(response.status === 403 || response.status === 404
                ? "Este mensaje no existe o no es tuyo."
                : window.gmTextoError!(response.status, null, "No se pudieron cargar los detalles. Recarga la página."), "error");
            return;
        }

        if (data.message?.length) cargarDetallesMenssage(data.message);
        btnGuardarDetalles.disabled = false;
    } catch (error) {
        console.error("Error al cargar los datos:", error);
        showToast("No se pudieron cargar los detalles. Recarga la página.", "error");
    }
}

function cargarDetallesMenssage(detalles: DetalleMensaje[]): void {
    detailsContainer.innerHTML = "";

    detalles
        .sort((a, b) => {
            const positionA = Number(a.position) || 0;
            const positionB = Number(b.position) || 0;
            const priorityA = Number(a.priority) || 0;
            const priorityB = Number(b.priority) || 0;

            if (positionA === positionB) return priorityA - priorityB;
            return positionA - positionB;
        })
        .forEach((detail) => addDetailCard(detail));

    updateDetailsCounter();
}

function addDetailCard(detail: Partial<DetalleMensaje> | Partial<DetalleFormulario> = {}): void {
    const data: DatosTarjeta = {
        ...DEFAULT_DETAIL,
        ...detail,
        position: detail.position || siguientePosicion()
    };

    detailsContainer.insertAdjacentHTML("beforeend", createDetailHTML(data, siguienteTarjeta));
    siguienteTarjeta++;
    renumberDetails();
}

// Los detalles nuevos salen después de todos los que hay.
function siguientePosicion(): number {
    return Math.max(0, ...getDetailCards().map((card) => Number(valorEnTarjeta(card, "input[name='position[]']")) || 0)) + 1;
}

function createDetailHTML(detail: DatosTarjeta, index: number): string {
    const detailText = escapeHtml(detail.detail || "");

    return `
        <div class="detail-card">
            <div class="detail-card-main">
                <div class="detail-number"></div>
                <div class="detail-text-field">
                    <label class="form-label fw-semibold">Texto del detalle</label>
                    <textarea class="form-control" name="detail[]" rows="2" placeholder="Escribe el detalle..." required>${detailText}</textarea>
                </div>
                <button type="button" class="btn btn-outline-danger removeDetail" title="Eliminar detalle">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>

            <div class="detail-anim-row">
                <label class="form-label fw-semibold mb-0" for="animation-${index}">Animación</label>
                <select class="form-select form-select-sm" id="animation-${index}" name="animation[]">
                    ${animationOptions(detail.animation)}
                </select>
                <button type="button" class="btn btn-sm btn-outline-secondary previewDetail">
                    <i class="fa-solid fa-play"></i> Ver
                </button>
            </div>
            <div class="detail-preview gm-theme-preview d-none" aria-live="polite">
                <div class="gm-reveal-item"><div class="mensaje-texto"></div></div>
            </div>

            <button type="button" class="advanced-toggle" aria-expanded="false">
                <i class="fa-solid fa-sliders"></i> Opciones avanzadas
            </button>

            <div class="advanced-options d-none">
                <input type="hidden" name="detailid[]" value="${escapeHtml(detail.id || "")}">

                <div class="row g-3">
                    <div class="col-md-4">
                        <label class="form-label fw-semibold">Orden</label>
                        <input type="number" class="form-control" name="position[]" min="1" value="${escapeHtml(detail.position)}" required>
                    </div>

                    <div class="col-md-4">
                        <label class="form-label fw-semibold">Tipo</label>
                        <select name="priority[]" class="form-select">
                            <option value="1" ${detail.priority == 1 ? "selected" : ""}>Encabezado</option>
                            <option value="2" ${detail.priority == 2 ? "selected" : ""}>Contenido</option>
                            <option value="3" ${detail.priority == 3 ? "selected" : ""}>Cierre</option>
                        </select>
                    </div>

                    <div class="col-md-4">
                        <label class="form-label fw-semibold">Tiempo (seg)</label>
                        <input type="number" class="form-control" name="display_time[]" min="1" value="${escapeHtml(detail.display_time)}" required>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Tamaño de fuente</label>
                        <input type="number" name="font_size[]" class="form-control" value="${escapeHtml(detail.font_size)}" min="10" max="48">
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Fuente</label>
                        <select class="form-select" name="font_family[]">
                            ${fontOption("Arial", detail.font_family)}
                            ${fontOption("Verdana", detail.font_family)}
                            ${fontOption("Tahoma", detail.font_family)}
                            ${fontOption("Georgia", detail.font_family)}
                            ${fontOption("Courier New", detail.font_family)}
                            ${fontOption("Times New Roman", detail.font_family)}
                            ${fontOption("Trebuchet MS", detail.font_family)}
                            ${fontOption("Palatino Linotype", detail.font_family)}
                            ${fontOption("Comic Sans MS", detail.font_family)}
                            ${fontOption("Impact", detail.font_family)}
                        </select>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Color de fondo</label>
                        <input type="color" name="background_color[]" class="form-control form-control-color" value="${colorValue(detail.background_color, "#ffffff")}">
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Fondo secundario</label>
                        <input type="color" name="background_color2[]" class="form-control form-control-color" value="${colorValue(detail.background_color2, "#ffffff")}">
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Color del texto</label>
                        <input type="color" name="text_color[]" class="form-control form-control-color" value="${colorValue(detail.text_color, "#000000")}">
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-semibold">Texto secundario</label>
                        <input type="color" name="text_color2[]" class="form-control form-control-color" value="${colorValue(detail.text_color2, "#000000")}">
                    </div>
                </div>
            </div>
        </div>
    `;
}

function animationOptions(selected: unknown): string {
    const actual = apariencia.normalizarAnimacion(selected);
    return apariencia.ANIMACIONES
        .map((a) => `<option value="${a.id}" ${a.id === actual ? "selected" : ""}>${escapeHtml(a.nombre)}</option>`)
        .join("");
}

function fontOption(font: string, selectedFont: unknown): string {
    return `<option value="${font}" ${selectedFont === font ? "selected" : ""}>${font}</option>`;
}

function colorValue(value: unknown, fallback: string): string {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function escapeHtml(value: unknown): string {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function getDetailCards(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(".detail-card:not(.gm-leaving)"));
}

// Lee el valor de un campo de la tarjeta (input, select o textarea).
function valorEnTarjeta(card: HTMLElement, selector: string): string {
    return card.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)!.value;
}

function collectDetails(): DetalleFormulario[] {
    return getDetailCards().map((card) => ({
        id: valorEnTarjeta(card, "input[name='detailid[]']") || null,
        detail: valorEnTarjeta(card, "textarea[name='detail[]']").trim(),
        position: valorEnTarjeta(card, "input[name='position[]']"),
        priority: valorEnTarjeta(card, "select[name='priority[]']"),
        display_time: valorEnTarjeta(card, "input[name='display_time[]']"),
        font_size: valorEnTarjeta(card, "input[name='font_size[]']"),
        font_family: valorEnTarjeta(card, "select[name='font_family[]']"),
        background_color: valorEnTarjeta(card, "input[name='background_color[]']"),
        background_color2: valorEnTarjeta(card, "input[name='background_color2[]']"),
        text_color: valorEnTarjeta(card, "input[name='text_color[]']"),
        text_color2: valorEnTarjeta(card, "input[name='text_color2[]']"),
        animation: valorEnTarjeta(card, "select[name='animation[]']")
    }));
}

// Comprueba los campos y lleva al primero que falla, aunque esté en «Opciones avanzadas».
function validateDetails(): boolean {
    const cards = getDetailCards();
    if (cards.length === 0) {
        showToast("Debes agregar al menos un detalle antes de guardar.", "warning");
        return false;
    }

    for (const [i, card] of cards.entries()) {
        const texto = card.querySelector<HTMLTextAreaElement>("textarea[name='detail[]']")!;
        const numeros = [...card.querySelectorAll<HTMLInputElement>("input[type='number']")];
        const campo = !texto.value.trim() ? texto : numeros.find((n) => !n.value || !n.checkValidity());
        if (!campo) continue;

        if (campo !== texto) alternarOpciones(card, true);
        campo.focus();
        const nombre = campo.parentElement?.querySelector("label")?.textContent ?? "";
        showToast(campo === texto
            ? `Escribe el texto del detalle ${i + 1}.`
            : `Revisa «${nombre}» en el detalle ${i + 1}: debe ser un número entero válido.`, "warning");
        return false;
    }

    return true;
}

function alternarOpciones(card: HTMLElement, abrir: boolean): void {
    card.querySelector(".advanced-options")!.classList.toggle("d-none", !abrir);
    card.querySelector(".advanced-toggle")!.setAttribute("aria-expanded", String(abrir));
}

function updateDetailsCounter(): void {
    const total = getDetailCards().length;

    if (!detailsCounter) return;

    detailsCounter.textContent = total === 0
        ? "Aun no hay detalles."
        : `${total} detalle${total === 1 ? "" : "s"} listo${total === 1 ? "" : "s"} para guardar.`;
}

// El número es solo el orden en la lista. La posición (pantalla en la que sale) no se
// toca: varios detalles pueden compartirla.
function renumberDetails(): void {
    getDetailCards().forEach((card, index) => {
        card.querySelector(".detail-number")!.textContent = String(index + 1);
    });
    updateDetailsCounter();
}

addDetailBtn.addEventListener("click", () => {
    addDetailCard();
});

// Convierte cada línea de la escritura rápida en un detalle y devuelve cuántas había.
function agregarDetallesRapidos(): number {
    const lines = quickDetailsInput.value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    lines.forEach((detail) => addDetailCard({ detail }));
    quickDetailsInput.value = "";
    return lines.length;
}

createQuickDetailsBtn.addEventListener("click", () => {
    const total = agregarDetallesRapidos();
    if (total === 0) {
        showToast("Escribe al menos un detalle en la caja de texto.", "warning");
        return;
    }
    showToast(`${total} detalle${total === 1 ? "" : "s"} agregado${total === 1 ? "" : "s"}.`, "success");
});

detailsContainer.addEventListener("click", (e) => {
    const objetivo = e.target as Element;
    const removeButton = objetivo.closest(".removeDetail");
    const advancedButton = objetivo.closest(".advanced-toggle");
    const previewButton = objetivo.closest(".previewDetail");

    if (previewButton) {
        reproducirVistaPreviaDetalle(previewButton.closest<HTMLElement>(".detail-card")!);
        return;
    }

    if (removeButton) {
        const tarjeta = removeButton.closest(".detail-card")!;
        if (window.gmMotion) window.gmMotion.retirar(tarjeta, renumberDetails);
        else {
            tarjeta.remove();
            renumberDetails();
        }
        return;
    }

    if (advancedButton) {
        alternarOpciones(advancedButton.closest<HTMLElement>(".detail-card")!, advancedButton.getAttribute("aria-expanded") !== "true");
    }
});

formularioDetalles.addEventListener("submit", (e) => {
    e.preventDefault();
    void guardarDetalles();
});

// Siempre envía la lista completa: el servidor actualiza, crea o borra lo necesario,
// así que guardar dos veces no duplica nada.
async function guardarDetalles(): Promise<void> {
    if (btnGuardarDetalles.disabled) return;
    // Lo escrito en la caja rápida sin pulsar «Crear detalles» también se guarda.
    agregarDetallesRapidos();
    if (!validateDetails()) return;
    window.gmMotion?.cargando(btnGuardarDetalles, true, "Guardando detalles…");
    let recargando = false;

    try {
        const response = await fetch(`/api/updatedetails/${encodeURIComponent(inputIdMessage.value)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ details: collectDetails() })
        });
        const result: unknown = await response.json();

        if (response.ok) {
            showToast("Detalles guardados correctamente", "success");
            window.gmMotion?.celebrar("¡Detalles guardados!", "Tu mensaje ya tiene todo lo que quieres decir.");
            recargando = true;
            setTimeout(() => {
                window.location.replace(`/admin/detallemensajes?id=${encodeURIComponent(inputIdMessage.value)}`);
            }, 1500);
        } else {
            showToast(window.gmTextoError!(response.status, result, "No se pudieron guardar los detalles"), "error");
        }
    } catch (error) {
        console.error("Error al guardar los detalles:", error);
        showToast("No se pudo conectar con el servidor. Inténtalo de nuevo.", "error");
    } finally {
        // Si la página se va a recargar, el botón sigue bloqueado para no guardar dos veces.
        if (!recargando) window.gmMotion?.cargando(btnGuardarDetalles, false);
    }
}

function showToast(message: string, type = "info"): void {
    const container = document.getElementById("toast-container")!;

    const toast = document.createElement("div");
    toast.className = `toast-message toast-${type}`;
    toast.innerText = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 5000);
}

// ─── Apariencia: animación por detalle ──────────────────────────────────────

// Muestra el texto de la tarjeta con su animación, colores y fuente actuales.
function reproducirVistaPreviaDetalle(card: HTMLElement): void {
    const preview = card.querySelector<HTMLElement>(".detail-preview")!;
    const item = preview.querySelector<HTMLElement>(".gm-reveal-item")!;
    const texto = preview.querySelector<HTMLElement>(".mensaje-texto")!;

    cancelacionesVistaPrevia.get(card)?.();
    preview.classList.remove("d-none");
    apariencia.aplicarTema(preview, temaMensaje.id);

    const fondo1 = valorEnTarjeta(card, "input[name='background_color[]']");
    const fondo2 = valorEnTarjeta(card, "input[name='background_color2[]']");
    const texto1 = valorEnTarjeta(card, "input[name='text_color[]']");
    const texto2 = valorEnTarjeta(card, "input[name='text_color2[]']");

    item.style.background = `linear-gradient(135deg, ${fondo1}, ${fondo2})`;
    item.style.fontFamily = valorEnTarjeta(card, "select[name='font_family[]']");
    item.style.fontSize = `${Number(valorEnTarjeta(card, "input[name='font_size[]']")) || 18}px`;
    texto.style.background = `linear-gradient(135deg, ${texto1}, ${texto2})`;
    texto.style.setProperty("-webkit-background-clip", "text");
    texto.style.setProperty("-webkit-text-fill-color", "transparent");

    const contenido = valorEnTarjeta(card, "textarea[name='detail[]']").trim() || "Escribe el texto del detalle para verlo aquí.";
    const animacion = valorEnTarjeta(card, "select[name='animation[]']");
    cancelacionesVistaPrevia.set(card, apariencia.animarTexto(texto, contenido, animacion));
}

applyAnimationAllBtn.addEventListener("click", () => {
    const cards = getDetailCards();
    if (cards.length === 0) {
        showToast("Primero agrega algún detalle.", "warning");
        return;
    }

    cards.forEach((card) => {
        card.querySelector<HTMLSelectElement>("select[name='animation[]']")!.value = animationAllSelect.value;
    });
    const nombre = animationAllSelect.selectedOptions[0]?.textContent ?? "";
    showToast(`Animación "${nombre}" aplicada a ${cards.length} detalle${cards.length === 1 ? "" : "s"}.`, "success");
});

applyThemeColorsBtn.addEventListener("click", () => {
    const cards = getDetailCards();
    if (cards.length === 0) {
        showToast("Primero agrega algún detalle.", "warning");
        return;
    }

    const { colores } = temaMensaje;
    const asignar = (card: HTMLElement, selector: string, valorNuevo: string) => {
        card.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!.value = valorNuevo;
    };

    cards.forEach((card) => {
        asignar(card, "input[name='background_color[]']", colores.fondo1);
        asignar(card, "input[name='background_color2[]']", colores.fondo2);
        asignar(card, "input[name='text_color[]']", colores.texto1);
        asignar(card, "input[name='text_color2[]']", colores.texto2);
        asignar(card, "select[name='font_family[]']", colores.fuente);
    });
    showToast(`Colores del tema "${temaMensaje.nombre}" aplicados. Recuerda guardar.`, "success");
});
