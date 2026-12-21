-- Apariencia de los contenedores.
-- Idempotente: se puede aplicar varias veces sobre una base existente.
--   message_containers.theme  tema visual de la página del contenedor (NULL = clásico)
-- Los valores permitidos son los mismos temas de los mensajes: MESSAGE_THEMES en
-- backend/src/types/db.ts.

ALTER TABLE goldenmessages.message_containers
    ADD COLUMN IF NOT EXISTS theme TEXT;
