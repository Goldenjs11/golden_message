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

let detailIndex = 1;
let idMensaje: string | null = null;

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
const btnCrearDetalles = document.getElementById("submitDetails")!;
const btnActualizarDetalles = document.getElementById("updateDetails")!;
const animationAllSelect = document.getElementById("animationAll") as HTMLSelectElement;
const applyAnimationAllBtn = document.getElementById("applyAnimationAll")!;
const applyThemeColorsBtn = document.getElementById("applyThemeColors")!;
const themeNameLabel = document.getElementById("themeName")!;

document.addEventListener("DOMContentLoaded", () => {
    animationAllSelect.innerHTML = animationOptions(apariencia.ANIMACION_POR_DEFECTO);
    verificarEditarMenssage();
    crearDetallesMenssage();
    updateDetailsCounter();
    cargarTemaDelMensaje();
});

// Lee el tema del mensaje para proponer sus colores en los detalles nuevos.
async function cargarTemaDelMensaje(): Promise<void> {
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get("id") || urlParams.get("idnuevo");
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

function crearDetallesMenssage(): void {
    const urlParams = new URLSearchParams(window.location.search);
    const idMensajeNuevo = urlParams.get("idnuevo");
    if (!idMensajeNuevo) return;

    inputIdMessage.value = idMensajeNuevo;
}

async function verificarEditarMenssage(): Promise<void> {
    const urlParams = new URLSearchParams(window.location.search);
    idMensaje = urlParams.get("id");

    if (!idMensaje) return;

    inputIdMessage.value = idMensaje;

    try {
        const response = await fetch(`/api/detailsone/${idMensaje}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
        });

        if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);

        const data: { message: DetalleMensaje[] | null } = await response.json();

        if (!data.message || Object.keys(data.message).length === 0) {
            return;
        }

        btnCrearDetalles.classList.add("d-none");
        btnActualizarDetalles.classList.remove("d-none");
        btnActualizarDetalles.addEventListener("click", updateDetails);

        cargarDetallesMenssage(data.message);
    } catch (error) {
        console.error("Error al cargar los datos:", error);
    }
}

function cargarDetallesMenssage(details: DetalleMensaje[] | DetalleMensaje): void {
    detailsContainer.innerHTML = "";
    detailIndex = 1;

    const detalles = Array.isArray(details) ? details : [details];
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
    const currentIndex = detailIndex;
    const data: DatosTarjeta = {
        ...DEFAULT_DETAIL,
        ...detail,
        position: detail.position || currentIndex
    };

    detailsContainer.insertAdjacentHTML("beforeend", createDetailHTML(data, currentIndex));
    detailIndex++;
    updateDetailsCounter();
}

function createDetailHTML(detail: DatosTarjeta, index: number): string {
    const detailText = escapeHtml(detail.detail || "");

    return `
        <div class="detail-card" data-index="${index}">
            <div class="detail-card-main">
                <div class="detail-number">${index}</div>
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
    return Array.from(document.querySelectorAll<HTMLElement>(".detail-card"));
}

// Lee el valor de un campo de la tarjeta (input, select o textarea).
function valorEnTarjeta(card: HTMLElement, selector: string): string {
    return card.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)!.value;
}

function collectDetails(includeIds = false): DetalleFormulario[] {
    return getDetailCards().map((card, index) => {
        const detail: DetalleFormulario = {
            detail: valorEnTarjeta(card, "textarea[name='detail[]']").trim(),
            position: valorEnTarjeta(card, "input[name='position[]']") || index + 1,
            priority: valorEnTarjeta(card, "select[name='priority[]']"),
            display_time: valorEnTarjeta(card, "input[name='display_time[]']"),
            font_size: valorEnTarjeta(card, "input[name='font_size[]']"),
            font_family: valorEnTarjeta(card, "select[name='font_family[]']"),
            background_color: valorEnTarjeta(card, "input[name='background_color[]']"),
            background_color2: valorEnTarjeta(card, "input[name='background_color2[]']"),
            text_color: valorEnTarjeta(card, "input[name='text_color[]']"),
            text_color2: valorEnTarjeta(card, "input[name='text_color2[]']"),
            animation: valorEnTarjeta(card, "select[name='animation[]']")
        };

        if (includeIds) {
            detail.id = valorEnTarjeta(card, "input[name='detailid[]']") || null;
        }

        return detail;
    });
}

function validateDetails(details: DetalleFormulario[], actionText: string): boolean {
    if (details.length === 0) {
        showToast(`Debes agregar al menos un detalle antes de ${actionText}.`, "warning");
        return false;
    }

    if (details.some((detail) => !detail.detail)) {
        showToast("Todos los detalles deben tener texto.", "warning");
        return false;
    }

    return true;
}

function updateDetailsCounter(): void {
    const total = getDetailCards().length;

    if (!detailsCounter) return;

    detailsCounter.textContent = total === 0
        ? "Aun no hay detalles."
        : `${total} detalle${total === 1 ? "" : "s"} listo${total === 1 ? "" : "s"} para guardar.`;
}

function renumberDetails(): void {
    getDetailCards().forEach((card, index) => {
        const newIndex = index + 1;
        card.dataset.index = String(newIndex);
        card.querySelector(".detail-number")!.textContent = String(newIndex);
        card.querySelector<HTMLInputElement>("input[name='position[]']")!.value = String(newIndex);
    });

    detailIndex = getDetailCards().length + 1;
    updateDetailsCounter();
}

addDetailBtn.addEventListener("click", () => {
    addDetailCard();
});

createQuickDetailsBtn.addEventListener("click", () => {
    const lines = quickDetailsInput.value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    if (lines.length === 0) {
        showToast("Escribe al menos un detalle en la caja de texto.", "warning");
        return;
    }

    lines.forEach((detail) => addDetailCard({ detail }));
    quickDetailsInput.value = "";
    showToast(`${lines.length} detalle${lines.length === 1 ? "" : "s"} agregado${lines.length === 1 ? "" : "s"}.`, "success");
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
        const options = advancedButton.nextElementSibling!;
        const isOpen = !options.classList.contains("d-none");

        options.classList.toggle("d-none", isOpen);
        advancedButton.setAttribute("aria-expanded", String(!isOpen));
    }
});

btnCrearDetalles.addEventListener("click", async (e) => {
    e.preventDefault();

    const boton = btnCrearDetalles as HTMLButtonElement;
    if (boton.disabled) return;
    const details = collectDetails(false);
    if (!validateDetails(details, "enviar")) return;
    window.gmMotion?.cargando(boton, true, "Guardando detalles…");

    const bodyData = {
        message_id: inputIdMessage.value,
        details
    };

    try {
        const response = await fetch("/api/details", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(bodyData)
        });

        const result = await response.json();

        if (response.ok) {
            showToast("Detalles creados correctamente", "success");
            window.gmMotion?.celebrar("¡Detalles guardados!", "Tu mensaje ya tiene todo lo que quieres decir.");
            detailsContainer.innerHTML = "";
            detailIndex = 1;
            updateDetailsCounter();
        } else {
            showToast("Error: " + (result.message || "Ocurrio un problema"), "error");
        }
    } catch (error) {
        showToast("Hubo un error al enviar los datos.", "error");
    } finally {
        window.gmMotion?.cargando(boton, false);
    }
});

async function updateDetails(e: Event): Promise<void> {
    e.preventDefault();

    const boton = btnActualizarDetalles as HTMLButtonElement;
    if (boton.disabled) return;
    const details = collectDetails(true);
    if (!validateDetails(details, "actualizar")) return;
    window.gmMotion?.cargando(boton, true, "Guardando cambios…");
    let recargando = false;

    const bodyData = {
        message_id: inputIdMessage.value,
        details
    };

    try {
        const response = await fetch(`/api/updatedetails/${inputIdMessage.value}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(bodyData)
        });

        const result = await response.json();

        if (response.ok) {
            showToast("Detalles actualizados correctamente", "success");
            window.gmMotion?.celebrar("¡Cambios guardados!", "Recargando los detalles…");
            recargando = true;
            setTimeout(() => {
                location.reload();
            }, 1500);
        } else {
            showToast("Error: " + (result.message || "Ocurrio un problema"), "error");
        }
    } catch (error) {
        showToast("Hubo un error al enviar los datos.", "error");
    } finally {
        // Si la página se va a recargar, el botón sigue bloqueado para no guardar dos veces.
        if (!recargando) window.gmMotion?.cargando(boton, false);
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
