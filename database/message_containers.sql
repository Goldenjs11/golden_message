-- Contenedores de mensajes: un único enlace/QR que agrupa varios mensajes.
-- Idempotente: se puede aplicar varias veces sobre una base existente.
--   message_containers       el contenedor (título, descripción, estado, enlace y QR propios)
--   message_container_items  los mensajes que contiene y su orden
-- Cada mensaje conserva sus propias reglas (vistas, fechas, contraseña): el contenedor
-- solo los lista; al abrir uno se aplican las reglas de ese mensaje.

CREATE TABLE IF NOT EXISTS goldenmessages.message_containers (
    id           SERIAL PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    description  TEXT,
    estado       BOOLEAN NOT NULL DEFAULT true,
    hash_link_id TEXT UNIQUE,
    link         TEXT,
    qr_code      TEXT,
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_message_containers_user_id ON goldenmessages.message_containers(user_id);

CREATE TABLE IF NOT EXISTS goldenmessages.message_container_items (
    id           SERIAL PRIMARY KEY,
    container_id INTEGER NOT NULL REFERENCES goldenmessages.message_containers(id) ON DELETE CASCADE,
    message_id   INTEGER NOT NULL REFERENCES goldenmessages.messages(id) ON DELETE CASCADE,
    position     INTEGER NOT NULL DEFAULT 0,
    UNIQUE (container_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_message_container_items_message_id ON goldenmessages.message_container_items(message_id);

-- Módulo del panel y permiso por defecto para administradores (1) y usuarios (2).
-- Sin ON CONFLICT: así no depende de que la base tenga un índice único en nombre.
INSERT INTO goldenmessages.permisos_modulos (nombre, icono, ruta, boton, contenido)
SELECT 'Contenedores', 'fa-box-archive', '/admin/contenedores', 'Contenedores',
       'Agrupa varios mensajes en un solo enlace y código QR'
WHERE NOT EXISTS (SELECT 1 FROM goldenmessages.permisos_modulos WHERE nombre = 'Contenedores');

INSERT INTO goldenmessages.permisos_asignados (id_permiso_modulo, id_role, estado)
SELECT pm.id, r.id_role, true
FROM goldenmessages.permisos_modulos pm
CROSS JOIN (VALUES (1), (2)) AS r(id_role)
WHERE pm.nombre = 'Contenedores'
  AND NOT EXISTS (
    SELECT 1 FROM goldenmessages.permisos_asignados pa
    WHERE pa.id_permiso_modulo = pm.id AND pa.id_role = r.id_role AND pa.id_usuario IS NULL
);
