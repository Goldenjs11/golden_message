# Golden Message

Golden Message es una aplicación web para crear **mensajes animados que se comparten con un enlace o un código QR**. Quien crea el mensaje decide cuántas veces se puede ver, cuándo empieza a estar disponible, cuándo caduca y si se puede seguir viendo con contraseña una vez agotado. Quien lo recibe lo abre sin registrarse y puede dejar una reacción y un comentario. También se pueden agrupar varios mensajes en un **contenedor**, que tiene su propio enlace y QR.

- **Backend:** TypeScript sobre Node.js 26 + Express 5 (ES Modules). Node ejecuta los `.ts` directamente, sin paso de compilación
- **Base de datos:** PostgreSQL (esquema `goldenmessages`)
- **Frontend:** HTML, CSS y TypeScript sin framework, servido por el propio Express
- **Correo:** [Resend](https://resend.com) (verificación de cuenta y avisos de visualización)

## Índice de la documentación

| Documento | Contenido |
| --- | --- |
| [docs/arquitectura.md](docs/arquitectura.md) | Estructura del repositorio, capas, flujo de un mensaje, autenticación y permisos |
| [docs/api.md](docs/api.md) | Referencia de todas las rutas HTTP (API y páginas) |
| [docs/variables-de-entorno.md](docs/variables-de-entorno.md) | Todas las variables de entorno, con valores por defecto |
| [docs/base-de-datos.md](docs/base-de-datos.md) | Tablas, relaciones, scripts SQL y cómo crear una base local |
| [docs/despliegue.md](docs/despliegue.md) | Docker, CI con GitHub Actions y despliegue |
| [docs/identidad-de-marca.md](docs/identidad-de-marca.md) | Logotipo, colores, tipografía y archivos de marca |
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
psql "$DATABASE_URL" -f database/message_appearance.sql
psql "$DATABASE_URL" -f database/message_containers.sql
psql "$DATABASE_URL" -f database/panel_icons.sql
psql "$DATABASE_URL" -f database/container_appearance.sql

# 4. Arrancar
pnpm start        # o `pnpm dev` para recargar con nodemon
```

La app queda en <http://localhost:4000>. Comprueba el estado con `curl http://localhost:4000/health`.

> El archivo `.env` se lee desde **`backend/.env`**. Si falta `DATABASE_URL`, o la base de datos no responde al arrancar, el proceso termina con un error.

Más detalle sobre la base de datos en [docs/base-de-datos.md](docs/base-de-datos.md).

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm start` | Arranca el servidor (`node backend/src/server.ts`) |
| `pnpm dev` | Arranca con `nodemon` y recarga al guardar |
| `pnpm test` | Ejecuta los tests con el runner nativo de Node (`node --test`) |
| `pnpm lint` | Pasa ESLint (con `typescript-eslint`) sobre `backend/src` y `tests` |
| `pnpm typecheck` | Comprueba los tipos con `tsc` (no genera archivos) |
| `pnpm docker:up` | `docker compose up --build -d` |
| `pnpm docker:down` | `docker compose down` |

## TypeScript

El backend y los tests están en TypeScript. Node 26 ejecuta los `.ts` quitando los tipos al cargarlos (*type stripping*), así que no hay carpeta `dist/` ni paso de build: `node backend/src/server.ts` funciona tal cual.

- `tsconfig.json` solo sirve para `pnpm typecheck` (`noEmit`). Activa `strict`, `erasableSyntaxOnly` (prohíbe `enum`, `namespace` y otras construcciones que Node no puede borrar) y `verbatimModuleSyntax`.
- Los imports relativos llevan la extensión `.ts` (`import pool from '../config/db.ts'`) y los que solo traen tipos van con `import type`.
- Los tipos de las tablas están en `backend/src/types/db.ts`; si cambias `database/schema.sql`, actualízalos. `backend/src/types/express.d.ts` añade `req.usuario`.
- El CI ejecuta `pnpm typecheck` dentro del job *Lint*.
- Hay dos TypeScript instalados. `typescript7` (alias de `typescript@7`) da el comando `tsc` que usa `pnpm typecheck`. El nombre `typescript` apunta a `@typescript/typescript6` porque `typescript-eslint` todavía no soporta TypeScript 7 y necesita la API de la 6. Cuando `typescript-eslint` soporte la 7, quita el alias y deja solo `typescript`.

### Frontend

Los scripts de las páginas están en `frontend/ts/` y son scripts clásicos de navegador (sin `import`/`export`). Las páginas siguen pidiendo `/js/<ruta>.js`: el servidor lee `frontend/ts/<ruta>.ts`, le quita los tipos con [amaro](https://github.com/nodejs/amaro) (el mismo *type stripping* de Node) y lo guarda en memoria (`backend/src/config/frontendScripts.ts`). No hay build ni archivos generados.

- `frontend/tsconfig.json` comprueba los tipos con la librería del DOM. `moduleDetection: force` hace que cada archivo se revise por separado, aunque en el navegador compartan el ámbito global.
- Los tipos comunes (respuestas de la API, `bootstrap`, la API de YouTube) están en `frontend/ts/types/global.d.ts`.
- Las funciones que se llaman desde `onclick` en el HTML se declaran con un comentario `/* exported nombre */` para ESLint.
- `tests/frontend.test.ts` comprueba que cada script queda como JavaScript válido y que `/js/...` no sirve nada fuera de `frontend/ts`.

## Tests

Los tests están en `tests/` y usan `node:test` + `supertest` contra la app de Express importada directamente (sin levantar puerto).

- `tests/validation.test.ts`: validadores puros, no necesitan base de datos.
- `tests/api.test.ts`: rutas HTTP, CORS, serializadores y utilidades. Necesitan que `DATABASE_URL` esté definido porque importar la app abre el pool de PostgreSQL. El test de `/health` acepta `200` o `503`, así que funcionan aunque la base no esté disponible del todo.

Los tests esperan que `ADMIN_ROLE_ID` **no** esté definido (usan el valor por defecto `1`).

## Estructura

```
backend/
  src/
    server.ts          # app Express, rutas de páginas y arranque
    server.js          # compatibilidad temporal: solo arranca server.ts
    types/             # tipos de las filas de la BD y de Express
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
  ts/                  # scripts de las páginas en TypeScript (se sirven como /js/*.js)
  styles/  assets/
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
