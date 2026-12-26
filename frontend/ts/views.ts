// ts/views.ts (se sirve como /js/views.js): vista pública de un mensaje (enlace o QR).
/* exported cerrarMensaje */ // se llama desde onclick en el HTML generado

/** Portada de un mensaje disponible (GET/POST /api/message/:hash). Las partes llegan al abrirlo. */
interface ContenidoMensaje {
    message: Mensaje;
    banerUser?: BannerUsuario;
    reactions?: Partial<ResumenReacciones>;
}

/** Respuesta de GET/POST /api/message/:hash, con éxito o con el motivo del bloqueo. */
interface RespuestaMensaje {
    success: boolean;
    content?: ContenidoMensaje;
    /** null: el mensaje no tiene límite de vistas. */
    vistasRestantes?: number | null;
    error?: string;
    requierePassword?: boolean;
    disponible?: boolean;
    disponible_en?: string;
    /** Con el mensaje bloqueado: su tema y quién lo envía, sin título ni contenido. */
    portada?: { theme: string | null; banerUser?: BannerUsuario };
}

/** Respuesta de POST /api/message/:hash/abrir: cuenta la vista y trae las partes. */
interface RespuestaAbrirMensaje {
    success: boolean;
    messagedetails?: DetalleMensaje[];
    vistasRestantes?: number | null;
    error?: string;
    requierePassword?: boolean;
}

/** Respuesta de /api/message/:hash/reactions. */
interface RespuestaReacciones {
    success: boolean;
    reactions?: Partial<ResumenReacciones>;
    error?: string;
}

// Los elementos que se buscan por id existen en views_mensajes.html o los crea este script.
const porId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
// Catálogo de animaciones y temas: lo publica /js/core/apariencia.js, que se carga antes.
const apariencia = window.gmApariencia!;

let messageDetails: DetalleMensaje[] = [];    // Mensajes completos
let groupedMessages: DetalleMensaje[][] = [];     // Mensajes agrupados por position
let currentGroupIndex = 0;    // Índice del grupo actual
let messageLinkSong: string | null = null;
let currentMessageHash: string | null = null;
let currentReactions: ResumenReacciones | null = null;
// Contraseña con la que se desbloqueó el mensaje (expirado o sin vistas); se
// vuelve a enviar al abrirlo. Las partes se piden una sola vez por visita.
let passwordMensaje: string | null = null;
let detallesCargados = false;


const DEFAULT_EMBED_SONG = "https://www.youtube.com/embed/MATmOn-Nk5Y?autoplay=1&mute=0&loop=1&playlist=MATmOn-Nk5Y&controls=1&modestbranding=1&rel=0";

// Escapa texto antes de interpolarlo en innerHTML (títulos de otros usuarios, etc.).
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Solo se aceptan embeds HTTPS de YouTube como src del reproductor; cualquier otro
// valor (p. ej. "javascript:...") se sustituye por la canción por defecto.
function safeYoutubeEmbed(url: unknown, fallback: string): string {
  const valido = /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[\w-]{6,20}(\?[\w\-=&%.]*)?$/;
  return typeof url === "string" && valido.test(url.trim()) ? url.trim() : fallback;
}

// El botón principal dice siempre en qué está la página; sin acción queda deshabilitado.
function mostrarBoton(texto: string, alTocar: ((boton: HTMLButtonElement) => void) | null): void {
    const boton = document.getElementById("btnVerDetalles") as HTMLButtonElement | null;
    if (!boton) return;

    boton.textContent = texto;
    boton.disabled = !alTocar;
    boton.onclick = alTocar ? () => alTocar(boton) : null;
}

function configurarBotonDetalles(estaListo = false): void {
    mostrarBoton(estaListo ? "Abrir mensaje" : "Cargando mensaje…", estaListo
        ? async boton => {
            // La música se arranca aquí, dentro del mismo toque del usuario:
            // iPhone/iPad solo permiten sonido si play() ocurre durante un gesto.
            iniciarMusica();
            if (!detallesCargados && !(await abrirDetalles(boton))) return;
            currentGroupIndex = 0;
            mostrarGrupo(currentGroupIndex);
        }
        : null);

    if (estaListo) prepararReproductor();
}

// Abrir los detalles es lo que cuenta como vista: el servidor la suma y devuelve
// las partes. Abrir la página solo muestra la portada.
async function abrirDetalles(boton: HTMLButtonElement): Promise<boolean> {
    boton.disabled = true;
    boton.textContent = "Abriendo…";
    try {
        const response = await fetch(`/api/message/${encodeURIComponent(currentMessageHash ?? '')}/abrir`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(passwordMensaje ? { password: passwordMensaje } : {})
        });
        const data = await response.json() as RespuestaAbrirMensaje;
        if (response.ok && data.success) {
            messageDetails = data.messagedetails ?? [];
            groupedMessages = agruparPorPosition(messageDetails);
            detallesCargados = true;
            mostrarVistasRestantes(data.vistasRestantes ?? null);
            return true;
        }

        detenerMusica();
        if (data.requierePassword && currentMessageHash) {
            // Se agotó entre que se cargó la página y se abrió: pedir la contraseña.
            pedirPassword(currentMessageHash, data.error);
            return false;
        }
        mensajeNoDisponible(data.error || "El mensaje no está disponible en este momento.");
        // Cerrado o sin contenido: insistir no sirve. Con otros fallos se puede reintentar.
        if ([403, 404, 409].includes(response.status)) mostrarBoton("Mensaje no disponible", null);
        else configurarBotonDetalles(true);
        return false;
    } catch (err) {
        console.error(err);
        detenerMusica();
        mensajeNoDisponible("No se pudo abrir el mensaje. Revisa tu conexión e inténtalo de nuevo.");
        configurarBotonDetalles(true);
        return false;
    }
}

function mostrarVistasRestantes(vistasRestantes: number | null): void {
    porId('vistasRestantes').textContent = vistasRestantes === null ? "Sin límite" : String(vistasRestantes);
    porId('alertVistas').classList.toggle("d-none", vistasRestantes === null || vistasRestantes > 2);
    porId('infoAlert').classList.toggle("d-none", vistasRestantes === null);
}

function cargarMensaje(): void {
    const params = new URLSearchParams(window.location.search);
    const messageId = params.get('id_messagge');
    currentMessageHash = messageId;
    mostrarVueltaAlContenedor(params.get('contenedor'));
    configurarBotonDetalles(false);


    if (!messageId) {
        mensajeNoDisponible("El enlace está incompleto. Vuelve a escanear el QR o pide el enlace de nuevo.");
        mostrarBoton("Mensaje no disponible", null);
        return;
    }

    // 🔹 Codificamos el ID para evitar problemas con caracteres especiales
    const encodedId = encodeURIComponent(messageId);


    // 🚨 Aquí hacemos la petición al backend
    let reintentable = false;
    fetch(`/api/message/${encodedId}`)
        .then(res => {
            anotarHoraServidor(res);
            reintentable = res.status === 429 || res.status >= 500;
            return res.json() as Promise<RespuestaMensaje>;
        })
        .then(data => {
            if (data.portada) aplicarPortada(data.portada.theme, data.portada.banerUser);

            if (data.requierePassword) {
                pedirPassword(messageId, data.error);
                return;
            }

            if (data.error) {
                // Si el error es de mensaje aún no disponible
                if (data.disponible_en) {
                    iniciarContador(data.disponible_en);
                } else {
                    mensajeNoDisponible(data.error);
                    if (reintentable) mostrarBoton("Volver a intentar", () => location.reload());
                    else mostrarBoton("Mensaje no disponible", null);
                }
                return;
            }

            // Si el mensaje está disponible, ocultamos contador
            porId('contadorDisponibilidad').classList.add('d-none');

            const { message, banerUser, reactions } = data.content!;
            currentReactions = normalizarReacciones(reactions);
            actualizarVistaConMensaje(message, banerUser, data.vistasRestantes ?? null);
        })
        .catch(err => {
            console.error(err);
            mensajeNoDisponible("No se pudo cargar el mensaje. Revisa tu conexión e inténtalo de nuevo.");
            mostrarBoton("Volver a intentar", () => location.reload());
        });
}

// Si el mensaje se abrió desde un contenedor, enlaza de vuelta a su lista.
function mostrarVueltaAlContenedor(hashContenedor: string | null): void {
    const enlace = document.getElementById('backToContainer') as HTMLAnchorElement | null;
    if (!enlace || !hashContenedor) return;
    enlace.href = `/contenedor?id=${encodeURIComponent(hashContenedor)}`;
    enlace.classList.remove('d-none');
}

function mensajeNoDisponible(mensaje: string): void {
    // Sin datos de quien envía no hay tarjeta que mostrar.
    document.querySelector('.gm-access-card.is-pending')?.classList.add('d-none');
    // Ni vistas y estado que contar si el mensaje no llegó a cargarse.
    if (!currentReactions) document.querySelector('.vw-meta')?.classList.add('d-none');

    const mensajeDiv = porId('MensajeDisponibilidad');
    mensajeDiv.innerHTML = `
        <i class="fa-regular fa-hourglass-half"></i>
        <span>${escapeHtml(mensaje)}</span>
        <button type="button" onclick="cerrarMensaje()" aria-label="Cerrar">&times;</button>
    `;

    mensajeDiv.classList.remove('d-none');
    setTimeout(() => {
        mensajeDiv.classList.add('show');
    }, 10);
}

function cerrarMensaje(): void {
    const mensajeDiv = porId('MensajeDisponibilidad');
    mensajeDiv.classList.remove('show');
    setTimeout(() => {
        mensajeDiv.classList.add('d-none');
    }, 300);
}



// Milisegundos que hay que sumar al reloj del teléfono para tener la hora del servidor.
// Con un teléfono adelantado, el contador llegaría a cero antes de que el servidor abra
// el mensaje y la página se recargaría una y otra vez.
let desfaseReloj = 0;

function anotarHoraServidor(respuesta: Response): void {
    const horaServidor = Date.parse(respuesta.headers.get('Date') ?? '');
    if (!Number.isNaN(horaServidor)) desfaseReloj = horaServidor - Date.now();
}

function iniciarContador(fechaDisponibilidad: string): void {
    const contador = porId('contadorDisponibilidad');
    contador.classList.remove('d-none');

    // Todavía no hay vistas ni estado que mostrar: solo cuándo se abre.
    document.querySelector('.vw-meta')?.classList.add('d-none');
    porId('infoAlert').classList.add('d-none');
    // En la hora de quien lo mira: puede estar en otro país.
    const apertura = new Date(fechaDisponibilidad);
    const horaColombia = apertura.getTimezoneOffset() === 300;
    mostrarBoton(`Se abre el ${apertura.toLocaleString('es-CO', {
        day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'
    })}${horaColombia ? '' : ' (tu hora)'}`, null);

    // disponible_en es un instante (UTC): sirve igual en cualquier zona horaria.
    const fechaObj = apertura.getTime();

    const intervalo = setInterval(() => {
        const diferencia = fechaObj - (Date.now() + desfaseReloj);

        // ✅ Si la fecha ya pasó
        if (diferencia <= 0) {
            clearInterval(intervalo);
            contador.innerHTML = `<p class="gm-countdown-done">El mensaje ya está disponible</p>`;
            // La hora del servidor llega en segundos enteros: un margen evita recargar antes de tiempo.
            setTimeout(() => location.reload(), 1500);
            return;
        }

        // ✅ Calculamos días, horas, minutos y segundos
        const dias = String(Math.floor(diferencia / (1000 * 60 * 60 * 24))).padStart(2, '0');
        const horas = String(Math.floor((diferencia % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))).padStart(2, '0');
        const minutos = String(Math.floor((diferencia % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, '0');
        const segundos = String(Math.floor((diferencia % (1000 * 60)) / 1000)).padStart(2, '0');

        // ✅ Actualizamos el DOM
        porId('dias').textContent = dias;
        porId('horas').textContent = horas;
        porId('minutos').textContent = minutos;
        porId('segundos').textContent = segundos;

    }, 1000);
}



// Agrupar mensajes por position
function agruparPorPosition(mensajes: DetalleMensaje[]): DetalleMensaje[][] {
    const grupos: Record<string, DetalleMensaje[]> = {};

    mensajes.forEach(msg => {
        const posicion = String(msg.position);
        if (!grupos[posicion]) {
            grupos[posicion] = [];
        }
        grupos[posicion].push(msg);
    });

    // Ordenar grupos por position
    return Object.keys(grupos)
        .sort((a, b) => Number(a) - Number(b))
        .map(pos => grupos[pos]);
}

// Viste la página con el tema del mensaje y la tarjeta de quien lo envía.
function aplicarPortada(tema: string | null | undefined, banerUser: BannerUsuario | undefined): void {
    aplicarTemaMensaje(tema);
    apariencia.pintarTarjeta(tema, banerUser);
}

// Tema visual del mensaje: colores de la página y partículas de ambiente.
function aplicarTemaMensaje(tema: string | null | undefined): void {
    apariencia.aplicarTema(document.body, tema);
    apariencia.iniciarAmbiente(document.body, tema);
}

// Mostrar grupo de mensajes

function mostrarGrupo(index: number): void {
    if (index >= groupedMessages.length) {
        mostrarPantallaFinal();
        return;
    }

    const grupo = groupedMessages[index];
    const container = document.querySelector<HTMLElement>(".card")!;
    const esUltimoGrupo = index === groupedMessages.length - 1;

    // Si es la primera vez → creamos la estructura base con reproductor
if (!porId("contenedorMensajes")) {
    container.innerHTML = `
        <div class="vw-reveal" id="contenedorMensajes"></div>
        <div class="vw-next d-none" id="botonSiguienteContainer">
            <button id="botonSiguiente" class="btn btn-outline-primary">
                Continuar <i class="fa-solid fa-arrow-right"></i>
            </button>
        </div>

        <small class="vw-progress" id="contadorGrupos"></small>
    `;
}

    const contenedorMensajes = porId("contenedorMensajes");
    contenedorMensajes.innerHTML = "";

    const botonContainer = porId("botonSiguienteContainer");
    const botonSiguiente = porId("botonSiguiente");
    const contador = porId("contadorGrupos");
    // Oculto hasta que termine esta parte: un doble toque se saltaría la siguiente.
    botonContainer.classList.add("d-none");
    contador.textContent = `Parte ${index + 1} de ${groupedMessages.length}`;

    // Encabezados, contenidos y cierres, cada tipo en el orden en que se crearon
    const mensajesOrdenados = [...grupo].sort((a, b) => Number(a.priority) - Number(b.priority));

    let mensajesCompletados = 0;
    let mensajesOcultos = 0;
    mensajesOrdenados.forEach((msg, idx) => {
        const msgDiv = document.createElement("div");
        msgDiv.className = "gm-reveal-item opacity-0";

        // 🎨 Fondo del div (gradiente o color sólido)
        if (msg.background_color && msg.background_color2) {
            msgDiv.style.background = `linear-gradient(135deg, ${msg.background_color}, ${msg.background_color2})`;
        } else {
            msgDiv.style.backgroundColor = msg.background_color || "transparent";
        }

        // Fuente y transición
        msgDiv.style.fontFamily = msg.font_family ?? "";
        msgDiv.style.fontSize = `${msg.font_size}px`;
        msgDiv.style.transition = "opacity 0.5s ease-in-out";

        // Contenedor de texto
        const textoElemento = document.createElement("div");
        textoElemento.className = "mensaje-texto";

        // 🎨 Texto (gradiente o color sólido)
        if (msg.text_color && msg.text_color2) {
            textoElemento.style.background = `linear-gradient(135deg, ${msg.text_color}, ${msg.text_color2})`;
            textoElemento.style.setProperty("-webkit-background-clip", "text");
            textoElemento.style.setProperty("-webkit-text-fill-color", "transparent");
        } else {
            textoElemento.style.color = msg.text_color || "#000000";
        }

        msgDiv.appendChild(textoElemento);
        contenedorMensajes.appendChild(msgDiv);

        // Animación de entrada elegida para esta parte (máquina de escribir por defecto)
        setTimeout(() => {
            if (!msgDiv.isConnected) return; // ya se pasó a otra parte
            msgDiv.classList.remove("opacity-0");
            apariencia.animarTexto(textoElemento, msg.detail ?? "", msg.animation, () => {
                if (!msgDiv.isConnected) return;
                mensajesCompletados++;

                if (mensajesCompletados === mensajesOrdenados.length && !esUltimoGrupo) {
                    botonContainer.classList.remove("d-none");
                }

                setTimeout(() => {
                    msgDiv.style.opacity = "0";
                    setTimeout(() => {
                        msgDiv.style.display = "none";
                        mensajesOcultos++;

                        if (esUltimoGrupo && msgDiv.isConnected && mensajesOcultos === mensajesOrdenados.length) {
                            mostrarPantallaFinal();
                        }
                    }, 500);
                }, Number(msg.display_time) * 1000);
            });
        }, idx * 300);
    });


    // Botón siguiente grupo
    botonSiguiente.onclick = () => {
        currentGroupIndex++;
        mostrarGrupo(currentGroupIndex);
    };
}

function mostrarPantallaFinal(): void {
    const container = document.querySelector<HTMLElement>(".card")!;
    container.innerHTML = `
        <div class="message-finished">
            <div class="finished-mark">
                <i class="fa-solid fa-check"></i>
            </div>
            <span class="gm-eyebrow">Fin del mensaje</span>
            <h3>Gracias por leer</h3>
            <p>¿Qué te pareció? Deja tu reacción y, si quieres, unas palabras.</p>
            <div id="reaccionesFinales"></div>
        </div>
    `;

    agregarReacciones(porId("reaccionesFinales"));
}




// Con el diálogo cerrado, el botón principal permite volver a abrirlo.
function pedirPassword(messageId: string, motivo: string | undefined): void {
    porId('motivoPassword').textContent = motivo ? `${motivo}.` : "Ingresa la contraseña para ver este mensaje.";
    mostrarBoton("Escribir la contraseña", () => mostrarModalPassword(messageId));
    mostrarModalPassword(messageId);
}

// 🔹 Mostramos modal y solicitamos contraseña
function mostrarModalPassword(messageId: string): void {
    const elemento = porId('modalPassword');
    const modal = bootstrap.Modal.getOrCreateInstance(elemento);
    const campo = porId<HTMLInputElement>('inputPassword');
    const boton = porId<HTMLButtonElement>('btnCheckPassword');
    const error = porId('errorPassword');
    const mostrarError = (texto: string): void => {
        error.textContent = texto;
        error.classList.toggle("d-none", !texto);
    };

    mostrarError("");
    elemento.addEventListener('shown.bs.modal', () => campo.focus(), { once: true });
    modal.show();

    porId<HTMLFormElement>('formPassword').onsubmit = async evento => {
        evento.preventDefault();
        if (boton.disabled) return;
        const password = campo.value;

        if (!password.trim()) {
            mostrarError("La contraseña es obligatoria");
            return;
        }

        boton.disabled = true;
        try {
            const res = await fetch(`/api/message/${encodeURIComponent(messageId)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password })
            });
            const result = await res.json() as RespuestaMensaje;
            if (!result.success || !result.content) {
                mostrarError(result.error || "Contraseña incorrecta");
                return;
            }
            modal.hide();
            currentMessageHash = messageId;
            passwordMensaje = password;
            currentReactions = normalizarReacciones(result.content.reactions);
            actualizarVistaConMensaje(result.content.message, result.content.banerUser, result.vistasRestantes ?? null);
        } catch (err) {
            console.error(err);
            mostrarError("No se pudo comprobar la contraseña. Inténtalo de nuevo.");
        } finally {
            boton.disabled = false;
        }
    };
}

// 🔹 Pinta la portada del mensaje (al cargar o tras desbloquearlo con contraseña)
function actualizarVistaConMensaje(message: Mensaje, banerUser: BannerUsuario | undefined, vistasRestantes: number | null): void {
    aplicarPortada(message.theme, banerUser);
    messageLinkSong = message.link_song;

    porId('messageTitle').textContent = message.title;
    porId('messageStatus').textContent = message.estado ? "Activo" : "Inactivo";
    mostrarVistasRestantes(vistasRestantes);

    if (message.qr_code) {
        porId('qrContainer').style.display = 'block';
        porId<HTMLImageElement>('qrImage').src = message.qr_code;
    }

    porId('messageLink').textContent = "Abrir enlace del mensaje";
    porId<HTMLAnchorElement>('messageLink').href = message.link ?? '';

    configurarBotonDetalles(true);
}
// ─── Música de fondo ────────────────────────────────────────────────────────
// Se usa la API de iframes de YouTube en lugar de un <iframe autoplay=1>:
// en iPhone/iPad Safari no deja sonar un vídeo con audio salvo que play() se
// llame durante un toque del usuario. Por eso el reproductor se crea en cuanto
// el mensaje está listo y se pone en marcha en el clic de "Abrir mensaje".
// Si aun así el navegador lo bloquea (Android dentro de WhatsApp, Instagram,
// Facebook..., o cualquier navegador que no cuente el toque como permiso para
// el iframe de YouTube), se muestra el reproductor a tamaño visible para que
// la persona toque ▶ dentro de él: ese toque sí lo acepta cualquier navegador.

let ytPlayer: YTPlayer | null = null;
let ytPlayerListo = false;
let ytApiPromesa: Promise<YTNamespace> | null = null;
let musicaSolicitada = false;
let ytApiFallo = false;
let musicaVigilancia: ReturnType<typeof setTimeout> | undefined;

function idVideoYoutube(embedUrl: string): string | null {
    const coincidencia = /\/embed\/([\w-]{6,20})/.exec(embedUrl);
    return coincidencia ? coincidencia[1] : null;
}

function cargarApiYoutube(): Promise<YTNamespace> {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytApiPromesa) return ytApiPromesa;

    ytApiPromesa = new Promise<YTNamespace>((resolve, reject) => {
        const anterior = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (typeof anterior === "function") anterior();
            resolve(window.YT!);
        };

        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => reject(new Error("No se pudo cargar la API de YouTube"));
        document.head.appendChild(script);
    });

    return ytApiPromesa;
}

// El contenedor vive fuera de .card (que se reescribe con innerHTML en cada
// grupo): mover o recrear un iframe lo recarga y cortaría la música.
function contenedorReproductor(): HTMLElement {
    let contenedor = document.getElementById("reproductorYoutubeContainer");
    if (contenedor) return contenedor;

    contenedor = document.createElement("div");
    contenedor.id = "reproductorYoutubeContainer";
    contenedor.className = "vw-player vw-player-oculto";
    contenedor.innerHTML = `
        <p class="vw-player-ayuda d-none" id="ayudaMusica">
            <i class="fa-solid fa-hand-pointer"></i> Toca ▶ en el reproductor para escuchar la canción.
        </p>
        <div class="vw-player-frame"><div id="youtubePlayer"></div></div>
        <p class="vw-player-ayuda d-none" id="errorMusica"></p>
        <button type="button" id="btnActivarMusica" class="btn btn-primary vw-player-unlock d-none">
            <i class="fa-solid fa-volume-high"></i> Toca para activar la música
        </button>
    `;

    const escenario = document.querySelector(".vw-stage") || document.body;
    escenario.appendChild(contenedor);

    contenedor.querySelector("#btnActivarMusica")!.addEventListener("click", () => {
        reproducirMusica();
        // Si el navegador sigue sin dejar sonar la música desde la página,
        // el reproductor ya está a la vista para tocar ▶ dentro de él.
        contenedor!.querySelector(".vw-player-frame")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    return contenedor;
}

function prepararReproductor(): void {
    if (ytPlayer) return;

    const embed = safeYoutubeEmbed(messageLinkSong, DEFAULT_EMBED_SONG);
    const videoId = idVideoYoutube(embed) || idVideoYoutube(DEFAULT_EMBED_SONG);

    contenedorReproductor();

    cargarApiYoutube()
        .then(YT => {
            if (ytPlayer) return;
            ytPlayer = new YT.Player("youtubePlayer", {
                width: "100%",
                height: "64",
                videoId,
                playerVars: {
                    autoplay: 0,
                    controls: 1,
                    loop: 1,
                    playlist: videoId, // necesario para que loop funcione con un solo vídeo
                    playsinline: 1,    // en iPhone evita que se abra a pantalla completa
                    modestbranding: 1,
                    rel: 0,
                    // Sin origin, algunos navegadores móviles descartan los
                    // mensajes entre la página y el reproductor (playVideo, etc.).
                    origin: window.location.origin
                },
                events: {
                    onReady: () => {
                        ytPlayerListo = true;
                        // Si el usuario tocó "Abrir mensaje" antes de que el
                        // reproductor estuviera listo, se intenta ahora.
                        if (musicaSolicitada) reproducirMusica();
                    },
                    onStateChange: evento => {
                        if (evento.data === YT.PlayerState.PLAYING) {
                            ocultarBotonActivarMusica();
                        }
                    },
                    onError: evento => mostrarErrorMusica(evento.data)
                }
            });
        })
        .catch(error => {
            console.error(error);
            ytApiFallo = true;
            if (musicaSolicitada) mostrarErrorMusica(0);
        });
}

// El mensaje no se pudo abrir: que no quede sonando la canción.
function detenerMusica(): void {
    musicaSolicitada = false;
    clearTimeout(musicaVigilancia);
    if (ytPlayer && ytPlayerListo) ytPlayer.pauseVideo();
    contenedorReproductor().classList.add("vw-player-oculto");
}

function iniciarMusica(): void {
    musicaSolicitada = true;
    contenedorReproductor().classList.remove("vw-player-oculto");
    reproducirMusica();
}

function reproducirMusica(): void {
    if (ytApiFallo) {
        mostrarErrorMusica(0);
        return;
    }
    if (!ytPlayer || !ytPlayerListo) {
        // Aún cargando: onReady lo intentará y la vigilancia ofrecerá el botón.
        vigilarMusica();
        return;
    }

    try {
        ytPlayer.unMute();
        ytPlayer.setVolume(100);
        ytPlayer.playVideo();
    } catch (error) {
        console.error(error);
    }

    vigilarMusica();
}

// Si a los pocos segundos no suena (bloqueo de autoplay), se pide un toque.
function vigilarMusica(): void {
    clearTimeout(musicaVigilancia);
    musicaVigilancia = setTimeout(() => {
        const sonando = ytPlayer && ytPlayerListo
            && typeof ytPlayer.getPlayerState === "function"
            && ytPlayer.getPlayerState() === window.YT?.PlayerState.PLAYING
            && !ytPlayer.isMuted();

        if (!sonando) mostrarAyudaMusica();
    }, 2500);
}

// El navegador no dejó sonar la música desde la página: se agranda el
// reproductor (con 64 px de alto no se ve el botón ▶ de YouTube) y se avisa.
function mostrarAyudaMusica(): void {
    const contenedor = contenedorReproductor();
    // Si YouTube ya dio error, el aviso del error es lo que debe verse.
    if (contenedor.classList.contains("vw-player-error")) return;
    contenedor.classList.add("vw-player-bloqueado");
    document.getElementById("ayudaMusica")?.classList.remove("d-none");
    document.getElementById("btnActivarMusica")?.classList.remove("d-none");
}

function ocultarBotonActivarMusica(): void {
    clearTimeout(musicaVigilancia);
    document.getElementById("btnActivarMusica")?.classList.add("d-none");
    document.getElementById("ayudaMusica")?.classList.add("d-none");
    contenedorReproductor().classList.remove("vw-player-bloqueado");
}

// Códigos de error de la API de iframes de YouTube.
// 101/150/153: el dueño del vídeo no permite verlo fuera de YouTube
// (a veces solo en móviles). 100: el vídeo no existe o es privado.
// 0 (propio): no se pudo cargar el reproductor (red o bloqueador de anuncios).
function mostrarErrorMusica(codigo: number): void {
    console.error(`El reproductor de YouTube devolvió el error ${codigo}`);
    clearTimeout(musicaVigilancia);

    const contenedor = contenedorReproductor();
    contenedor.classList.add("vw-player-error");
    contenedor.classList.remove("vw-player-bloqueado");
    document.getElementById("btnActivarMusica")?.classList.add("d-none");
    document.getElementById("ayudaMusica")?.classList.add("d-none");

    const aviso = document.getElementById("errorMusica");
    if (!aviso) return;

    const videoId = idVideoYoutube(safeYoutubeEmbed(messageLinkSong, DEFAULT_EMBED_SONG));
    const motivo = codigo === 100
        ? "La canción de este mensaje ya no está disponible en YouTube."
        : codigo === 0 ? "No se pudo cargar el reproductor de la canción."
        : "La canción de este mensaje no se puede reproducir aquí en este dispositivo.";
    aviso.textContent = motivo + " ";
    if (videoId) {
        const enlace = document.createElement("a");
        enlace.href = `https://www.youtube.com/watch?v=${videoId}`;
        enlace.target = "_blank";
        enlace.rel = "noopener";
        enlace.textContent = "Escúchala en YouTube";
        aviso.appendChild(enlace);
    }
    aviso.classList.remove("d-none");
}


function normalizarReacciones(reactions: Partial<ResumenReacciones> | null | undefined): ResumenReacciones {
    const counts: Record<TipoReaccion, number> = {
        like: 0,
        love: 0,
        smile: 0,
        clap: 0,
        star: 0
    };

    return {
        counts: { ...counts, ...(reactions?.counts || {}) },
        selectedReaction: reactions?.selectedReaction || null
    };
}

async function cargarReacciones(): Promise<ResumenReacciones> {
    if (!currentMessageHash) return normalizarReacciones(currentReactions);

    const encodedId = encodeURIComponent(currentMessageHash);
    const response = await fetch(`/api/message/${encodedId}/reactions`);
    const data: RespuestaReacciones = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.error || "No se pudieron cargar las reacciones");
    }

    currentReactions = normalizarReacciones(data.reactions);
    return currentReactions;
}

function pintarReacciones(reactionsDiv: HTMLElement): void {
    const reactions = normalizarReacciones(currentReactions);

    reactionsDiv.querySelectorAll<HTMLButtonElement>(".reaction-button").forEach(button => {
        const reactionType = button.dataset.reactionType as TipoReaccion;
        const total = reactions.counts[reactionType] || 0;
        const count = button.querySelector(".reaction-count");

        button.classList.toggle("active", reactions.selectedReaction === reactionType);
        if (count) count.textContent = String(total);
    });
}

function mostrarEstadoReaccion(texto: string, esError = false): void {
    const estado = document.getElementById("reactionStatus");
    if (!estado) return;
    estado.textContent = texto;
    estado.classList.toggle("is-error", esError);
}

// Nombre y comentario que ya se guardaron con la reacción.
let textoGuardado = "";

async function guardarReaccion(reactionType: TipoReaccion, button: HTMLButtonElement, reactionsDiv: HTMLElement): Promise<void> {
    if (!currentMessageHash) return;

    const encodedId = encodeURIComponent(currentMessageHash);
    const viewerName = (document.getElementById("reactionViewerName") as HTMLInputElement | null)?.value.trim() || "";
    const comment = (document.getElementById("reactionComment") as HTMLTextAreaElement | null)?.value.trim() || "";
    const texto = `${viewerName}\n${comment}`;
    // Tocar la reacción ya elegida la quita, salvo que haya algo escrito sin guardar.
    const quitar = button.classList.contains("active") && (texto === "\n" || texto === textoGuardado);
    const method = quitar ? "DELETE" : "POST";
    const options: RequestInit = {
        method,
        headers: { "Content-Type": "application/json" }
    };

    if (!quitar) {
        options.body = JSON.stringify({
            reactionType,
            viewerName,
            comment
        });
    }

    button.disabled = true;

    try {
        const response = await fetch(`/api/message/${encodedId}/reactions`, options);
        const data: RespuestaReacciones = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.error || "No se pudo guardar la reaccion");
        }

        textoGuardado = quitar ? "" : texto;
        mostrarEstadoReaccion(quitar ? "Quitaste tu reacción."
            : comment ? "¡Gracias! Se guardaron tu reacción y tu comentario."
            : "¡Gracias! Se guardó tu reacción.");
        currentReactions = normalizarReacciones(data.reactions);
        pintarReacciones(reactionsDiv);
    } catch (error) {
        console.error(error);
        mostrarEstadoReaccion("No se pudo guardar tu reacción. Inténtalo de nuevo.", true);
    } finally {
        button.disabled = false;
    }
}

function agregarReacciones(container: HTMLElement): void {
    const reactionForm = document.createElement("div");
    reactionForm.className = "reaction-form";
    reactionForm.innerHTML = `
        <input
            id="reactionViewerName"
            class="reaction-input"
            type="text"
            maxlength="120"
            placeholder="Tu nombre (opcional)"
            autocomplete="name"
        >
        <textarea
            id="reactionComment"
            class="reaction-textarea"
            maxlength="1000"
            rows="3"
            placeholder="Comentario (opcional)"
        ></textarea>
    `;

    const reactionsDiv = document.createElement("div");
    reactionsDiv.className = "reactions";

    const reacciones: { type: TipoReaccion; icon: string; label: string }[] = [
        { type: "like", icon: "fa-thumbs-up", label: "Me gusta" },
        { type: "love", icon: "fa-heart", label: "Me encanta" },
        { type: "smile", icon: "fa-face-smile", label: "Sonrisa" },
        { type: "clap", icon: "fa-hands-clapping", label: "Aplausos" },
        { type: "star", icon: "fa-star", label: "Especial" }
    ];

    reacciones.forEach(reaccion => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "reaction-button";
        button.dataset.reactionType = reaccion.type;
        button.innerHTML = `
            <i class="fa-solid ${reaccion.icon}"></i>
            <span>${reaccion.label}</span>
            <strong class="reaction-count">0</strong>
        `;

        button.onclick = () => {
            guardarReaccion(reaccion.type, button, reactionsDiv);
        };

        reactionsDiv.appendChild(button);
    });

    const estado = document.createElement("p");
    estado.id = "reactionStatus";
    estado.className = "reaction-status";
    estado.setAttribute("role", "status");
    estado.textContent = "Toca una reacción para enviarla junto con tu comentario.";

    container.append(reactionForm, reactionsDiv, estado);
    pintarReacciones(reactionsDiv);

    cargarReacciones()
        .then(() => pintarReacciones(reactionsDiv))
        .catch(error => console.error(error));
}






// Ejecutar al cargar la página
cargarMensaje();
