const mensajeError = document.querySelector<HTMLElement>(".error")!;

/** Respuesta de POST /api/register. */
interface RespuestaRegistro {
    status: "ok" | "Error";
    message?: string;
    redirect?: string;
}

const valorCampo = (id: string): string => (document.getElementById(id) as HTMLInputElement).value;



document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("registerForm");

    if (form) {
        form.addEventListener("submit", async function(event: SubmitEvent) {
            event.preventDefault(); // Evitamos que el formulario recargue la página
            
            const name = valorCampo("name");
            const lastname = valorCampo("lastname");
            const email = valorCampo("email");
            const user = valorCampo("user");
            const telefono = valorCampo("telefono");
            const password = valorCampo("password");
            const confirmPassword = valorCampo("confirmPassword");

            if (password !== confirmPassword) {
                mensajeError.textContent = "Las contraseñas no coinciden";
                mensajeError.classList.remove("d-none");
                return;
            }

  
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
                    const successModal = new bootstrap.Modal(document.getElementById("successModal")!);
                    successModal.show();

                    const redirectBtn = document.getElementById("redirectBtn")!;
                    redirectBtn.addEventListener("click", () => {
                        window.location.href = result.redirect ?? "/";
                    });
                } else {
                    mensajeError.textContent = result.message || "No se pudo completar el registro";
                    mensajeError.classList.remove("d-none");
                }
            } catch (error) {
                console.error("Error en el registro:", error);
                mensajeError.textContent = "Hubo un problema al registrar el usuario.";
                mensajeError.classList.remove("d-none");
            }
        });
    }
});
