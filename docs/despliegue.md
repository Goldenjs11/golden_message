# Despliegue, Docker y CI

> **Pendiente.** Esta guía se completará cuando se fusione el PR que migra el proyecto a pnpm y añade el `Dockerfile`, `docker-compose` y los workflows de GitHub Actions. Los apartados de abajo marcan lo que falta.

## Requisitos de cualquier despliegue

- Node.js 22 y pnpm, o la imagen Docker del proyecto.
- PostgreSQL con SSL y los scripts de [base-de-datos.md](base-de-datos.md) aplicados.
- Las variables de [variables-de-entorno.md](variables-de-entorno.md); como mínimo `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRATION`, `APP_URL`, `RESEND_API_KEY` y `NODE_ENV=production`.
- Persistir `UPLOAD_ROOT` si se suben archivos.
- Healthcheck: `GET /health` (`200` si todo va bien, `503` si la base de datos no responde).
- El servidor confía en un proxy inverso (`trust proxy = 1`), así que la IP del visitante sale de `X-Forwarded-For`.

## Docker

_Por completar:_ construir la imagen, `docker compose up`, variables y volúmenes, cómo aplicar los scripts SQL al contenedor de PostgreSQL.

## Integración continua (GitHub Actions)

_Por completar:_ workflows, qué verifica cada uno (instalación con pnpm, lint, tests, auditoría de dependencias, build de la imagen) y qué checks son obligatorios para fusionar.

## Render

La configuración de CORS ya reconoce `RENDER_EXTERNAL_URL`, que Render define automáticamente, así que el dominio del propio servicio queda permitido sin configurar `CORS_ORIGIN`.

_Por completar:_ comando de build y de arranque con pnpm, o despliegue desde la imagen Docker.
