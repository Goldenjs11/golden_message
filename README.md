# Golden Message

Golden Message es una aplicación web para crear **mensajes animados que se comparten con un enlace o un código QR**. Quien crea el mensaje decide cuántas veces se puede ver, cuándo empieza a estar disponible, cuándo caduca y si se puede seguir viendo con contraseña una vez agotado. Quien lo recibe lo abre sin registrarse y puede dejar una reacción y un comentario.

- **Backend:** Node.js 26 + Express 5 (ES Modules)
- **Base de datos:** PostgreSQL (esquema `goldenmessages`)
- **Frontend:** HTML, CSS y JavaScript sin framework, servido por el propio Express
- **Correo:** [Resend](https://resend.com) (verificación de cuenta y avisos de visualización)

## Índice de la documentación

| Documento | Contenido |
| --- | --- |
| [docs/arquitectura.md](docs/arquitectura.md) | Estructura del repositorio, capas, flujo de un mensaje, autenticación y permisos |
| [docs/api.md](docs/api.md) | Referencia de todas las rutas HTTP (API y páginas) |
| [docs/variables-de-entorno.md](docs/variables-de-entorno.md) | Todas las variables de entorno, con valores por defecto |
| [docs/base-de-datos.md](docs/base-de-datos.md) | Tablas, relaciones, scripts SQL y cómo crear una base local |
| [docs/despliegue.md](docs/despliegue.md) | Docker, CI con GitHub Actions y despliegue |
| [docs/seguridad.md](docs/seguridad.md) | Informe de la auditoría de seguridad y medidas aplicadas |
| [docs/plan-mejora-30-dias.md](docs/plan-mejora-30-dias.md) | Plan de mejora por días (histórico) |

## Requisitos

- Node.js 26 o superior (`engineStrict` está activado)
- [pnpm](https://pnpm.io) 12 (`npm install -g pnpm@12.30.1`; Node 26 ya no trae corepack)
- PostgreSQL 14 o superior. Por defecto la conexión usa TLS (`DB_SSL=no-verify`); con un Postgres local sin SSL pon `DB_SSL=disable`
- Una API key de Resend si quieres que funcione el registro (sin ella el registro devuelve error al enviar el correo)
- Dependencias de sistema de [`canvas`](https://github.com/Automattic/node-canvas) si tu plataforma no tiene binarios precompilados (Cairo, Pango, libjpeg, giflib, librsvg)

## Puesta en marcha en local

```bash
# 1. Dependencias
npm install -g pnpm@12.30.1
pnpm install

# 2. Variables de entorno
cp backend/.env.example backend/.env
#    ...y rellena DATABASE_URL, JWT_SECRET y RESEND_API_KEY

# 3. Base de datos (en este orden)
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/message_reactions.sql
psql "$DATABASE_URL" -f database/message_reactions_add_comment_fields.sql

# 4. Arrancar
pnpm start        # o `pnpm dev` para recargar con nodemon
```

La app queda en <http://localhost:4000>. Comprueba el estado con `curl http://localhost:4000/health`.

> El archivo `.env` se lee desde **`backend/.env`**. Si falta `DATABASE_URL`, o la base de datos no responde al arrancar, el proceso termina con un error.

Más detalle sobre la base de datos en [docs/base-de-datos.md](docs/base-de-datos.md).

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm start` | Arranca el servidor (`node backend/src/server.js`) |
| `pnpm dev` | Arranca con `nodemon` y recarga al guardar |
| `pnpm test` | Ejecuta los tests con el runner nativo de Node (`node --test`) |
| `pnpm lint` | Pasa ESLint sobre `backend/src` y `tests` |
| `pnpm docker:up` | `docker compose up --build -d` |
| `pnpm docker:down` | `docker compose down` |

## Tests

Los tests están en `tests/` y usan `node:test` + `supertest` contra la app de Express importada directamente (sin levantar puerto).

- `tests/validation.test.js`: validadores puros, no necesitan base de datos.
- `tests/api.test.js`: rutas HTTP, CORS, serializadores y utilidades. Necesitan que `DATABASE_URL` esté definido porque importar la app abre el pool de PostgreSQL. El test de `/health` acepta `200` o `503`, así que funcionan aunque la base no esté disponible del todo.

Los tests esperan que `ADMIN_ROLE_ID` **no** esté definido (usan el valor por defecto `1`).

## Estructura

```
backend/
  src/
    server.js          # app Express, rutas de páginas y arranque
    config/            # db (pool pg), cors, uploads
    routes/            # rutas /api
    controllers/       # lógica de cada endpoint
    middlewares/       # autenticación, permisos, errores
    services/          # creación de mensajes (link + QR)
    validators/        # validación de payloads
    utils/             # logger, correo, serializadores
  .env.example
database/              # scripts SQL
frontend/
  pages/               # HTML (públicas y /admin)
  js/  styles/  assets/
tests/
docs/
```

La explicación completa está en [docs/arquitectura.md](docs/arquitectura.md).

## Docker y CI

Para levantar la app y PostgreSQL sin instalar nada más que Docker:

```bash
cp .env.docker.example .env   # rellena POSTGRES_PASSWORD, JWT_SECRET y RESEND_API_KEY
pnpm docker:up                # o: docker compose up --build -d
```

Cada push a `main` y cada PR pasan por GitHub Actions: lint, tests contra PostgreSQL, build de la imagen con prueba de humo y auditoría de dependencias. Dependabot propone actualizaciones semanales.

Detalles en [docs/despliegue.md](docs/despliegue.md).

## Licencia

[MIT](LICENSE)
