-- Íconos de los módulos del panel. El menú lateral (frontend/ts/core/shell.ts) los
-- pinta como clases de Font Awesome ("fa-solid <icono>"), así que icono debe ser un
-- nombre fa-*. Corrige los que no lo son (por ejemplo nombres de lucide) o están vacíos.
-- Idempotente: no toca íconos que ya son de Font Awesome.

UPDATE goldenmessages.permisos_modulos AS pm
SET icono = v.icono
FROM (VALUES
    ('Gestión de Mensajes', 'fa-envelope-open-text'),
    ('Crear Mensaje',       'fa-pen-to-square'),
    ('Gestión de Perfil',   'fa-user'),
    ('Contenedores',        'fa-box-archive')
) AS v(nombre, icono)
WHERE pm.nombre = v.nombre
  AND (pm.icono IS NULL OR pm.icono NOT LIKE 'fa-%');
