# Referencia de la API

Todas las rutas JSON cuelgan de `/api`. El cuerpo de las peticiones es JSON (`Content-Type: application/json`); también se acepta `application/x-www-form-urlencoded`.

**Autenticación.** La sesión es la cookie `jwt` (httpOnly) que fija `POST /api/login`. No hay cabecera `Authorization`: desde el navegador basta con `fetch(url, { credentials: 'include' })`.

**Leyenda de acceso**

- **Pública**: sin sesión.
- **Sesión**: `requireAuth`, responde `401` sin cookie válida.
- **Dueño**: además de sesión, el recurso tiene que ser del usuario (`403` si no). Los administradores pasan siempre.

**Errores.** Los formatos varían según el controlador: `{ status: "Error", message }`, `{ success: false, error }` o `{ error }`. Las rutas que no existen devuelven `404` con `{ status: "Error", message: "Ruta no encontrada: …" }`. Los errores `5xx` no controlados responden siempre `Error interno del servidor`, sin detalles internos.

**Límites de peticiones.** Algunas rutas públicas limitan las peticiones por IP y responden `429` con cabecera `Retry-After` al superarlo. Todas las respuestas llevan `RateLimit-Limit` y `RateLimit-Remaining`.

| Ruta | Límite |
| --- | --- |
| `POST /api/login` | 10 cada 15 minutos |
| `POST /api/register` | 5 por hora |
| `POST /api/message/:id` y `POST /api/message/:id/abrir` con contraseña | 20 cada 15 minutos (compartido) |
| `POST /api/message/:id/abrir` sin contraseña | 120 cada 15 minutos |
| `POST` y `DELETE /api/message/:id/reactions` | 30 por minuto |

Los límites se guardan en memoria por instancia.

**Tamaño del cuerpo.** Máximo 100 KB por petición.

## Salud

### `GET /health` · Pública

```json
{ "status": "ok", "service": "golden-message", "database": "ok", "uptime": 12.3, "timestamp": "2026-12-19T03:00:00.000Z" }
```

Devuelve `503` con `status: "degraded"` y `database: "down"` si PostgreSQL no responde (el motivo va al log, no a la respuesta). Útil como healthcheck de Docker o del balanceador.

## Autenticación

### `POST /api/register` · Pública

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `email` | string | Obligatorio, debe contener `@` |
| `user` | string | Obligatorio, mínimo 3 caracteres (será el `username`) |
| `password` | string | Obligatorio, mínimo 6 caracteres |
| `name`, `lastname`, `telefono` | string | Opcionales |

- `200` `{ status: "ok", message, redirect: "/" }`: se envía el correo de verificación.
- `400` validación · `409` correo o usuario ya registrados · `500` error enviando el correo.

El correo se guarda en minúsculas y no se distinguen mayúsculas al comprobar si ya existen. Si el correo tiene un registro sin confirmar, se puede repetir para recibir un enlace nuevo: con la misma contraseña mientras el enlace anterior siga vigente, o con cualquier dato cuando ya venció.

### `POST /api/login` · Pública

Body: `{ "username": "...", "password": "..." }`. `username` no distingue mayúsculas.

- `200` fija la cookie `jwt` y responde `{ status: "ok", redirect: "/admin", usuario: { id, name, last_name, email, username, id_role, id_sesion, … } }` (sin hash ni tokens).
- `400` validación · `401` credenciales incorrectas · `403` cuenta sin verificar.

### `POST /api/logout` · Pública

Borra la cookie y responde `{ status: "ok", redirect: "/login" }`. También existe `GET /logout`, que redirige a `/login`.

### `GET /api/permisos` · Sesión de cuenta verificada

Usuario de la sesión y módulos del panel que tiene asignados, uno por módulo. El permiso propio manda sobre el de su rol y los denegados no se envían.

```json
{ "status": "ok", "usuario": { "id": 7, "username": "ana", "email": "ana@ejemplo.com", "telefono": null }, "permisos": [{ "id": 1, "nombre": "Crear Mensaje", "ruta": "/admin/creacionmensajes", "boton": "Crear Mensaje", "icono": null, "color": null, "contenido": null, "estado": true }] }
```

Sin sesión redirige a `/`.

## Mensajes (gestión)

### `POST /api/message` · Dueño (`user_id` del body)

Crea un mensaje y genera su enlace público y su QR.

| Campo | Tipo | Notas |
| --- | --- | --- |
| `user_id` | number | Obligatorio; tiene que ser el usuario logueado |
| `title` | string | Obligatorio, mínimo 2 caracteres |
| `viewsLimit` | number | Opcional. Máximo de vistas (`max_views`), entero mayor que 0. Vacío o sin valor: sin límite (`NULL`), se puede ver las veces que se quiera. Otro valor da `400` |
| `expiresAt` | fecha | Opcional. Caducidad |
| `startDate` | fecha | Opcional. A partir de cuándo se puede ver (hora de Bogotá) |
| `status` | boolean | Activo o no |
| `password` | string | Opcional. Permite verlo una vez caducado o agotado |
| `link_song` | string | Opcional. Enlace de música |
| `nameQr` | string | Opcional al crear. Texto del centro del QR, con el mismo máximo de 10 unidades UTF-16 que el formulario. |
| `compartido` | boolean | Si es visible para otros usuarios en sus listados |
| `theme` | string | Opcional. Tema visual: uno de `MESSAGE_THEMES` en `backend/src/types/db.ts` (por ejemplo `classic`, `romantic`, `christmas`, `vaporwave`). Sin valor se muestra como `classic`; cualquier otro valor da `400` |

`200` `{ message, messages: "Mensaje creado correctamente", link, qrUrl }`, donde `qrUrl` es un data URL PNG en base64.

### `POST /api/messages` · Dueño (`idUsuario` del body)

Lista los mensajes propios más los de otros usuarios marcados como `compartido` y activos.

| Campo | Notas |
| --- | --- |
| `idUsuario` | Obligatorio |
| `messageCompleto` | Si es `true`, cada mensaje incluye `details` ordenados por `priority` y orden de creación |
| `estado` | Opcional: `activo`, `inactivo`, `privado` o `compartido` |
| `startDate`, `endDate` | Opcional, formato `YYYY-MM-DD` |

`200` `{ success: true, messages: [{ id, title, estado, compartido, created_at, link_song, theme, propio, autor, link, qr_code, details? }] }`: todos los propios y los que otros usuarios comparten, estos solo mientras se podrían abrir por su enlace (activos, ya disponibles, sin vencer y con vistas). `autor` es el nombre público de quien lo comparte, si lo hizo visible; `link` y `qr_code` solo vienen en los propios y con `messageCompleto`.

### `POST /api/messagesone/:id` · Dueño del mensaje

Devuelve el mensaje por su id numérico.

### `GET /api/messagesone/:id/reactions` · Dueño del mensaje

Reacciones y comentarios que ha recibido el mensaje `:id` (id numérico), para el panel del creador. Se muestran en la pantalla de edición del mensaje.

`200` `{ success: true, total, totalComments, counts: { like, love, smile, clap, star }, reactions: [{ id, reactionType, viewerName, comment, createdAt, updatedAt }] }`, de la más reciente a la más antigua. Nunca incluye la IP, el navegador ni el hash del visitante. `401` sin sesión · `403` el mensaje es de otra persona.

### `PUT /api/messagesupdate/:id` · Dueño del mensaje

Body: `title`, `expiresAt`, `status` (obligatorios) y `viewsLimit` (omitido conserva el límite actual, vacío o `null` lo elimina), `password`, `link_song`, `startDate`, `compartido`, `theme`. Lo que no llega se conserva; `startDate` y `link_song` vacíos se borran y `password` vacío mantiene la contraseña actual. `expiresAt` debe ser posterior a `startDate`.

`200` con el mensaje actualizado · `400` faltan campos o `theme` no es válido · `404` no existe.

### `POST /api/details` · Dueño del mensaje (`message_id` del body)

Añade los bloques de contenido de un mensaje.

```json
{
  "message_id": 12,
  "details": [
    {
      "detail": "Feliz cumpleaños",
      "position": 1,
      "priority": 1,
      "display_time": 5,
      "font_size": "48px",
      "font_family": "Story Script",
      "background_color": "#000000",
      "background_color2": "#333333",
      "text_color": "#ffffff",
      "text_color2": "#ffd700",
      "animation": "glow"
    }
  ]
}
```

`animation` es opcional: `typewriter`, `fade`, `slide`, `words`, `bounce` o `glow`. Sin valor se muestra como `typewriter` (máquina de escribir).

Las tarjetas con la misma `position` salen en la misma pantalla. Se guardan todas o ninguna.

`201` `{ success: true, … }` · `400` si falta `message_id`, `details` no es un array con elementos, `position` o `display_time` no son enteros mayores que 0, `priority` no es 1, 2 o 3, o alguna `animation` no es válida. El `message` dice qué tarjeta corregir.

### `POST /api/detailsone/:id` · Dueño del mensaje

Detalles del mensaje `:id`. Si no tiene, responde `200` con `{ message: null }`.

### `PUT /api/updatedetails/:messageId` · Dueño del mensaje

Body `{ details: [...] }` con la lista completa: los elementos con `id` se actualizan, los que no lo tienen se insertan y los detalles existentes que no aparecen en la lista se borran. Valida igual que `POST /api/details` y también se guarda todo o nada.

## Mensajes (vista pública)

`:id` es el `hash_link_id` del mensaje (el valor del parámetro `id_messagge` del enlace), codificado con `encodeURIComponent`.

### `GET /api/message/:id` · Pública

Lo pide la página al cargarse. Comprueba si el mensaje se puede ver y devuelve su portada **sin sumar vista** y sin las partes.

- `200` `{ success: true, content: { message, banerUser, reactions }, vistasRestantes, redirect }`. `vistasRestantes` es `null` si el mensaje no tiene límite. `banerUser` solo viene si el creador activó `username_public_share`.
- `403` desactivado (`disponible: false`), todavía no disponible (`disponible_en`, `disponible_en_local`), caducado o sin vistas. Incluye `portada: { theme, banerUser }` para mostrar la página con su apariencia y quién lo envía, sin título ni contenido.
- `404` no existe.

### `POST /api/message/:id` · Pública

Igual que el `GET`. Se usa para enviar `{ "password": "..." }` cuando el mensaje caducó o agotó sus vistas y tiene contraseña.

### `POST /api/message/:id/abrir` · Pública

Lo llama el botón «Abrir mensaje». Vuelve a comprobar el acceso, **suma una vista** (salvo si se entra con contraseña) y devuelve las partes. Body `{ "password": "..." }` solo si el mensaje caducó o agotó sus vistas.

- `200` `{ success: true, messagedetails, vistasRestantes }` (`vistasRestantes` `null` si no tiene límite).
- `403` / `401` / `404` con las mismas reglas que el `GET`; `requierePassword: true` si se agotó y hace falta la contraseña.

## Reacciones · Públicas

El visitante se identifica con `sha256(ip|user-agent)`: una reacción por visitante y mensaje.

### `GET /api/message/:id/reactions`

`200` `{ success: true, reactions }` con el resumen por tipo y la reacción del visitante actual.

### `POST /api/message/:id/reactions`

| Campo | Reglas |
| --- | --- |
| `reactionType` | Obligatorio: `like`, `love`, `smile`, `clap` o `star` |
| `viewerName` | Opcional, se recorta a 120 caracteres |
| `comment` | Opcional, máximo 1000 caracteres |

Crea o sustituye la reacción del visitante. `201` `{ success: true, message, reactions }`.

### `DELETE /api/message/:id/reactions`

Borra la reacción del visitante actual.

## Contenedores

Un contenedor agrupa varios mensajes propios bajo un solo enlace y QR. El dueño se toma de la sesión.

### `GET /api/containers` · Sesión

`200` `{ success, containers: [ { id, user_id, title, description, estado, theme, hash_link_id, link, qr_code, created_at, updated_at, message_ids: [..] } ], messages: [ { id, title, estado, theme, created_at } ] }`. `messages` son los mensajes propios que se pueden meter en un contenedor.

### `POST /api/containers` · Sesión

Body: `{ title, description?, estado?, theme?, message_ids: [id, ...] }`. `title` de 2 a 150 caracteres, `description` hasta 500, `estado` booleano (por defecto `true`), `message_ids` de 1 a 50 ids sin repetir, en el orden en que se mostrarán. Todos los mensajes deben ser del usuario. `theme` es uno de los temas de los mensajes; vacío o ausente equivale a `classic`.

`201` `{ success, message, container }` · `400` `{ success: false, error }`.

### `PUT /api/containers/:id` · Dueño del contenedor (o administrador)

Mismo body que al crear; reemplaza título, descripción, estado y la lista de mensajes. Si no se envía `theme`, se conserva el que tenía. El enlace y el QR no cambian. `200` `{ success, message, container }` · `403` · `404`.

### `DELETE /api/containers/:id` · Dueño del contenedor (o administrador)

Borra el contenedor (no sus mensajes). `200` `{ success, message }` · `403` · `404`.

### `GET /api/container/:hash` · Pública

No consume vistas de ningún mensaje. `200` `{ success, content: { title, description, theme, banerUser, messages: [ { title, theme, hash_link_id } ] } }` con solo los mensajes activos, en orden · `403` `{ success: false, error, disponible: false }` si el contenedor está desactivado · `404`. Límite: 60 peticiones por minuto e IP.

## Perfil de usuario

### `GET /api/user/:id` · Dueño

`200` `{ user: [ { id, name, last_name, email, username, username_public, telefono, facebook_link, instagram_link, username_public_share, banner_bg1, banner_bg2, banner_text1, banner_text2 } ] }` (sí, es un array) o `{ user: null }`.

### `PUT /api/user/:id` · Dueño

Envía solo los campos que cambian. Campos editables: `username_public` (obligatorio en cada petición), `name`, `last_name`, `telefono`, `facebook_link`, `instagram_link`, `username_public_share`, `banner_bg1`, `banner_bg2`, `banner_text1`, `banner_text2`. Cualquier otro campo (por ejemplo `email`, `id_role` o `password_hash`) se ignora.

`200` `{ message, user }` · `400` `{ error, errors: [...] }` si la validación falla.

## Archivos

### `GET /uploads/*`

Sirve los archivos guardados en `UPLOAD_ROOT`.

## Rutas de páginas

Devuelven HTML, no JSON.

| Ruta | Acceso |
| --- | --- |
| `GET /` | Pública (presentación) |
| `GET /login`, `GET /register` | Pública |
| `GET /verificar/:token` | Pública. Verifica la cuenta y redirige a `/login?verified=1` o `?verified=0` |
| `GET /views_message?id_messagge=<hash>` | Pública. Visor del mensaje (con `&contenedor=<hash>` muestra «Volver a los mensajes»). El HTML sale con el tema ya puesto en `<body>` |
| `GET /contenedor?id=<hash>` | Pública. Lista de mensajes de un contenedor. También sale con su tema puesto |
| `GET /admin` | Sesión de cuenta verificada |
| `GET /admin/gestionmensajes` | Sesión + permiso «Gestión de Mensajes» |
| `GET /admin/creacionmensajes` | Sesión + permiso «Crear Mensaje» |
| `GET /admin/perfil` | Sesión + permiso «Gestión de Perfil» |
| `GET /admin/contenedores` | Sesión + permiso «Contenedores» |
| `GET /admin/detallemensajes` | Sesión de cuenta verificada |

## Rutas no expuestas

`backend/src/routes/friends.routes.ts` define rutas de amistades (`/search`, `/request`, `/:userId`, `/pending/:userId`) que **no están montadas** en `server.ts`, igual que `shareMessageWithFriends` y `getMessagesSharedWithMe` en el controlador de mensajes.
