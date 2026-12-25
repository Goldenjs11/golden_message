import { Resend } from "resend";
import type { CreateEmailResponse } from "resend";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "../../.env") });

let resendClient: Resend | undefined;

/** Lo que devuelve Resend ({ data, error }); con error propio si falta la API key o falla la red. */
export type MailResult = CreateEmailResponse | { data: null; error: { message: string } };

interface Correo {
    to: string;
    subject: string;
    html: string;
}

// Remitente por defecto: cuenta noreply del dominio goldenxfinance.com (debe estar verificado en Resend).
const REMITENTE = process.env.RESEND_FROM || "Golden Message <noreply@goldenxfinance.com>";
const APP_URL = (process.env.APP_URL || "https://golden-message.onrender.com").replace(/\/$/, "");

function getResendClient(): Resend | null {
    if (!process.env.RESEND_API_KEY) {
        return null;
    }

    if (!resendClient) {
        resendClient = new Resend(process.env.RESEND_API_KEY);
    }

    return resendClient;
}

async function enviarConResend({ to, subject, html }: Correo): Promise<MailResult> {
    const resend = getResendClient();

    if (!resend) {
        return {
            data: null,
            error: { message: "RESEND_API_KEY no está configurada" }
        };
    }

    try {
        return await resend.emails.send({
            from: REMITENTE,
            to,
            subject,
            html
        });
    } catch (error) {
        return {
            data: null,
            error: { message: (error instanceof Error && error.message) || "Error enviando correo con Resend" }
        };
    }
}

export async function enviarMailVerificacion(direccion: string, token: string): Promise<MailResult> {
    return await enviarConResend({
        to: direccion,
        subject: "Verificacion de la nueva cuenta registrada",
        html: crearMailVerificacion(token)
    });
}

function crearMailVerificacion(token: string): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Verificación de correo</title>
  <style>
    body {
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        background: linear-gradient(135deg, #6e8efb, #a777e3);
        color: #333333;
        margin: 0;
        padding: 0;
    }
    .container {
        max-width: 600px;
        margin: 40px auto;
        background-color: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
        padding: 40px;
    }
    h1 {
        color: #0a4d68; /* color principal de tu página */
        font-size: 24px;
        margin-bottom: 20px;
    }
    p {
        font-size: 16px;
        line-height: 1.5;
        margin-bottom: 20px;
    }
    a.button {
        display: inline-block;
        padding: 12px 24px;
        background-color: #0a4d68; /* color de botones de la web */
        color: #ffffff;
        text-decoration: none;
        border-radius: 6px;
        font-weight: bold;
    }
    a.button:hover {
        background-color: #0c5f7f;
    }
    .footer {
        font-size: 14px;
        color: #666666;
        margin-top: 30px;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Verificación de correo electrónico</h1>
    <p>Se ha creado una cuenta en <strong>Golden Message</strong> con este correo electrónico.</p>
    <p>Si esta cuenta no fue creada por usted, ignore este correo.</p>
    <p>Si usted creó la cuenta, verifíquela haciendo clic en el botón a continuación:</p>
    <p><a class="button" href="${APP_URL}/verificar/${token}" target="_blank" rel="noopener noreferrer">Verificar Cuenta</a></p>
    <div class="footer">
        <p><strong>Calo</strong> – CEO Golden</p>
    </div>
  </div>
</body>
</html>
    `;
}

function crearMailRestablecerContrasena(
    usuarioNombre: string,
    nombreUsuarioQueCambioContrasena: string,
    rolUsuarioQueCambioContrasena: string
): string {
    let cuerpo = `
      <!DOCTYPE html>
    <html lang="en">
    <style>
        html{
            background-color: white;
        }
        body{
            max-width: 600px;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: auto;
            background-color: rgb(229, 255, 246);
            padding: 40px;
            margin-top: 10px;
        }
    </style>
    <body>
        <h1>Notificación de restablecimiento de contraseña</h1>
    `;

    if (usuarioNombre === nombreUsuarioQueCambioContrasena) {
        cuerpo += `
        <p>Ha restablecido la contraseña de su cuenta en el Golden Contable.</p>
      `;
    } else {
        cuerpo += `
        <p>El administrador ${nombreUsuarioQueCambioContrasena} (${rolUsuarioQueCambioContrasena}) ha restablecido la contraseña de su cuenta en el Club Deportes Tolima.</p>
      `;
    }

    cuerpo += `
        <p>Si usted no solicitó este cambio, por favor contacte con nuestro equipo de soporte.</p>
        <p>Si usted restableció la contraseña, puede iniciar sesión con su nueva contraseña.</p>

        <p><strong>Calo</strong></p>
        <p>CEO GOLDEN</p>
    </body>
    </html>
    `;

    return cuerpo;
}

export async function enviarMailRestablecerContrasena(
    usuarioCorreo: string,
    usuarioNombre: string,
    nombreUsuarioQueCambioContrasena: string,
    rolUsuarioQueCambioContrasena: string
): Promise<MailResult> {
    return await enviarConResend({
        to: usuarioCorreo,
        subject: "Notificación de restablecimiento de contraseña",
        html: crearMailRestablecerContrasena(
            usuarioNombre,
            nombreUsuarioQueCambioContrasena,
            rolUsuarioQueCambioContrasena
        )
    });
}

function crearMailGenerico(asunto: string, mensaje: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <style>
          html{
              background-color: white;
          }
          body{
              max-width: 600px;
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              margin: auto;
              background-color: rgb(229, 255, 246);
              padding: 40px;
              margin-top: 10px;
          }
      </style>
      <body>
          <h1>${asunto}</h1>
          <p>${mensaje}</p>
          <p><strong>Calo</strong></p>
          <p>CEO GOLDEN</p>
      </body>
      </html>
      `;
}

export async function enviarMailGenerico(correo: string, asunto: string, mensaje: string): Promise<MailResult> {
    return await enviarConResend({
        to: correo,
        subject: asunto,
        html: crearMailGenerico(asunto, mensaje)
    });
}

// El título y el nombre los escribe el usuario: sin escapar, se podría meter HTML propio
// (enlaces incluidos) en un correo enviado desde nuestro dominio.
const escaparHtml = (texto: string): string => texto
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function crearMailNotificacionVisualizacionSimple(nombreCreador: string, tituloMensaje: string): string {
    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Notificación de visualización</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background: #f8f9fa;
          color: #333;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 600px;
          margin: 40px auto;
          background-color: #ffffff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
          padding: 40px;
          text-align: center;
        }
        h1 {
          color: #0a4d68;
          font-size: 22px;
          margin-bottom: 16px;
        }
        p {
          font-size: 15px;
          line-height: 1.6;
          margin-bottom: 18px;
        }
        .footer {
          font-size: 14px;
          color: #666;
          margin-top: 30px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>👀 Notificación de visualización</h1>
        <p>Hola <strong>${escaparHtml(nombreCreador)}</strong>,</p>
        <p>Te informamos que <strong>alguien está viendo tu mensaje</strong> titulado:</p>
        <p><em>"${escaparHtml(tituloMensaje)}"</em></p>
        <p>Si no esperabas visualizaciones, te recomendamos revisar tu configuración de seguridad.</p>
        <div class="footer">
          <p><strong>Calo</strong> – CEO Golden</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

export async function enviarMailNotificacionVisualizacionSimple(
    correoCreador: string,
    nombreCreador: string,
    tituloMensaje: string
): Promise<MailResult> {
    return await enviarConResend({
        to: correoCreador,
        subject: "Notificación: alguien está viendo tu mensaje",
        html: crearMailNotificacionVisualizacionSimple(nombreCreador, tituloMensaje)
    });
}
