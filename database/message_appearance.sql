-- Animaciones y temas de los mensajes.
-- Idempotente: se puede aplicar varias veces sobre una base existente.
--   messages.theme          tema visual del mensaje (NULL = clásico)
--   message_details.animation animación de entrada de cada parte (NULL = máquina de escribir)
-- Los valores permitidos están en backend/src/types/db.ts (MESSAGE_THEMES, MESSAGE_ANIMATIONS).

ALTER TABLE goldenmessages.messages
    ADD COLUMN IF NOT EXISTS theme TEXT;

ALTER TABLE goldenmessages.message_details
    ADD COLUMN IF NOT EXISTS animation TEXT;
