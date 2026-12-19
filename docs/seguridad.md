# Auditoría de seguridad de Golden Message

Fecha: 19 de diciembre de 2026. Alcance: backend Express (`backend/src`), frontend estático (`frontend/js`), dependencias npm y configuración (`.env`, CORS, base de datos). Revisión manual del código más `npm audit`, y verificación de cada arreglo contra un PostgreSQL local con el esquema de `database/`.

## Resumen

| # | Hallazgo | Severidad | Estado |
|---|----------|-----------|--------|
| 1 | IDOR: `PUT /api/updatedetails/:id` modificaba detalles de mensajes ajenos | Alta | Corregido |
| 2 | XSS almacenado vía `link_song` (iframe `src="javascript:..."`) en la vista pública y en el panel | Alta | Corregido |
| 3 | XSS almacenado vía título de mensajes compartidos en el panel (`menu.js`) | Alta | Corregido |
| 4 | Sin límite de intentos en login, registro y contraseña de mensaje (fuerza bruta) | Alta | Corregido |
| 5 | 12 vulnerabilidades en dependencias (2 críticas, 7 altas) | Alta | Pendiente: se resuelve al regenerar el lockfile (ver abajo) |
| 6 | `PUT /api/user/:id` devolvía `password_hash` y `token_verificacion` | Media | Corregido |
| 7 | Un permiso denegado a un usuario concreto quedaba anulado por el permiso de su rol | Media | Corregido |
| 8 | `POST /api/message/:id` sin contraseña mostraba el mensaje sin gastar vistas | Media | Corregido |
| 9 | Mensajes `compartido = true` visibles completos para cualquier usuario registrado, saltándose contraseña y límite de vistas | Media | Pendiente: decisión de producto |
| 10 | `CORS_ORIGIN="*"` con `credentials: true` reflejaba cualquier origen | Media | Corregido (se ignora en producción) |
| 11 | TLS a PostgreSQL sin validar certificado (`rejectUnauthorized: false`) | Media | Mitigado: configurable con `DB_SSL` |
| 12 | Falta de cabeceras de seguridad, `X-Powered-By` expuesto | Baja | Corregido (sin CSP, ver abajo) |
| 13 | Errores 500 y `/health` devolvían mensajes internos (p. ej. de PostgreSQL) | Baja | Corregido |
| 14 | IP del cliente leída de `X-Forwarded-For` a mano (falsificable) | Baja | Corregido |
| 15 | JWT sin algoritmo fijado y sin comprobar el tipo de token | Baja | Corregido |
| 16 | `JWT_SECRET` débil o ausente no se detectaba | Baja | Corregido (el servidor no arranca en producción) |
| 17 | Configuración de Multer sin límites ni filtro de tipo (código muerto) | Baja | Eliminada |
| 18 | Cambio de email del perfil sin reverificación | Baja | Pendiente |
| 19 | Rutas de amigos sin autenticación (no montadas hoy) | Info | Pendiente |

## Detalle de lo corregido

**1. IDOR en detalles.** El middleware comprobaba que el mensaje de la URL fuese del usuario, pero el `UPDATE` de cada detalle filtraba solo por `id`. Bastaba con enviar el id de un detalle ajeno. Ahora se rechaza (403) cualquier id que no pertenezca al mensaje y el `UPDATE` filtra también por `message_id`. Verificado: Bob intenta sobrescribir un detalle de Alice y recibe 403; el detalle queda intacto.

**2 y 3. XSS almacenado.** `link_song` se insertaba sin validar como `src` de un `<iframe>`; un `javascript:` ejecuta código en el origen de la app para cualquiera que abra el QR, y el título de un mensaje compartido se pintaba con `innerHTML` en el panel de otros usuarios. Ahora el backend solo acepta embeds `https://www.youtube.com/embed/...` (o `youtube-nocookie`), y el frontend escapa el título y vuelve a validar la URL antes de pintarla.

**4. Fuerza bruta.** Limitador en memoria por IP (`middlewares/security.js`): login 10 por 15 min, registro 5 por hora, contraseña de mensaje 20 por 15 min, reacciones 30 por minuto. Responde 429 con `Retry-After`. Con varias réplicas hará falta un almacén compartido (Redis).

**6. Fuga de hash.** El `UPDATE ... RETURNING *` del perfil se sustituye por una lista explícita de columnas públicas.

**7. Permisos.** `ORDER BY pa.id_usuario DESC` pone los NULL primero en PostgreSQL, así que la fila del rol ganaba a la del usuario. Ahora es `DESC NULLS LAST`. Verificado en SQL: con el rol en `true` y el usuario en `false`, antes salía `true` y ahora `false`.

**8. Límite de vistas.** Un POST sin contraseña cuenta como vista igual que un GET; solo el acceso con la contraseña correcta no consume vistas.

**10 a 17.** `CORS_ORIGIN="*"` se ignora en producción con un aviso en el log. `DB_SSL=verify|no-verify|disable` (por defecto `no-verify`, igual que antes). Cabeceras `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy` y HSTS en producción; se desactiva `X-Powered-By`. Cuerpos JSON limitados a 100 KB. Los 5xx responden un mensaje genérico. `jwt.verify` fija `HS256` y exige `id` numérico, con lo que el token de verificación de correo no sirve como sesión. En producción el servidor exige `JWT_SECRET` de al menos 32 caracteres.

## Pendiente

**5. Dependencias.** `npm audit` reporta: `proxy-addr` (crítica, falseo de IP), `cross-spawn` (crítica, solo Windows y dev), `jws` (alta, verificación HMAC, usada por `jsonwebtoken`), `body-parser` y `path-to-regexp` (altas, DoS en Express 5), `multer` (alta, DoS), `picomatch`, `brace-expansion`, `tar-fs` (altas, dev o build), y `qs`, `semver`, `moment` (moderadas). Todas tienen versión corregida dentro de los rangos actuales de `package.json`, así que se arreglan regenerando el lockfile. No se tocó aquí porque la migración a pnpm lo regenera; conviene ejecutar `pnpm audit` al terminarla. Además, `multer` ya no se usa y se puede quitar de `package.json`.

**9. Mensajes compartidos.** `POST /api/messages` devuelve los mensajes propios más todos los `compartido = true AND estado = true` de cualquier usuario, y con `messageCompleto` incluye sus detalles. Eso permite a cualquier cuenta leer un mensaje compartido aunque tenga contraseña o haya agotado sus vistas. Si "compartido" debe significar "visible en el feed", la recomendación es devolver solo título y autor, o excluir los mensajes con contraseña.

**18.** El email del perfil se puede cambiar sin confirmar la nueva dirección. Recomendado: guardarlo como pendiente y enviar un enlace de verificación.

**19.** `routes/friends.routes.js` no comprueba sesión ni propiedad. Hoy no está montado en `server.js`; si se monta, debe ir detrás de `requireAuth` y validar que `userId` sea el del usuario autenticado.

**Content-Security-Policy.** No se añadió porque el frontend usa manejadores inline (`onclick`) y CDNs; una CSP estricta exige antes mover esos manejadores a `addEventListener`.

## Pruebas

- `tests/security.test.js` cubre cabeceras, limitador (429), errores 500 genéricos, validación de `link_song`, CORS con `*` en producción y que `updatedetails` exige sesión.
- Suite completa: 28 de 28 pruebas pasan; `npm run lint` sin errores.
- Verificación de extremo a extremo contra PostgreSQL local: IDOR rechazado con 403, perfil sin `password_hash`, `link_song` con `javascript:` rechazado con 400, POST sin contraseña consume la vista (el segundo intento ya da 403) y el login 14 seguido da 429.
