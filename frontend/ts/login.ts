// Elementos fijos de login.html.
const mensajeError = document.querySelector<HTMLElement>(".error")!;
const mensajeErrorPermiso = document.querySelector<HTMLElement>(".error-permiso")!;

/** Respuesta de POST /api/login. */
interface RespuestaLogin {
    status: "ok" | "Error";
    message?: string;
    redirect?: string;
    usuario?: InfoUsuario;
}

/** Respuesta de GET /api/permisos. */
interface RespuestaPermisos {
    status: "ok" | "Error";
    message?: string;
    permisos?: PermisoModulo[];
}

document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("login-form") as HTMLFormElement | null;
    const params = new URLSearchParams(window.location.search);
    const verified = params.get("verified");

    if (verified === "1") {
        mensajeError.textContent = "Cuenta verificada. Ya puedes iniciar sesión.";
        mensajeError.classList.add("is-success");
        mensajeError.classList.remove("d-none");
    }

    if (verified === "0") {
        mensajeError.textContent = "El enlace de verificación venció o ya se usó. Prueba a iniciar sesión; si tu cuenta sigue sin verificar, regístrate de nuevo con el mismo correo y te enviaremos otro enlace.";
        mensajeError.classList.remove("d-none");
    }

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            ocultarMensajes();
            const campos = loginForm.elements;
            const username = (campos.namedItem("username") as HTMLInputElement).value.trim();
            const password = (campos.namedItem("password") as HTMLInputElement).value;

            const boton = loginForm.querySelector<HTMLButtonElement>("button[type='submit']")!;
            if (boton.disabled) return;
            boton.disabled = true;

            try {
                const res = await fetch("/api/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username, password }),
                    credentials: "include"
                });

                if (!res.ok) {
                    const errorData: RespuestaLogin = await res.json();
                    mensajeError.textContent = errorData.message || "Error en la solicitud de login";
                    mensajeError.classList.remove("d-none");
                    return;
                }

                const resJson: RespuestaLogin = await res.json();

                if (resJson.status === "Error") {
                    mensajeError.textContent = resJson.message || "Error desconocido";
                    mensajeError.classList.remove("d-none");
                    return;
                }

                if (resJson.status === "ok" && resJson.redirect) {
                    sessionStorage.setItem('infoUsuario', JSON.stringify(resJson.usuario));

                    const permisos = await obtenerPermisos();
                    if (permisos.length > 0) {
                        window.location.href = resJson.redirect;
                    } else {
                        mensajeErrorPermiso.textContent = "No tienes permisos suficientes";
                        mensajeErrorPermiso.classList.remove("d-none");
                    }
                }

            } catch (error) {
                console.error("Error en el login:", error);
                mensajeError.textContent = "No se pudo conectar con el servidor. Inténtalo de nuevo.";
                mensajeError.classList.remove("d-none");
            } finally {
                boton.disabled = false;
            }
        });
    }
});

function ocultarMensajes(): void {
    mensajeError.classList.add("d-none");
    mensajeError.classList.remove("is-success");
    mensajeErrorPermiso.classList.add("d-none");
}

async function obtenerPermisos(): Promise<PermisoModulo[]> {
    try {
        const response = await fetch('/api/permisos', {
            method: 'GET',
            credentials: 'include'
        });
        const data: RespuestaPermisos = await response.json();
        if (data.status === "ok") {
            sessionStorage.setItem('permisos', JSON.stringify(data.permisos));
            return data.permisos ?? [];
        } else {
            mensajeErrorPermiso.textContent = data.message || "Error al obtener permisos";
            mensajeErrorPermiso.classList.remove("d-none");
            return [];
        }
    } catch (error) {
        console.error('Error al obtener permisos:', error);
        mensajeErrorPermiso.textContent = "No se pudieron cargar tus permisos. Inténtalo de nuevo.";
        mensajeErrorPermiso.classList.remove("d-none");
        return [];
    }
}
