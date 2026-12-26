// ts/admin/perfil.ts (se sirve como /js/admin/perfil.js): "Gestión de perfil".

/** Campos del perfil que edita esta página (PUT /api/user/:id). */
interface PayloadPerfil {
  username_public: string;
  name: string;
  last_name: string;
  telefono: string;
  facebook_link: string;
  instagram_link: string;
  username_public_share: string;
  banner_bg1: string;
  banner_bg2: string;
  banner_text1: string;
  banner_text2: string;
}

/** PostgreSQL devuelve el indicador como booleano y los campos de texto vacíos como null. */
type PerfilUsuario = {
  [K in Exclude<keyof PayloadPerfil, 'username_public_share'>]: string | null
} & { username_public_share: boolean; email: string | null };

const campo = (id: string) => document.getElementById(id) as HTMLInputElement;

const usernameInput = campo("username");
const usernameDisplay = document.getElementById("usernameDisplay")!;
const bannerPreview = document.getElementById("bannerPreview")!;
const bannerBg1 = campo("bannerBg1");
const bannerBg2 = campo("bannerBg2");
const bannerText1 = campo("bannerText1");
const bannerText2 = campo("bannerText2");
const avatarInitial = document.getElementById("avatarInitial");
const shareBadge = document.getElementById("shareStatusBadge");
const shareSelect = document.getElementById("username_public_share") as HTMLSelectElement;
const changeState = document.getElementById("perfilChangeState");
const saveButton = document.querySelector<HTMLButtonElement>("#formPerfil .pf-save-btn");
let idUsuarioA: number | null = null;


// 📌 Guardamos los datos del usuario original
let usuarioOriginal: PayloadPerfil | undefined;

document.addEventListener("DOMContentLoaded", async () => {
  cargarUsuarioDesdeSessionStorage();
  datosUsuario();
  actualizarAvatar();
  actualizarBadge();
});

async function datosUsuario(): Promise<void> {
  if (saveButton) saveButton.disabled = true; // hasta tener los datos guardados
  if (!idUsuarioA) return; // core/shell.ts recupera la sesión o lleva al ingreso
  try {
    const response = await fetch(`/api/user/${idUsuarioA}`);
    const data: { user?: PerfilUsuario[] | null } = await response.json();
    const usuario = data.user?.[0];

    if (response.ok && usuario) cargarDatosEditarMenssage(usuario);
    else mostrarAlerta(window.gmTextoError!(response.status, null, "No se pudo cargar tu perfil. Recarga la página."), "danger", 0);
  } catch (error) {
    console.error('Error al cargar los datos:', error);
    mostrarAlerta("No se pudo cargar tu perfil. Recarga la página.", "danger", 0);
  }
}

function cargarDatosEditarMenssage(usuario: PerfilUsuario): void {
  // ✅ Llenamos los inputs con la info del usuario
  campo('username').value = usuario.username_public ?? '';
  campo('name').value = usuario.name ?? '';
  campo('last_name').value = usuario.last_name ?? '';
  campo('email').value = usuario.email ?? '';
  campo('telefono').value = usuario.telefono ?? '';
  campo('facebook_link').value = usuario.facebook_link ?? '';
  campo('instagram_link').value = usuario.instagram_link ?? '';
  shareSelect.value = String(usuario.username_public_share);

  // ✅ Cargamos los colores guardados del banner (o los valores por defecto de los inputs)
  bannerBg1.value = usuario.banner_bg1 || bannerBg1.value;
  bannerBg2.value = usuario.banner_bg2 || bannerBg2.value;
  bannerText1.value = usuario.banner_text1 || bannerText1.value;
  bannerText2.value = usuario.banner_text2 || bannerText2.value;

  bannerPreview.style.background = `linear-gradient(135deg, ${bannerBg1.value}, ${bannerBg2.value})`;
  usernameDisplay.style.background = `linear-gradient(45deg, ${bannerText1.value}, ${bannerText2.value})`;
  aplicarDegradadoTexto();

  // ✅ Mostramos el nombre del usuario en el banner
  window.gmApariencia!.ponerTexto(usernameDisplay, usuario.username_public || "Usuario");
  actualizarRedes();

  usuarioOriginal = obtenerPayloadActual();

  // ✅ Sincronizamos avatar y badge con los datos ya cargados
  actualizarAvatar();
  actualizarBadge();
  actualizarEstadoCambios();
}

// ✅ Iconos de redes: se ven solo si hay enlace, como en la tarjeta pública
function actualizarRedes(): void {
  for (const [idCampo, idIcono] of [['facebook_link', 'facebookLinkPreview'], ['instagram_link', 'instagramLinkPreview']]) {
    const enlace = campo(idCampo).value.trim();
    const icono = document.getElementById(idIcono) as HTMLAnchorElement;
    icono.classList.toggle("d-none", !enlace);
    if (enlace) icono.href = normalizarUrl(enlace);
    else icono.removeAttribute("href");
  }
}

function normalizarUrl(url: string): string {
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    return "https://" + url;
  }
  return url;
}

// ✅ Inicial del avatar a partir del nombre público de usuario
function actualizarAvatar(): void {
  if (!avatarInitial) return;
  const valor = (usernameInput.value || "").trim();
  avatarInitial.textContent = (window.gmApariencia!.letrasDe(valor)[0] ?? "U").toUpperCase();
}

// ✅ Estado del badge "compartir perfil"
function actualizarBadge(): void {
  if (!shareBadge || !shareSelect) return;
  const activo = shareSelect.value === "true";
  shareBadge.textContent = activo ? "Activo" : "Inactivo";
  shareBadge.classList.toggle("is-active", activo);
}

function obtenerPayloadActual(): PayloadPerfil {
  return {
    username_public: campo('username').value.trim(),
    name: campo('name').value.trim(),
    last_name: campo('last_name').value.trim(),
    telefono: campo('telefono').value.trim(),
    facebook_link: campo('facebook_link').value.trim(),
    instagram_link: campo('instagram_link').value.trim(),
    username_public_share: shareSelect.value,
    banner_bg1: bannerBg1.value,
    banner_bg2: bannerBg2.value,
    banner_text1: bannerText1.value,
    banner_text2: bannerText2.value
  };
}

function detectarCambios(): Partial<PayloadPerfil> {
  const nuevosDatos = obtenerPayloadActual();
  const cambios: Partial<PayloadPerfil> = {};
  if (!usuarioOriginal) return cambios;

  for (const key of Object.keys(nuevosDatos) as (keyof PayloadPerfil)[]) {
    if (nuevosDatos[key] !== usuarioOriginal[key]) {
      cambios[key] = nuevosDatos[key];
    }
  }

  return cambios;
}

function actualizarEstadoCambios(): void {
  if (!changeState || !saveButton) return;

  const cambios = detectarCambios();
  const hayCambios = Object.keys(cambios).length > 0;
  changeState.textContent = hayCambios ? `${Object.keys(cambios).length} cambio${Object.keys(cambios).length === 1 ? '' : 's'} pendiente${Object.keys(cambios).length === 1 ? '' : 's'}` : 'Sin cambios';
  changeState.classList.toggle('is-dirty', hayCambios);
  saveButton.disabled = !hayCambios;
}

// ✅ Cambiar nombre en vivo cuando el usuario edite el input
usernameInput.addEventListener("input", () => {
  window.gmApariencia!.ponerTexto(usernameDisplay, usernameInput.value || "Usuario");
  actualizarAvatar();
  actualizarEstadoCambios();
});

['facebook_link', 'instagram_link'].forEach(id => campo(id).addEventListener('input', actualizarRedes));

shareSelect?.addEventListener("change", () => {
  actualizarBadge();
  actualizarEstadoCambios();
});

for (const selector of ['#name', '#last_name', '#telefono', '#facebook_link', '#instagram_link', '#username', '#username_public_share']) {
  const field = document.querySelector(selector);
  if (field) {
    field.addEventListener('input', actualizarEstadoCambios);
    field.addEventListener('change', actualizarEstadoCambios);
  }
}

[bannerBg1, bannerBg2, bannerText1, bannerText2].forEach(input => {
  input.addEventListener('input', actualizarEstadoCambios);
});

// ✅ Cambiar colores en vivo
// ✅ Escuchar cambios en los colores del fondo
[bannerBg1, bannerBg2].forEach(input => {
  input.addEventListener("input", () => {
    bannerPreview.style.background = `linear-gradient(135deg, ${bannerBg1.value}, ${bannerBg2.value})`;
  });
});
[bannerText1, bannerText2].forEach(input => {
  input.addEventListener("input", () => {
    usernameDisplay.style.background = `linear-gradient(45deg, ${bannerText1.value}, ${bannerText2.value})`;
    aplicarDegradadoTexto();
  });
});

// 📌 Cargar usuario desde sessionStorage
// El texto del banner se pinta con el degradado recortado a las letras.
function aplicarDegradadoTexto(): void {
  usernameDisplay.style.setProperty("-webkit-background-clip", "text");
  usernameDisplay.style.setProperty("-webkit-text-fill-color", "transparent");
}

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



// 📌 Función para detectar cambios y enviarlos
async function guardarCambios(): Promise<void> {
  if (!usuarioOriginal) return;

  const nuevosDatos = obtenerPayloadActual();

  // ✅ Validación de enlaces
  const urlRegex = /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/.*)?$/i;

  if (nuevosDatos.facebook_link && !urlRegex.test(nuevosDatos.facebook_link)) {
    mostrarAlerta("El enlace de Facebook no es válido", "warning");
    return;
  }

  if (nuevosDatos.instagram_link && !urlRegex.test(nuevosDatos.instagram_link)) {
    mostrarAlerta("El enlace de Instagram no es válido", "warning");
    return;
  }

  if (!nuevosDatos.username_public || nuevosDatos.username_public.trim().length < 2) {
    mostrarAlerta("El nombre público del perfil es obligatorio", "warning");
    return;
  }

  const cambios = detectarCambios();

  if (Object.keys(cambios).length === 0) {
    mostrarAlerta("No hay cambios para guardar.", "info");
    actualizarEstadoCambios();
    return;
  }

  if (saveButton) saveButton.disabled = true;
  try {
    const response = await fetch(`/api/user/${idUsuarioA}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cambios, username_public: nuevosDatos.username_public }),
    });

    if (!response.ok) {
      const errorBody: { errors?: string[] } = await response.json().catch(() => ({}));
      mostrarAlerta(errorBody.errors?.join('. ') || window.gmTextoError!(response.status, errorBody, "No se pudo guardar tu perfil. Inténtalo de nuevo."), "warning", 9000);
      return;
    }

    await response.json();
    mostrarAlerta("Perfil actualizado correctamente", "success");

    // 🔄 Actualizar snapshot original
    usuarioOriginal = { ...usuarioOriginal, ...cambios };

  } catch (error) {
    console.error("Error al guardar el perfil:", error);
    mostrarAlerta("No se pudo conectar con el servidor. Inténtalo de nuevo.", "danger");
  } finally {
    actualizarEstadoCambios(); // vuelve a activar el botón si queda algo por guardar
  }
}

// 📌 Escuchar el submit del formulario
document.getElementById("formPerfil")!.addEventListener("submit", (e) => {
  e.preventDefault();
  guardarCambios();
});

let ocultarAlerta: ReturnType<typeof setTimeout> | undefined;

/** `tiempo` en milisegundos; 0 la deja fija. */
function mostrarAlerta(mensaje: string, tipo = "success", tiempo = 4000): void {
  const alertContainer = document.getElementById("alertContainer")!;
  const alerta = document.createElement("div");
  alerta.className = `alert alert-${tipo} alert-dismissible fade show`;
  alerta.setAttribute("role", "alert");
  // El texto puede venir del servidor: se inserta como texto, nunca como HTML.
  alerta.textContent = mensaje;
  const cerrar = document.createElement("button");
  cerrar.type = "button";
  cerrar.className = "btn-close";
  cerrar.setAttribute("data-bs-dismiss", "alert");
  cerrar.setAttribute("aria-label", "Cerrar");
  alerta.append(cerrar);
  alertContainer.replaceChildren(alerta);

  // ⏳ Cada aviso reinicia la cuenta: el temporizador del anterior no cierra este.
  clearTimeout(ocultarAlerta);
  if (tiempo > 0) ocultarAlerta = setTimeout(() => bootstrap.Alert.getOrCreateInstance(alerta).close(), tiempo);
}
