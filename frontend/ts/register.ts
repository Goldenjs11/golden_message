const mensajeError = document.querySelector<HTMLElement>(".error")!;

/** Respuesta de POST /api/register. */
interface RespuestaRegistro {
    status: "ok" | "Error";
    message?: string;
    redirect?: string;
}

const valorCampo = (id: string): string => (document.getElementById(id) as HTMLInputElement).value;
const textoCampo = (id: string): string => valorCampo(id).trim();



document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("registerForm");

    if (form) {
        form.addEventListener("submit", async function(event: SubmitEvent) {
            event.preventDefault(); // Evitamos que el formulario recargue la página
            mensajeError.classList.add("d-none");

            const name = textoCampo("name");
            const lastname = textoCampo("lastname");
            const email = textoCampo("email");
            const user = textoCampo("user");
            const telefono = textoCampo("telefono");
            const password = valorCampo("password");
            const confirmPassword = valorCampo("confirmPassword");

            if (password !== confirmPassword) {
                mensajeError.textContent = "Las contraseñas no coinciden";
                mensajeError.classList.remove("d-none");
                return;
            }

            const boton = form.querySelector<HTMLButtonElement>("button[type='submit']")!;
            if (boton.disabled) return; // un doble toque enviaría dos registros
            boton.disabled = true;

            try {
                // Enviamos la petición al backend
                const response = await fetch("/api/register", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ name, lastname, email, user, telefono, password })
                });

                const result: RespuestaRegistro = await response.json();

                if (result.status === "ok") {
                    bootstrap.Modal.getOrCreateInstance(document.getElementById("successModal")!).show();
                    document.getElementById("redirectBtn")!.onclick = () => {
                        window.location.href = result.redirect ?? "/";
                    };
                } else {
                    mensajeError.textContent = result.message || "No se pudo completar el registro";
                    mensajeError.classList.remove("d-none");
                }
            } catch (error) {
                console.error("Error en el registro:", error);
                mensajeError.textContent = "No se pudo conectar con el servidor. Inténtalo de nuevo.";
                mensajeError.classList.remove("d-none");
            } finally {
                boton.disabled = false;
            }
        });
    }
});
