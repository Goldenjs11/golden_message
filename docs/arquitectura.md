# Arquitectura

Golden Message es un monolito Node.js: un único proceso Express sirve la API JSON, las páginas HTML del frontend y los archivos subidos. La persistencia es PostgreSQL y el correo sale por Resend.

```
 Navegador ──HTTP──▶ Express (backend/src/server.ts)
                      ├── /api/*            → routes/message.routes.ts → controllers → PostgreSQL
                      ├── /health           → SELECT 1 contra PostgreSQL
                      ├── /, /login, /admin → frontend/pages/*.html
                      ├── /js, /styles, ... → frontend/ (estáticos)
                      └── /uploads          → UPLOAD_ROOT (estáticos)
                                     │
                                     └── utils/mail.service.ts → Resend
```

## Capas del backend

| Carpeta | Responsabilidad |
| --- | --- |
| `server.ts` | Crea la app (`export const app`), registra CORS, estáticos, `/health`, `/api`, las rutas de páginas y los manejadores de error. Solo llama a `listen` si se ejecuta como módulo principal, para que los tests puedan importar `app`. |
| `config/db.ts` | Carga `backend/.env` con dotenv, valida `DATABASE_URL` y crea el `Pool` de `pg` con el modo TLS de `DB_SSL`. Hace una conexión de prueba al arrancar y termina el proceso si falla. |
| `config/cors.ts` | Calcula los orígenes permitidos a partir de `CORS_ORIGIN`, `RENDER_EXTERNAL_URL`, `APP_URL` y, fuera de producción, `http://localhost:PORT`. Un origen desconocido no lanza error: simplemente no recibe cabeceras CORS. |
| `config/uploads.ts` | Carpeta física (`UPLOAD_ROOT`) y ruta pública (`PUBLIC_UPLOAD_BASE`) de los archivos subidos. |
| `config/frontendScripts.ts` | Sirve `/js/*.js` a partir de `frontend/ts/*.ts`, quitando los tipos con amaro y cacheando el resultado en memoria. |
| `config/jwt.ts` | Devuelve el secreto de los JWT (`JWT_SECRET`) como `string`. |
| `routes/` | `message.routes.ts` contiene todas las rutas `/api`. `friends.routes.ts` existe pero **no está montado** en `server.ts`. |
| `controllers/` | Lógica de cada endpoint: autenticación, mensajes y reacciones, usuarios, amigos. |
| `middlewares/authorization.ts` | Lectura de la cookie JWT y control de acceso (ver más abajo). |
| `middlewares/errorHandler.ts` | 404 y errores no controlados en JSON `{ status: "Error", message }`. En los `5xx` el mensaje es genérico. |
| `middlewares/security.ts` | Cabeceras de seguridad (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, HSTS en producción…) y un limitador de peticiones en memoria por IP para login, registro, contraseña de mensajes y reacciones. |
| `services/messageService.ts` | Crea un mensaje, genera su enlace público y su QR. |
| `validators/validators.ts` | Validación de payloads (registro, login, mensaje, reacción, perfil, filtros). |
| `utils/` | Logger `pino`, envío de correos con plantillas HTML, serializadores que quitan campos sensibles (`password`, `password_hash`, tokens) antes de responder. |

## Frontend

Páginas HTML estáticas en `frontend/pages`, con sus scripts en TypeScript en `frontend/ts` (el servidor los sirve sin tipos como `/js/*.js`, ver `config/frontendScripts.ts`) y estilos en `frontend/styles` (tokens y componentes comunes en `styles/core`). El JS llama a la API con `fetch` y la cookie de sesión viaja sola (`credentials`).

| Página | Ruta | Acceso |
| --- | --- | --- |
| `about.html` | `/` | Pública |
| `login.html` | `/login` | Pública |
| `register.html` | `/register` | Pública |
| `views_mensajes.html` | `/views_message?id_messagge=…` | Pública (la abre quien escanea el QR) |
| `admin/menu.html` | `/admin` | Sesión de cuenta verificada |
| `admin/gestion mensajes.html` | `/admin/gestionmensajes` | Sesión + permiso «Gestión de Mensajes» |
| `admin/creacion mensajes.html` | `/admin/creacionmensajes` | Sesión + permiso «Crear Mensaje» |
| `admin/gestion de perfil.html` | `/admin/perfil` | Sesión + permiso «Gestión de Perfil» |
| `admin/detalle mensajes.html` | `/admin/detallemensajes` | Sesión de cuenta verificada |

## Ciclo de vida de un mensaje

1. **Creación** (`POST /api/message`). Se guarda la fila en `messages`. Si trae contraseña se guarda su hash bcrypt; si no, `NULL`.
2. **Enlace y QR.** Se calcula `hash_link_id = bcrypt(id)`, se construye `APP_URL/views_message?id_messagge=<hash>` y se genera el QR en base64. Las tres cosas se guardan en la misma fila. El id numérico nunca se expone en el enlace público.
3. **Contenido** (`POST /api/details`). El mensaje se compone de «detalles»: bloques de texto con orden (`priority`), duración (`display_time`), tipografía, colores y animación de entrada (`animation`). El mensaje tiene además un tema visual (`theme`) que cambia los colores de la página pública y añade partículas de ambiente. El catálogo de animaciones y temas está en `frontend/ts/core/apariencia.ts` (con sus estilos en `frontend/styles/core/apariencia.css`) y los valores que acepta el backend en `backend/src/types/db.ts`; `tests/apariencia.test.ts` comprueba que coinciden.
4. **Visualización** (`GET /api/message/:hash` al abrir la página y `POST /api/message/:hash/abrir` al abrir el mensaje). El servidor comprueba, en este orden:
   - que el mensaje exista (404),
   - que esté activo (`estado`),
   - que ya haya llegado `start_date` (hora de `America/Bogota`),
   - que no haya caducado (`expires_at`),
   - que no se haya superado `max_views` (`NULL` = sin límite: nunca se agota).

   Si caducó o se agotaron las vistas pero tiene contraseña, se puede seguir viendo con `POST /api/message/:hash` enviando `password`. Abrir la página no cuenta como vista: solo devuelve la portada. La vista se cuenta al pulsar «Abrir mensaje» (`/abrir`), que suma `views_count` (sin pasarse del máximo), registra la visita en `message_views`, avisa al creador por correo y entrega las partes. Si se entra con contraseña se registra la visita sin sumar.
5. **Reacciones.** Cualquiera con el enlace puede dejar una reacción (`like`, `love`, `smile`, `clap`, `star`) con nombre y comentario opcionales. Se identifica al visitante con `sha256(ip|user-agent)`, así que cada visitante tiene una sola reacción por mensaje y la puede cambiar o borrar.

## Autenticación y permisos

- **Registro.** Se valida el payload, se hashea la contraseña con bcrypt, se genera un token JWT de verificación y se envía por correo. El usuario se crea con `id_role = 2` y `verificado = false`. Si el correo no se puede enviar, el registro falla y no se crea el usuario.
- **Verificación.** `GET /verificar/:token` marca la cuenta como verificada y redirige a `/login?verified=1`.
- **Login.** Solo cuentas verificadas. Se firma un JWT `{ id, username }` y se guarda en la cookie `jwt` (`httpOnly`, `sameSite=lax`, `secure` en producción). Cada login queda registrado en `registros_de_sesion` con IP y navegador.
- **Lectura de sesión.** `revisarCookie` verifica el JWT y vuelve a leer el usuario de la base de datos en cada petición.

Middlewares disponibles:

| Middleware | Uso | Si falla |
| --- | --- | --- |
| `soloSesion` | Páginas `/admin/*` | Redirige a `/` si no hay sesión o la cuenta no está verificada |
| `verificarPermiso(nombre)` | Páginas de cada módulo del panel | Redirige a `/login` sin sesión; 403/404 JSON si no hay permiso o no existe el módulo |
| `requireAuth` | Rutas `/api` privadas | 401 JSON |
| `verificarPropietario(fn)` | El id de usuario del recurso debe ser el del usuario logueado | 403 JSON (los administradores pasan siempre) |
| `verificarPropietarioMensaje(fn)` | El mensaje debe pertenecer al usuario logueado | 403 JSON (los administradores pasan siempre) |
| `soloAdmin`, `soloPublico` | Definidos pero sin uso actual en rutas | — |

**Roles.** `id_role = 1` es administrador (configurable con `ADMIN_ROLE_ID`) y `id_role = 2` es usuario normal. Todo usuario verificado tiene su propio panel; lo que ve en él depende de `permisos_asignados`, que puede asignarse por rol o por usuario (la asignación por usuario tiene prioridad).

## Registro (logs)

`utils/logger.ts` usa `pino` con salida JSON y marca de tiempo ISO; el nivel se controla con `LOG_LEVEL`. Parte del código antiguo todavía usa `console.log` / `console.error`.

## Notas y deuda técnica conocida

El estado de seguridad (hallazgos corregidos y pendientes) está en [seguridad.md](seguridad.md).

- `friends.routes.ts` y las funciones `shareMessageWithFriends` y `getMessagesSharedWithMe` existen pero no están expuestas en ninguna ruta.
- Las fechas de disponibilidad se evalúan en la zona horaria `America/Bogota`, fija en el código.
- Los QR de ejemplo en `backend/uploads/qr/` están versionados; los QR actuales se guardan en base64 en la base de datos.
