# Despliegue, Docker y CI

## Requisitos de cualquier despliegue

- Node.js 26 (LTS; `.node-version` lo fija) y pnpm 12 (`packageManager: pnpm@12.30.1`; Node 26 ya no trae corepack: instálalo con `npm install -g pnpm@12.30.1`), o la imagen Docker del proyecto.
- PostgreSQL con los scripts de [base-de-datos.md](base-de-datos.md) aplicados.
- Las variables de [variables-de-entorno.md](variables-de-entorno.md). Como mínimo: `DATABASE_URL`, `JWT_SECRET` (32 caracteres o más en producción), `JWT_EXPIRATION`, `APP_URL`, `RESEND_API_KEY` y `NODE_ENV=production`. En producción conviene `DB_SSL=verify`.
- Persistir `UPLOAD_ROOT` si se suben archivos.
- Healthcheck: `GET /health` (`200` si todo va bien, `503` si la base de datos no responde).
- El servidor confía en un proxy inverso (`trust proxy = 1`), así que la IP del visitante sale de `X-Forwarded-For`. Los límites de peticiones se guardan en memoria: con varias réplicas cada una cuenta por separado.

## Docker

El repositorio incluye un `Dockerfile` y un `docker-compose.yml` que levantan la app y un PostgreSQL listo para usar.

```bash
cp .env.docker.example .env     # rellena POSTGRES_PASSWORD, JWT_SECRET y RESEND_API_KEY
docker compose up --build -d    # o: pnpm docker:up
```

La app queda en <http://localhost:4000> y su estado en <http://localhost:4000/health>.

```bash
docker compose logs -f app      # ver logs
docker compose down             # parar (o: pnpm docker:down)
docker compose down -v          # parar y BORRAR los datos de PostgreSQL y los archivos subidos
```

> El `.env` de Docker vive en la **raíz** del repositorio, a diferencia del de desarrollo local, que vive en `backend/.env`.

### Servicios

| Servicio | Imagen | Detalles |
| --- | --- | --- |
| `db` | `postgres:17-bookworm` | Arranca con `ssl=on` usando el certificado autofirmado de Debian. Al crearse el volumen por primera vez carga, en orden, `schema.sql`, `message_reactions.sql`, `message_reactions_add_comment_fields.sql`, `message_appearance.sql`, `message_containers.sql`, `panel_icons.sql` y `container_appearance.sql`. El puerto 5432 solo se publica en `127.0.0.1` (`POSTGRES_PORT`). |
| `app` | Construida desde el `Dockerfile` (`node:26-bookworm-slim`) | Solo dependencias de producción, se ejecuta con el usuario `node` y con `init: true`. Espera a que `db` esté sana. `DATABASE_URL` se construye a partir de `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB`. Se publica en `APP_PORT` (4000 por defecto). |

### Volúmenes

| Volumen | Contenido |
| --- | --- |
| `pgdata` | Datos de PostgreSQL |
| `uploads` | Archivos subidos (`/app/uploads`, vía `UPLOAD_ROOT`) |

Los scripts SQL solo se aplican con el volumen `pgdata` vacío. Para aplicar un script nuevo sobre una base existente:

```bash
docker compose exec -T db psql -U golden -d golden < database/<script>.sql
```

### Variables de `.env.docker.example`

Además de las variables de la app (ver [variables-de-entorno.md](variables-de-entorno.md)):

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `POSTGRES_USER` | `golden` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | — (obligatoria) | Contraseña de PostgreSQL |
| `POSTGRES_DB` | `golden` | Nombre de la base |
| `POSTGRES_PORT` | `5432` | Puerto publicado en `127.0.0.1` |
| `APP_PORT` | `4000` | Puerto publicado de la app |

## Integración continua (GitHub Actions)

El workflow `.github/workflows/ci.yml` se ejecuta en cada push a `main`, en cada pull request y a mano (`workflow_dispatch`).

| Job | Qué comprueba |
| --- | --- |
| **Lint** | `pnpm install --frozen-lockfile` y `pnpm lint` |
| **Tests (PostgreSQL)** | Arranca PostgreSQL 17 con SSL, carga el esquema y ejecuta `pnpm test` |
| **Docker build + smoke test** | Construye la imagen (con caché de GitHub Actions), levanta `docker compose up --wait` y comprueba `/health` y `/login` |
| **Auditoría de dependencias** | `pnpm audit --prod --audit-level=high`. Es informativo: no bloquea el PR (`continue-on-error`) |

`.github/dependabot.yml` abre cada semana PRs de actualización para las dependencias de npm, las acciones de GitHub y la imagen base de Docker.

**Recomendación:** en _Settings → Branches_ protege `main` y marca como obligatorios los checks _Lint_, _Tests (PostgreSQL)_ y _Docker build + smoke test_.

## Render

La configuración de CORS ya reconoce `RENDER_EXTERNAL_URL`, que Render define automáticamente, así que el dominio del propio servicio queda permitido sin configurar `CORS_ORIGIN`.

Opciones:

- **Servicio Node:** build `pnpm install --frozen-lockfile`, arranque `node backend/src/server.ts`, health check path `/health`. Mientras el Start Command de Render siga siendo `node backend/src/server.js`, también funciona: ese archivo solo importa `server.ts` y se borrará cuando Render esté actualizado. No hace falta comando de build de TypeScript. No pongas `corepack enable` en el build: Render ya trae pnpm y `/usr/bin` es de solo lectura, así que falla con `EROFS`. Render toma la versión de Node de `.node-version`.
- **Servicio Docker:** apunta Render al `Dockerfile` del repositorio y define las variables de entorno en el panel.

En ambos casos usa una base PostgreSQL gestionada, aplica los scripts SQL una vez y define `NODE_ENV=production`.
