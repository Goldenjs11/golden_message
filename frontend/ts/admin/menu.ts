// ts/admin/menu.ts (se sirve como /js/admin/menu.js): inicio del panel.
/* exported nuevoMensaje */ // se llama desde onclick en menu.html

/** Mensaje del listado completo (POST /api/messages con messageCompleto). */
type MensajeMenu = Pick<Mensaje, 'id' | 'title' | 'estado' | 'compartido' | 'created_at' | 'link_song' | 'theme' | 'link' | 'qr_code'> & {
  details?: DetalleMensaje[];
  propio: boolean;
  /** Nombre público de quien lo envía, si es de otra persona y lo comparte. */
  autor: string | null;
};

type FiltroMenu = 'todos' | 'mios' | 'otros';

// Catálogo de animaciones y temas: lo publica /js/core/apariencia.js, que se carga antes.
const apariencia = window.gmApariencia!;

let idUsuarioA: number | null = null;
let mensajes: MensajeMenu[] = [];
let filtro: FiltroMenu = 'todos';
let mensajeAbierto: MensajeMenu | null = null;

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


document.addEventListener("DOMContentLoaded", async () => {
  cargarUsuarioDesdeSessionStorage();
  if (!idUsuarioA) return; // core/shell.ts recupera la sesión o lleva al ingreso

  try {
    const response = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idUsuario: idUsuarioA, messageCompleto: true })
    });

    const datos: { messages?: MensajeMenu[] } = await response.json();
    if (!response.ok) {
      mostrarVacio('No se pudieron cargar tus mensajes', window.gmTextoError!(response.status, null, 'Recarga la página para intentarlo de nuevo.'));
      return;
    }
    mensajes = datos.messages || [];
    renderMessages();
  } catch (error) {
    console.error('Error al cargar los datos:', error);
    mostrarVacio('No se pudieron cargar tus mensajes', 'Revisa tu conexión y recarga la página.');
  }
});


// Elementos de menu.html. Si alguno falta, el script falla igual que antes.
const messagesList = document.getElementById('messagesList')!;
const viewer = document.getElementById('viewer')!;
const viewerTitle = document.getElementById('viewerTitle')!;
const viewerSubtitle = document.getElementById('viewerSubtitle')!;
const viewerQr = document.getElementById('viewerQr')!;
const viewerLink = document.getElementById('viewerLink') as HTMLAnchorElement;
const qrImage = document.getElementById('qrImage') as HTMLImageElement;
const btnShare = document.getElementById('btnShare') as HTMLButtonElement;

function mostrarVacio(titulo: string, texto: string): void {
  messagesList.innerHTML = `
    <div class="gm-empty">
      <i class="fa-regular fa-envelope-open"></i>
      <h3>${escapeHtml(titulo)}</h3>
      <p>${escapeHtml(texto)}</p>
    </div>
  `;
}

document.querySelectorAll<HTMLButtonElement>('.ms-filter').forEach(boton => {
  boton.addEventListener('click', () => {
    filtro = boton.dataset.filter as FiltroMenu;
    document.querySelectorAll('.ms-filter').forEach(b => {
      b.classList.toggle('is-active', b === boton);
      b.setAttribute('aria-pressed', String(b === boton));
    });
    renderMessages();
  });
});

// ✅ Renderizar lista de mensajes desde backend (manteniendo time y compartido)
function renderMessages(): void {
  const visibles = mensajes.filter(m => filtro === 'todos' || m.propio === (filtro === 'mios'));
  messagesList.innerHTML = '';

  if (visibles.length === 0) {
    if (filtro === 'otros') mostrarVacio('Nada por aquí', 'Todavía nadie ha compartido mensajes.');
    else mostrarVacio('Aún no tienes mensajes', 'Crea tu primer mensaje y aparecerá aquí.');
    activarObserver();
    return;
  }
visibles.forEach(m => {
  const fecha = m.created_at ? timeAgo(m.created_at) : 'hoy';

  const el = document.createElement('div');
  el.className = 'card-msg';
  el.setAttribute("data-id-message", String(m.id)); // clave para observer

  el.innerHTML = `
    <div class="card-msg-head">
      <h4>${escapeHtml(m.title)}</h4>
      <span class="time">${fecha}</span>
    </div>
    <div class="card-msg-stage" id="message-${escapeHtml(m.id)}"></div>
    <div class="card-msg-foot">
      <span class="gm-badge ${m.compartido ? 'gm-badge-compartido' : 'gm-badge-privado'}">
        ${m.compartido ? 'Compartido' : 'Privado'}
      </span>
      ${m.propio ? '' : `<small>De ${escapeHtml(m.autor || 'Anónimo')}</small>`}
    </div>
  `;

  el.onclick = () => openMessage(m);
  messagesList.appendChild(el);

  // La vista previa usa el tema del mensaje (colores y partículas dentro de la tarjeta)
  const escenario = el.querySelector<HTMLElement>('.card-msg-stage')!;
  escenario.classList.add('gm-theme-preview');
  apariencia.aplicarTema(escenario, m.theme);

  // Guardamos los detalles para usarlos en el observer
  el.dataset.details = JSON.stringify(m.details);
  el.dataset.linkSong = m.link_song || "";
});

// Al final de renderMessages()
activarObserver();


}


// ─── Reproducción en el panel ───────────────────────────────────────────────
// Solo se reproduce un mensaje a la vez: el que está más cerca del centro de la
// pantalla. Al cambiar de mensaje, el anterior se detiene del todo (se corta su
// bucle de animación y se quita su reproductor de YouTube para que deje de sonar).

let activeId: string | null = null;
// Cada reproducción tiene su número; los temporizadores de una reproducción
// anterior lo comparan y se detienen solos si ya no es la activa.
let reproduccionActual = 0;
let observer: IntersectionObserver | null = null;
const tarjetasVisibles = new Set<HTMLElement>();
let recalculoPendiente = false;

function activarObserver(): void {
  if (observer) observer.disconnect(); // limpiar si ya existe
  detenerMensajeActivo();
  tarjetasVisibles.clear();

  observer = new IntersectionObserver((entries) => {
    // El observer solo informa de las tarjetas que cambiaron: se guarda el
    // conjunto completo de visibles para comparar todas entre sí.
    entries.forEach(entry => {
      const tarjeta = entry.target as HTMLElement;
      if (entry.isIntersecting) tarjetasVisibles.add(tarjeta);
      else tarjetasVisibles.delete(tarjeta);
    });
    // Abrir o cerrar una tarjeta mueve a las demás y vuelve a avisar aquí: mientras
    // la activa siga a la vista no se cambia, o dos tarjetas se turnarían sin parar.
    const activaVisible = [...tarjetasVisibles].some(t => t.isConnected && t.dataset.idMessage === activeId);
    if (!activaVisible) elegirMensajeActivo();
  }, { root: null, threshold: [0, 0.25, 0.5, 0.75, 1] });

  document.querySelectorAll<HTMLElement>('.card-msg').forEach(card => observer!.observe(card));
}

// Al desplazarse, el mensaje más cercano al centro puede cambiar sin que cambie
// la visibilidad de ninguna tarjeta: se recalcula una vez por fotograma.
function programarRecalculo(): void {
  if (recalculoPendiente) return;
  recalculoPendiente = true;
  requestAnimationFrame(() => {
    recalculoPendiente = false;
    elegirMensajeActivo();
  });
}
// capture: en escritorio quien se desplaza es la lista (.ms-list), no la ventana.
window.addEventListener('scroll', programarRecalculo, { passive: true, capture: true });
window.addEventListener('resize', programarRecalculo);

function elegirMensajeActivo(): void {
  const centroPantalla = window.innerHeight / 2;
  let masCercana: HTMLElement | null = null;
  let menorDistancia = Infinity;

  tarjetasVisibles.forEach(tarjeta => {
    if (!tarjeta.isConnected) return;
    // Distancia al borde más próximo (0 si el centro cae dentro). No se mide al centro
    // de la tarjeta porque ese punto se mueve cuando la tarjeta se abre o se cierra.
    const rect = tarjeta.getBoundingClientRect();
    const distancia = Math.max(rect.top - centroPantalla, centroPantalla - rect.bottom, 0);
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      masCercana = tarjeta;
    }
  });

  if (!masCercana) return; // ninguna a la vista: se mantiene la última activa
  const idMessage = (masCercana as HTMLElement).getAttribute("data-id-message");
  if (!idMessage || idMessage === activeId) return;

  detenerMensajeActivo();
  activeId = idMessage;
  const reproduccion = ++reproduccionActual;

  const details: DetalleMensaje[] = JSON.parse((masCercana as HTMLElement).dataset.details ?? '[]');
  const linkSong = (masCercana as HTMLElement).dataset.linkSong ?? '';
  mostrarGrupo(details, 0, idMessage, linkSong, reproduccion);
}

function detenerMensajeActivo(): void {
  reproduccionActual++; // invalida los temporizadores del mensaje que sonaba
  if (activeId) {
    // Vaciar el escenario quita también el iframe: así se corta la música.
    const escenario = document.getElementById(`message-${activeId}`);
    if (escenario) escenario.innerHTML = "";
  }
  activeId = null;
}

function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = (now.getTime() - date.getTime()) / 1000; // diferencia en segundos

  if (diff < 60) return "hace unos segundos";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return "ayer";
  return date.toLocaleDateString("es-CO", { day: "2-digit", month: "short" });
}


// ✅ Abrir mensaje en el panel lateral: sus textos y, si es propio, su enlace y su QR
function openMessage(m: MensajeMenu): void {
  mensajeAbierto = m;
  viewerTitle.textContent = m.title;
  viewerSubtitle.textContent = `${m.propio ? 'Tuyo' : `De ${m.autor || 'Anónimo'}`} · ${timeAgo(m.created_at)}`;

  const caja = document.createElement('div');
  caja.className = 'message-viewer';
  const textos = agruparPorPosition(m.details ?? []).flat().map(d => d.detail ?? '');
  for (const texto of textos.length > 0 ? textos : ['Este mensaje todavía no tiene textos.']) {
    const parrafo = document.createElement('p');
    parrafo.textContent = texto;
    caja.appendChild(parrafo);
  }
  if (m.propio) {
    const editar = document.createElement('a');
    editar.href = `/admin/creacionmensajes?id=${m.id}`;
    editar.textContent = 'Editar mensaje';
    caja.appendChild(editar);
  }
  viewer.replaceChildren(caja);

  btnShare.disabled = !m.link;
  viewerQr.classList.toggle('d-none', !m.link || !m.qr_code);
  if (m.link && m.qr_code) {
    qrImage.src = m.qr_code;
    viewerLink.href = m.link;
  }
  // En el móvil el panel queda debajo de la lista.
  document.getElementById('viewerCard')!.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

const contenidoBotonCompartir = btnShare.innerHTML;

btnShare.addEventListener('click', async () => {
  if (!mensajeAbierto?.link) return;
  const { title, link } = mensajeAbierto;
  try {
    if (navigator.share) {
      await navigator.share({ title, url: link });
      return;
    }
    await navigator.clipboard.writeText(link);
    btnShare.textContent = 'Enlace copiado';
  } catch (error) {
    if ((error as Error).name === 'AbortError') return; // cerró el menú de compartir
    btnShare.textContent = 'No se pudo copiar';
  }
  setTimeout(() => { btnShare.innerHTML = contenidoBotonCompartir; }, 2000);
});

// ✅ Crear nuevo mensaje
function nuevoMensaje(): void {
  window.location.href = '/admin/creacionmensajes';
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


// El escenario crece si hace falta, pero no se encoge entre un grupo y el siguiente:
// así las tarjetas de abajo no saltan mientras el mensaje se repite.
function conservarAltura(escenario: HTMLElement): void {
  if (escenario.offsetHeight > 0) escenario.style.minHeight = `${escenario.offsetHeight}px`;
}

/* Funcion Mostrar Mensajes */
function mostrarGrupo(messageDetails: DetalleMensaje[], index: number, idMessage: string, messageLinkSong: string, reproduccion: number): void {
  // Otro mensaje tomó el centro de la pantalla: esta reproducción se detiene.
  if (reproduccion !== reproduccionActual) return;

  const groupedMessages = agruparPorPosition(messageDetails);
  if (groupedMessages.length === 0) return; // sin textos no hay nada que reproducir

  // 👉 Si llegamos al final de los grupos → reiniciamos en 0 después de un pequeño delay
  if (index >= groupedMessages.length) {
    setTimeout(() => {
      mostrarGrupo(messageDetails, 0, idMessage, messageLinkSong, reproduccion);
    }, 1000); // 1 segundo de pausa antes de repetir todo
    return;
  }

  const grupo = groupedMessages[index];
  const container = document.getElementById(`message-${idMessage}`)!;

  // Si es la primera vez → creamos la estructura base con IDs únicos
  if (!document.getElementById(`contenedorMensajes-${idMessage}`)) {
    container.innerHTML = `
      <div class="gm-reveal-stage" id="contenedorMensajes-${idMessage}"></div>

      <!-- Reproductor de YouTube -->
      <div id="reproductorYoutubeContainer-${idMessage}" class="gm-mini-player">
          <iframe id="youtubePlayer-${idMessage}"
              width="100%" height="64"
              src="${escapeHtml(safeYoutubeEmbed(messageLinkSong, "https://www.youtube.com/embed/MATmOn-Nk5Y?autoplay=1&mute=0&loop=1&playlist=MATmOn-Nk5Y&controls=1&modestbranding=1&rel=0"))}"
              title="Reproductor YouTube"
              frameborder="0"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowfullscreen>
          </iframe>
      </div>

      <small class="gm-reveal-counter" id="contadorGrupos-${idMessage}"></small>
    `;
  }

  const contenedorMensajes = document.getElementById(`contenedorMensajes-${idMessage}`)!;
  conservarAltura(contenedorMensajes);
  contenedorMensajes.innerHTML = "";

  const contador = document.getElementById(`contadorGrupos-${idMessage}`)!;
  contador.textContent = `Mostrando grupo ${index + 1} de ${groupedMessages.length}`;

  // Encabezados, contenidos y cierres, cada tipo en el orden en que se crearon
  const mensajesOrdenados = [...grupo].sort((a, b) => Number(a.priority) - Number(b.priority));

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

    // Animación de entrada elegida para esta parte
    setTimeout(() => {
      if (reproduccion !== reproduccionActual) return;
      msgDiv.classList.remove("opacity-0");
      apariencia.animarTexto(textoElemento, msg.detail ?? "", msg.animation, () => {
        setTimeout(() => {
          msgDiv.style.opacity = "0";
          setTimeout(() => {
            conservarAltura(contenedorMensajes);
            msgDiv.style.display = "none";

            // 👉 Cuando se ha ocultado el último de este grupo, pasamos al siguiente (una sola vez)
            mensajesOcultos++;
            if (mensajesOcultos === mensajesOrdenados.length) {
              setTimeout(() => {
                mostrarGrupo(messageDetails, index + 1, idMessage, messageLinkSong, reproduccion);
              }, 500); // medio segundo antes de avanzar
            }

          }, 500);
        }, Number(msg.display_time) * 1000);
      });
    }, idx * 300);
  });
}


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
