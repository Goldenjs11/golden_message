-- Esquema base de Golden Message (PostgreSQL).
-- Reconstruido a partir de las consultas del backend para poder levantar
-- una base de datos local o de pruebas. Si tu base de producción tiene
-- columnas o restricciones adicionales, actualiza este archivo para que
-- refleje la realidad.
--
-- Orden de aplicación:
--   1. database/schema.sql
--   2. database/message_reactions.sql
--   3. database/message_reactions_add_comment_fields.sql
--   4. database/message_appearance.sql
--   5. database/message_containers.sql
--   6. database/panel_icons.sql
--   7. database/container_appearance.sql

CREATE SCHEMA IF NOT EXISTS goldenmessages;

CREATE TABLE IF NOT EXISTS goldenmessages.users (
    id                    SERIAL PRIMARY KEY,
    email                 TEXT UNIQUE NOT NULL,
    username              TEXT UNIQUE NOT NULL,
    password_hash         TEXT NOT NULL,
    verificado            BOOLEAN NOT NULL DEFAULT false,
    token_verificacion    TEXT,
    telefono              TEXT,
    name                  TEXT,
    last_name             TEXT,
    id_role               INTEGER NOT NULL DEFAULT 2, -- 1 = administrador, 2 = usuario
    username_public       TEXT,
    username_public_share BOOLEAN NOT NULL DEFAULT false,
    instagram_link        TEXT,
    facebook_link         TEXT,
    banner_bg1            TEXT,
    banner_bg2            TEXT,
    banner_text1          TEXT,
    banner_text2          TEXT,
    created_at            TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goldenmessages.registros_de_sesion (
    id_sesion             SERIAL PRIMARY KEY,
    id_usuario            INTEGER REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    fecha_hora_inicio     TIMESTAMP,
    fecha_hora_fin        TIMESTAMP,
    ip_inicio             TEXT,
    dispositivo_navegador TEXT,
    estado_sesion         TEXT
);

CREATE TABLE IF NOT EXISTS goldenmessages.messages (
    id           SERIAL PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    max_views    INTEGER,
    views_count  INTEGER NOT NULL DEFAULT 0,
    expires_at   TIMESTAMP,
    start_date   TIMESTAMP,
    estado       BOOLEAN NOT NULL DEFAULT true,
    password     TEXT, -- hash bcrypt; NULL si el mensaje no tiene contraseña
    link_song    TEXT,
    compartido   BOOLEAN NOT NULL DEFAULT false,
    link         TEXT,
    qr_code      TEXT,
    hash_link_id TEXT,
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_hash_link_id ON goldenmessages.messages(hash_link_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON goldenmessages.messages(user_id);

CREATE TABLE IF NOT EXISTS goldenmessages.message_details (
    id                SERIAL PRIMARY KEY,
    message_id        INTEGER NOT NULL REFERENCES goldenmessages.messages(id) ON DELETE CASCADE,
    detail            TEXT,
    position          TEXT,
    priority          INTEGER,
    display_time      INTEGER,
    font_size         TEXT,
    font_family       TEXT,
    background_color  TEXT,
    background_color2 TEXT,
    text_color        TEXT,
    text_color2       TEXT,
    created_at        TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goldenmessages.message_views (
    id         SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES goldenmessages.messages(id) ON DELETE CASCADE,
    ip_address TEXT,
    user_agent TEXT,
    viewed_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goldenmessages.contacts (
    id           SERIAL PRIMARY KEY,
    requester_id INTEGER NOT NULL REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'pending', -- pending | accepted
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (requester_id, addressee_id)
);

CREATE TABLE IF NOT EXISTS goldenmessages.message_recipients (
    id           SERIAL PRIMARY KEY,
    message_id   INTEGER NOT NULL REFERENCES goldenmessages.messages(id) ON DELETE CASCADE,
    recipient_id INTEGER NOT NULL REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (message_id, recipient_id)
);

CREATE TABLE IF NOT EXISTS goldenmessages.permisos_modulos (
    id        SERIAL PRIMARY KEY,
    nombre    TEXT UNIQUE NOT NULL,
    contenido TEXT,
    icono     TEXT,
    color     TEXT,
    ruta      TEXT,
    boton     TEXT
);

CREATE TABLE IF NOT EXISTS goldenmessages.permisos_asignados (
    id                SERIAL PRIMARY KEY,
    id_permiso_modulo INTEGER NOT NULL REFERENCES goldenmessages.permisos_modulos(id) ON DELETE CASCADE,
    id_usuario        INTEGER REFERENCES goldenmessages.users(id) ON DELETE CASCADE,
    id_role           INTEGER,
    estado            BOOLEAN NOT NULL DEFAULT true
);

-- Módulos del panel y permisos por defecto para administradores (1) y usuarios (2).
INSERT INTO goldenmessages.permisos_modulos (nombre, icono, ruta, boton) VALUES
    ('Gestión de Mensajes', 'fa-envelope-open-text', '/admin/gestionmensajes', 'Gestión de Mensajes'),
    ('Crear Mensaje',       'fa-pen-to-square',      '/admin/creacionmensajes', 'Crear Mensaje'),
    ('Gestión de Perfil',   'fa-user',               '/admin/perfil',           'Gestión de Perfil')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO goldenmessages.permisos_asignados (id_permiso_modulo, id_role, estado)
SELECT pm.id, r.id_role, true
FROM goldenmessages.permisos_modulos pm
CROSS JOIN (VALUES (1), (2)) AS r(id_role)
WHERE NOT EXISTS (
    SELECT 1 FROM goldenmessages.permisos_asignados pa
    WHERE pa.id_permiso_modulo = pm.id AND pa.id_role = r.id_role AND pa.id_usuario IS NULL
);
