# Base de datos

PostgreSQL, con todas las tablas dentro del esquema **`goldenmessages`**. El backend se conecta con `DATABASE_URL`. Por defecto usa TLS sin validar el certificado (`DB_SSL=no-verify`); con un servidor sin SSL usa `DB_SSL=disable` y en producción `DB_SSL=verify`.

> `database/schema.sql` se reconstruyó a partir de las consultas del backend. Si la base de producción tiene columnas o restricciones adicionales, actualiza el script para que refleje la realidad.

## Scripts

Aplícalos en este orden:

| Orden | Script | Qué hace |
| --- | --- | --- |
| 1 | `database/schema.sql` | Crea el esquema, todas las tablas base y los módulos/permisos por defecto del panel |
| 2 | `database/message_reactions.sql` | Crea `message_reactions` con sus índices |
| 3 | `database/message_reactions_add_comment_fields.sql` | Migración: añade `viewer_name` y `comment` a `message_reactions` (no hace nada si ya existen) |
| 4 | `database/message_appearance.sql` | Migración: añade `messages.theme` y `message_details.animation` (no hace nada si ya existen) |
| 5 | `database/message_containers.sql` | Migración: crea `message_containers` y `message_container_items`, y el módulo «Contenedores» del panel con su permiso para los roles 1 y 2 |
| 6 | `database/panel_icons.sql` | Migración: pone íconos de Font Awesome (`fa-*`) a los módulos del panel que no los tienen |
| 7 | `database/container_appearance.sql` | Migración: añade `message_containers.theme` (no hace nada si ya existe) |

Todos son idempotentes (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`), se pueden volver a ejecutar.

```bash
for f in schema message_reactions message_reactions_add_comment_fields message_appearance message_containers panel_icons container_appearance; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "database/$f.sql"
done
```

## Diagrama

```mermaid
erDiagram
    users ||--o{ messages : crea
    users ||--o{ registros_de_sesion : inicia
    users ||--o{ contacts : "solicita / recibe"
    users ||--o{ message_recipients : recibe
    users ||--o{ permisos_asignados : "permiso por usuario"
    messages ||--o{ message_details : contiene
    messages ||--o{ message_views : registra
    messages ||--o{ message_reactions : recibe
    messages ||--o{ message_recipients : "se comparte con"
    permisos_modulos ||--o{ permisos_asignados : asigna
    users ||--o{ message_containers : crea
    message_containers ||--o{ message_container_items : contiene
    messages ||--o{ message_container_items : "está en"
```

## Tablas

### `users`

Cuentas. `password_hash` es bcrypt. `id_role`: `1` administrador, `2` usuario (valor por defecto). `verificado` y `token_verificacion` controlan la verificación por correo. Los campos `username_public`, `username_public_share`, `instagram_link`, `facebook_link` y `banner_*` forman el banner que se muestra en los mensajes públicos cuando `username_public_share = true`. `email` y `username` son únicos.

### `messages`

Un mensaje compartible.

| Columna | Descripción |
| --- | --- |
| `user_id` | Creador |
| `title` | Título |
| `max_views`, `views_count` | Límite y contador de vistas |
| `start_date`, `expires_at` | Ventana de disponibilidad |
| `estado` | Activo / desactivado |
| `password` | Hash bcrypt o `NULL` si no tiene contraseña |
| `link_song` | Enlace de música |
| `compartido` | Visible en los listados de otros usuarios |
| `link`, `qr_code`, `hash_link_id` | Enlace público, QR en base64 y el hash que identifica el mensaje en la URL pública (indexado) |
| `theme` | Tema visual: uno de `MESSAGE_THEMES` en `backend/src/types/db.ts` (39 temas: `classic`, `romantic`, `birthday`, `christmas`, `galaxy`, `brutalist`...). `NULL` se muestra como `classic` |

### `message_details`

Bloques de contenido de un mensaje: `detail` (texto), `position`, `priority` (orden), `display_time`, `font_size`, `font_family`, `background_color(2)`, `text_color(2)` y `animation` (efecto de entrada: `typewriter`, `fade`, `slide`, `words`, `bounce` o `glow`; `NULL` se muestra como `typewriter`).

### `message_views`

Una fila por visita: `ip_address`, `user_agent`, `viewed_at`.

### `message_reactions`

Una reacción por visitante y mensaje (`UNIQUE (message_id, viewer_hash)`). `reaction_type` ∈ `like`, `love`, `smile`, `clap`, `star`. `viewer_hash` es `sha256(ip|user-agent)`. Guarda también `viewer_name`, `comment`, IP y user agent.

### `registros_de_sesion`

Histórico de logins: usuario, fecha y hora de inicio (hora de Bogotá), IP, navegador y estado.

### `permisos_modulos` y `permisos_asignados`

Módulos del panel (`nombre` único, `ruta`, `boton`, `icono`, `color`, `contenido`) y su asignación. `icono` es una clase de Font Awesome sin el prefijo de estilo (por ejemplo `fa-user`): el menú lateral la pinta como `fa-solid <icono>`. Una asignación puede ser por rol (`id_role`, con `id_usuario` nulo) o por usuario (`id_usuario`); la de usuario tiene prioridad. `estado = false` deniega.

El script crea tres módulos y los asigna a los roles 1 y 2:

| Módulo | Ruta |
| --- | --- |
| Gestión de Mensajes | `/admin/gestionmensajes` |
| Crear Mensaje | `/admin/creacionmensajes` |
| Gestión de Perfil | `/admin/perfil` |
| Contenedores | `/admin/contenedores` (lo crea `message_containers.sql`) |

### `message_containers` y `message_container_items`

Un contenedor agrupa varios mensajes de su dueño bajo un único enlace (`<APP_URL>/contenedor?id=<hash_link_id>`) y código QR (`qr_code`, PNG en base64). `hash_link_id` es aleatorio (24 caracteres base64url) y único. `message_container_items` guarda qué mensajes contiene y en qué orden (`position`, desde 1); borrar un contenedor o un mensaje borra sus filas en cascada. `theme` es el tema visual de la página del contenedor, del mismo catálogo que `messages.theme` (`NULL` se muestra como `classic`); no cambia el tema de cada mensaje. El contenedor no cambia las reglas de cada mensaje: la vista pública solo lista los mensajes activos y cada uno se abre en su propio visor, que cuenta sus vistas y pide su contraseña como siempre.

### `contacts` y `message_recipients`

Amistades (`pending` / `accepted`) y destinatarios de mensajes compartidos. Las usan funciones que todavía no están expuestas en la API.

## Base de datos local rápida

Lo más sencillo es `docker compose up`, que crea la base y aplica los scripts solo (ver [despliegue.md](despliegue.md#docker)). Si solo quieres el PostgreSQL, con SSL autofirmado:

```bash
docker run -d --name golden-db -p 5432:5432 \
  -e POSTGRES_USER=golden -e POSTGRES_PASSWORD=golden -e POSTGRES_DB=golden \
  postgres:16 \
  -c ssl=on \
  -c ssl_cert_file=/etc/ssl/certs/ssl-cert-snakeoil.pem \
  -c ssl_key_file=/etc/ssl/private/ssl-cert-snakeoil.key
```

Y en `backend/.env`:

```dotenv
DATABASE_URL=postgres://golden:golden@localhost:5432/golden
```

Para crear un administrador, registra una cuenta normal, verifícala y cambia su rol:

```sql
UPDATE goldenmessages.users SET id_role = 1 WHERE username = 'tu_usuario';
```
