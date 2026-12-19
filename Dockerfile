# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=26

# Debe coincidir con "packageManager" en package.json.
ARG PNPM_VERSION=12.30.1

# ---------- Base: Node + pnpm ----------
# Node 25+ ya no incluye corepack, así que pnpm se instala con npm.
FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN npm install -g pnpm@${PNPM_VERSION} && npm cache clean --force
WORKDIR /app

# ---------- Dependencias de producción ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile

# ---------- Imagen final ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    UPLOAD_ROOT=/app/uploads
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node backend/src ./backend/src
COPY --chown=node:node frontend ./frontend
RUN mkdir -p /app/uploads/qr && chown -R node:node /app/uploads

USER node
EXPOSE 4000
VOLUME ["/app/uploads"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Ejecuta node directamente (no vía pnpm) para que reciba SIGTERM. Node 26 ejecuta
# TypeScript sin compilar (type stripping), así que no hay paso de build.
# Usa `docker run --init` o `init: true` en compose para tener un PID 1 que recoja zombis.
CMD ["node", "backend/src/server.ts"]
