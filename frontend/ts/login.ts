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
        mensajeError.textContent = "No se pudo verificar tu cuenta. Solicita un nuevo enlace o revisa tu correo.";
        mensajeError.classList.remove("d-none");
    }

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            ocultarMensajes();
            const campos = loginForm.elements;
            const username = (campos.namedItem("username") as HTMLInputElement).value;
            const password = (campos.namedItem("password") as HTMLInputElement).value;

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
                        mensajeErrorPermiso.innerHTML = "No tienes permisos suficientes";
                        mensajeErrorPermiso.classList.remove("d-none");
                    }
                }

            } catch (error) {
                console.error("Error en el login:", error);
                mensajeError.textContent = "Error interno: " + (error as Error).message;
                mensajeError.classList.remove("d-none");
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
            mensajeErrorPermiso.innerHTML = data.message || "Error al obtener permisos";
            mensajeErrorPermiso.classList.remove("d-none");
            return [];
        }
    } catch (error) {
        console.error('Error al obtener permisos:', error);
        mensajeErrorPermiso.innerHTML = "Error interno: " + (error as Error).message;
        mensajeErrorPermiso.classList.remove("d-none");
        return [];
    }
}
