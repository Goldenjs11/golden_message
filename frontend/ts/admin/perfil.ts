// ts/admin/perfil.ts (se sirve como /js/admin/perfil.js): "Gestión de perfil".

/** Campos del perfil que edita esta página (PUT /api/user/:id). */
interface PayloadPerfil {
  username_public: string;
  name: string;
  last_name: string;
  email: string;
  telefono: string;
  facebook_link: string;
  instagram_link: string;
  username_public_share: string;
  banner_bg1: string;
  banner_bg2: string;
  banner_text1: string;
  banner_text2: string;
}

/** Perfil tal como lo devuelve GET /api/user/:id (los campos pueden faltar o ser null). */
type PerfilUsuario = { id?: number } & { [K in keyof PayloadPerfil]?: string | boolean | null };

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
const shareSelect = document.getElementById("username_public_share") as HTMLSelectElement | null;
const changeState = document.getElementById("perfilChangeState");
const saveButton = document.querySelector<HTMLButtonElement>("#formPerfil .pf-save-btn");
let idUsuarioA: number | null = null;
let usuario: PerfilUsuario | undefined;


// 📌 Guardamos los datos del usuario original
let usuarioOriginal: PerfilUsuario = {};

document.addEventListener("DOMContentLoaded", async () => {
  cargarUsuarioDesdeSessionStorage();
  datosUsuario();
  actualizarAvatar();
  actualizarBadge();
});

async function datosUsuario(): Promise<void> {
  if (!idUsuarioA) {
    console.error("No se encontró el ID del usuario en sessionStorage.");
    return;
  }
  try {
    const response = await fetch(`/api/user/${idUsuarioA}`);

    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);

    const data: { user: PerfilUsuario[] | null } = await response.json();
    usuario = data.user?.[0]; // ✅ Obtenemos solo el objeto de usuario


    if (usuario) {
      cargarDatosEditarMenssage(usuario);
    }

  } catch (error) {
    console.error('Error al cargar los datos:', error);
  }
}

function cargarDatosEditarMenssage(usuario: PerfilUsuario): void {
  // ✅ Llenamos los inputs con la info del usuario
  campo('username').value = String(usuario.username_public || '');
  campo('name').value = String(usuario.name || '');
  campo('last_name').value = String(usuario.last_name || '');
  campo('email').value = String(usuario.email || '');
  campo('telefono').value = String(usuario.telefono || '');
  campo('facebook_link').value = String(usuario.facebook_link || '');
  campo('instagram_link').value = String(usuario.instagram_link || '');
  campo('username_public_share').value = String(usuario.username_public_share || '');

  // ✅ Cargamos los colores guardados del banner (o los valores por defecto de los inputs)
  bannerBg1.value = String(usuario.banner_bg1 || bannerBg1.value);
  bannerBg2.value = String(usuario.banner_bg2 || bannerBg2.value);
  bannerText1.value = String(usuario.banner_text1 || bannerText1.value);
  bannerText2.value = String(usuario.banner_text2 || bannerText2.value);

  bannerPreview.style.background = `linear-gradient(45deg, ${bannerBg1.value}, ${bannerBg2.value})`;
  usernameDisplay.style.background = `linear-gradient(45deg, ${bannerText1.value}, ${bannerText2.value})`;
  aplicarDegradadoTexto();

  // ✅ Mostramos el nombre del usuario en el banner
  usernameDisplay.textContent = String(usuario.username_public || "Usuario");
  // ✅ Actualizamos los enlaces del banner
  const facebookPreview = document.getElementById('facebookLinkPreview')!;
  const instagramPreview = document.getElementById('instagramLinkPreview')!;

  if (usuario.facebook_link) {
    facebookPreview.setAttribute("href", normalizarUrl(String(usuario.facebook_link)));
    facebookPreview.style.display = "inline-block";
  } else {
    facebookPreview.style.display = "none";
  }

  if (usuario.instagram_link) {
    instagramPreview.setAttribute("href", normalizarUrl(String(usuario.instagram_link)));
    instagramPreview.style.display = "inline-block";
  } else {
    instagramPreview.style.display = "none";
  }

    // 📌 Guardamos copia de datos originales
  usuarioOriginal = { ...usuario };

  // ✅ Sincronizamos avatar y badge con los datos ya cargados
  actualizarAvatar();
  actualizarBadge();
  actualizarEstadoCambios();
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
  avatarInitial.textContent = valor ? valor.charAt(0).toUpperCase() : "U";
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
    email: campo('email').value.trim(),
    telefono: campo('telefono').value.trim(),
    facebook_link: campo('facebook_link').value.trim(),
    instagram_link: campo('instagram_link').value.trim(),
    username_public_share: campo('username_public_share').value,
    banner_bg1: bannerBg1.value,
    banner_bg2: bannerBg2.value,
    banner_text1: bannerText1.value,
    banner_text2: bannerText2.value
  };
}

function detectarCambios(): Partial<PayloadPerfil> {
  const nuevosDatos = obtenerPayloadActual();
  const cambios: Partial<PayloadPerfil> = {};

  for (const key of Object.keys(nuevosDatos) as (keyof PayloadPerfil)[]) {
    const valorOriginal = usuarioOriginal[key] ?? '';
    if (String(nuevosDatos[key]) !== String(valorOriginal)) {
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
  usernameDisplay.textContent = usernameInput.value || "Usuario";
  actualizarAvatar();
  actualizarEstadoCambios();
});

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
    bannerPreview.style.background = `linear-gradient(45deg, ${bannerBg1.value}, ${bannerBg2.value})`;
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

  try {
    const response = await fetch(`/api/user/${idUsuarioA}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cambios),
    });

    if (!response.ok) {
      const errorBody: { errors?: string[] } = await response.json().catch(() => ({}));
      const mensaje = errorBody.errors?.join(' ') || `Error HTTP: ${response.status}`;
      mostrarAlerta(`${mensaje}`, "warning");
      return;
    }

    await response.json();
    mostrarAlerta("Perfil actualizado correctamente", "success");

    // 🔄 Actualizar snapshot original
    usuarioOriginal = { ...usuarioOriginal, ...cambios };
    actualizarEstadoCambios();

  } catch (error) {
    mostrarAlerta("Error al guardar cambios", "danger");
  }
}

// 📌 Escuchar el submit del formulario
document.getElementById("formPerfil")!.addEventListener("submit", (e) => {
  e.preventDefault();
  guardarCambios();
});

function mostrarAlerta(mensaje: string, tipo = "success", tiempo = 3000): void {
  const alertContainer = document.getElementById("alertContainer")!;

  alertContainer.innerHTML = `
    <div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
      ${mensaje}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>
  `;

  // ⏳ Eliminar automáticamente después de unos segundos
  setTimeout(() => {
    const alerta = alertContainer.querySelector(".alert");
    if (alerta) {
      const bsAlert = bootstrap.Alert.getOrCreateInstance(alerta);
      bsAlert.close();
    }
  }, tiempo);
}