# Variables de entorno

El backend carga las variables desde **`backend/.env`** (lo hace `backend/src/config/db.ts` con dotenv). Las variables definidas en el entorno del proceso tienen prioridad, así que en Docker o en un PaaS se pueden pasar directamente sin archivo.

Plantilla: [`backend/.env.example`](../backend/.env.example). Copia el archivo, no lo subas nunca a git (`.env` está en `.gitignore`).

## Servidor

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `PORT` | No | `4000` | Puerto HTTP. |
| `TRUST_PROXY` | No | `1` | Cuántos proxies hay delante de la app. De ello depende la IP que se atribuye a cada visitante (límites de peticiones y reacciones). Un número menor al real hace que todos parezcan la misma persona; uno mayor permite falsear la IP. |
| `NODE_ENV` | No | — | Con `production` la cookie de sesión es `secure` y `localhost` deja de ser un origen CORS permitido. |
| `APP_URL` | **Sí** | — | URL pública de la app. Se usa para el enlace y el QR de cada mensaje (sin ella falla la creación de mensajes) y para el enlace de verificación del correo (ahí, si falta, se usa `https://golden-message.onrender.com`). Si lleva una ruta, el último segmento se descarta al construir el enlace del mensaje. |
| `LOG_LEVEL` | No | `info` | Nivel de `pino` (`trace`, `debug`, `info`, `warn`, `error`, `fatal`). |

## CORS

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `CORS_ORIGIN` | No | — | Lista de orígenes separados por comas. `*` permite cualquiera. Se normalizan (sin ruta ni barra final). |
| `RENDER_EXTERNAL_URL` | No | — | La define Render automáticamente; se añade como origen permitido. |

Siempre se permiten también el origen de `APP_URL` y, si `NODE_ENV` no es `production`, `http://localhost:PORT`.

## Base de datos

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Sí** | — | Cadena de conexión de PostgreSQL, p. ej. `postgres://usuario:clave@host:5432/golden`. Sin ella el proceso termina al arrancar. |
| `DB_SSL` | No | `no-verify` | TLS hacia PostgreSQL: `verify` (TLS validando el certificado, recomendado en producción), `no-verify` (TLS sin validar el certificado) o `disable` (sin TLS, solo en redes privadas). |

## Autenticación

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `JWT_SECRET` | **Sí** | — | Secreto para firmar el JWT de sesión y el token de verificación de correo. Con `NODE_ENV=production` el servidor no arranca si tiene menos de 32 caracteres. Genera uno con `openssl rand -base64 48`. |
| `JWT_EXPIRATION` | **Sí** | — | Caducidad del JWT en formato de `jsonwebtoken` (`1d`, `12h`…). |
| `JWT_COOKIE_EXPIRES` | No | `60` | Minutos de vida de la cookie `jwt`. |
| `ADMIN_ROLE_ID` | No | `1` | `id_role` del administrador. Los tests esperan que no esté definida. |

## Correo (Resend)

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | **Sí** para registrarse | — | API key de Resend. Sin ella el registro falla al enviar el correo de verificación. |
| `RESEND_FROM` | No | `Golden Message <noreply@goldenxfinance.com>` | Remitente, p. ej. `Golden Message <noreply@goldenxfinance.com>`. El dominio tiene que estar verificado en Resend. |

## Archivos subidos

| Variable | Obligatoria | Por defecto | Descripción |
| --- | --- | --- | --- |
| `UPLOAD_ROOT` | No | `<raíz del repo>/uploads` | Carpeta física donde se guardan los archivos. En contenedores conviene montarla como volumen. |
| `PUBLIC_UPLOAD_BASE` | No | `/uploads` | Ruta pública desde la que se sirven. |

## Docker

`docker compose` usa un `.env` en la **raíz** (plantilla `.env.docker.example`) con las variables de arriba más `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` y `APP_PORT`. `DATABASE_URL` y `UPLOAD_ROOT` las fija el propio compose. Ver [despliegue.md](despliegue.md#docker).

## Ejemplo mínimo

```dotenv
PORT=4000
APP_URL=http://localhost:4000
DATABASE_URL=postgres://golden:golden@localhost:5432/golden
JWT_SECRET=un-secreto-largo-y-aleatorio
JWT_EXPIRATION=1d
RESEND_API_KEY=re_xxxxxxxx
RESEND_FROM=Golden Message <noreply@goldenxfinance.com>
```
