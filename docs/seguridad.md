# Auditoría de seguridad de Golden Message

Fecha: 19 de diciembre de 2026. Alcance: backend Express (`backend/src`), frontend estático (entonces `frontend/js`, hoy `frontend/ts`), dependencias npm y configuración (`.env`, CORS, base de datos). Revisión manual del código más `npm audit`, y verificación de cada arreglo contra un PostgreSQL local con el esquema de `database/`.

## Resumen

| # | Hallazgo | Severidad | Estado |
|---|----------|-----------|--------|
| 1 | IDOR: `PUT /api/updatedetails/:id` modificaba detalles de mensajes ajenos | Alta | Corregido |
| 2 | XSS almacenado vía `link_song` (iframe `src="javascript:..."`) en la vista pública y en el panel | Alta | Corregido |
| 3 | XSS almacenado vía título de mensajes compartidos en el panel (`menu.js`) | Alta | Corregido |
| 4 | Sin límite de intentos en login, registro y contraseña de mensaje (fuerza bruta) | Alta | Corregido |
| 5 | 12 vulnerabilidades en dependencias (2 críticas, 7 altas) | Alta | Resuelto con la migración a pnpm (quedan 2 moderadas de desarrollo) |
| 6 | `PUT /api/user/:id` devolvía `password_hash` y `token_verificacion` | Media | Corregido |
| 7 | Un permiso denegado a un usuario concreto quedaba anulado por el permiso de su rol | Media | Corregido |
| 8 | `POST /api/message/:id` sin contraseña mostraba el mensaje sin gastar vistas | Media | Corregido |
| 9 | Mensajes `compartido = true` visibles completos para cualquier usuario registrado, saltándose contraseña y límite de vistas | Media | Mitigado (25 de diciembre de 2026) |
| 10 | `CORS_ORIGIN="*"` con `credentials: true` reflejaba cualquier origen | Media | Corregido (se ignora en producción) |
| 11 | TLS a PostgreSQL sin validar certificado (`rejectUnauthorized: false`) | Media | Mitigado: configurable con `DB_SSL` |
| 12 | Falta de cabeceras de seguridad, `X-Powered-By` expuesto | Baja | Corregido (sin CSP, ver abajo) |
| 13 | Errores 500 y `/health` devolvían mensajes internos (p. ej. de PostgreSQL) | Baja | Corregido |
| 14 | IP del cliente leída de `X-Forwarded-For` a mano (falsificable) | Baja | Corregido |
| 15 | JWT sin algoritmo fijado y sin comprobar el tipo de token | Baja | Corregido |
| 16 | `JWT_SECRET` débil o ausente no se detectaba | Baja | Corregido (el servidor no arranca en producción) |
| 17 | Configuración de Multer sin límites ni filtro de tipo (código muerto) | Baja | Eliminada, junto con la dependencia |
| 18 | Cambio de email del perfil sin reverificación | Baja | Corregido (25 de diciembre de 2026) |
| 19 | Rutas de amigos sin autenticación (no montadas hoy) | Info | Pendiente |
| 20 | IDOR: `POST /api/messages` comprobaba `user_id` pero listaba los mensajes de `idUsuario` | Alta | Corregido (25 de diciembre de 2026) |
| 21 | Un corte con PostgreSQL a mitad de una transacción detenía el servidor | Alta | Corregido (25 de diciembre de 2026) |
| 22 | Cada recarga de un mensaje cerrado enviaba un correo al creador, con título y nombre sin escapar | Media | Corregido (25 de diciembre de 2026) |

## Detalle de lo corregido

**1. IDOR en detalles.** El middleware comprobaba que el mensaje de la URL fuese del usuario, pero el `UPDATE` de cada detalle filtraba solo por `id`. Bastaba con enviar el id de un detalle ajeno. Ahora se rechaza (403) cualquier id que no pertenezca al mensaje y el `UPDATE` filtra también por `message_id`. Verificado: Bob intenta sobrescribir un detalle de Alice y recibe 403; el detalle queda intacto.

**2 y 3. XSS almacenado.** `link_song` se insertaba sin validar como `src` de un `<iframe>`; un `javascript:` ejecuta código en el origen de la app para cualquiera que abra el QR, y el título de un mensaje compartido se pintaba con `innerHTML` en el panel de otros usuarios. Ahora el backend solo acepta embeds `https://www.youtube.com/embed/...` (o `youtube-nocookie`), y el frontend escapa el título y vuelve a validar la URL antes de pintarla.

**4. Fuerza bruta.** Limitador en memoria por IP (`middlewares/security.ts`): login 10 por 15 min, registro 5 por hora, contraseña de mensaje 20 por 15 min, reacciones 30 por minuto. Responde 429 con `Retry-After`. Con varias réplicas hará falta un almacén compartido (Redis).

**6. Fuga de hash.** El `UPDATE ... RETURNING *` del perfil se sustituye por una lista explícita de columnas públicas.

**7. Permisos.** `ORDER BY pa.id_usuario DESC` pone los NULL primero en PostgreSQL, así que la fila del rol ganaba a la del usuario. Ahora es `DESC NULLS LAST`. Verificado en SQL: con el rol en `true` y el usuario en `false`, antes salía `true` y ahora `false`.

**8. Límite de vistas.** Un POST sin contraseña cuenta como vista igual que un GET; solo el acceso con la contraseña correcta no consume vistas.

**10 a 17.** `CORS_ORIGIN="*"` se ignora en producción con un aviso en el log. `DB_SSL=verify|no-verify|disable` (por defecto `no-verify`, igual que antes). Cabeceras `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy` y HSTS en producción; se desactiva `X-Powered-By`. Cuerpos JSON limitados a 100 KB. Los 5xx responden un mensaje genérico. `jwt.verify` fija `HS256` y exige `id` numérico, con lo que el token de verificación de correo no sirve como sesión. En producción el servidor exige `JWT_SECRET` de al menos 32 caracteres.

**18. Email del perfil.** Ya no se puede cambiar desde la API (en la web el campo estaba bloqueado). Para permitirlo haría falta guardarlo como pendiente y enviar un enlace de verificación.

**20. IDOR al listar.** La ruta aceptaba el dueño en `user_id` o en `idUsuario`: enviando el propio en uno y el ajeno en otro se pasaba el control y se leían los mensajes privados de otra cuenta. Cada ruta comprueba ahora el mismo campo que usa su controlador.

**21. Conexiones caídas.** Las transacciones escuchan el error de su conexión y la descartan; antes, ese error sin escuchar terminaba el proceso.

**22. Avisos por correo.** Como mucho un aviso cada 15 minutos por mensaje cerrado, y el título y el nombre se escapan en el HTML.

## Pendiente

**5. Dependencias.** `npm audit` reportaba 12 vulnerabilidades (`proxy-addr` y `cross-spawn` críticas; `jws`, `body-parser`, `path-to-regexp`, `multer`, `picomatch`, `brace-expansion` y `tar-fs` altas). La migración a pnpm resolvió las versiones corregidas y `pnpm audit --audit-level=high` sale limpio y es bloqueante en el CI. Quedan 2 moderadas en dependencias de desarrollo. `multer` se ha quitado de `package.json` porque ya no se usa.

**9. Mensajes compartidos.** `POST /api/messages` devuelve los mensajes propios más los `compartido = true AND estado = true` de otros usuarios, y con `messageCompleto` incluye sus detalles. Desde el 25 de diciembre de 2026 los ajenos solo salen mientras se podrían abrir por su enlace: ni antes de su fecha de inicio, ni vencidos o sin vistas. Verlos en el panel sigue sin gastar vistas. Si "compartido" no debe significar "visible para todas las cuentas", falta decidirlo.

**19.** `routes/friends.routes.ts` no comprueba sesión ni propiedad. Hoy no está montado en `server.ts`; si se monta, debe ir detrás de `requireAuth` y validar que `userId` sea el del usuario autenticado.

**Content-Security-Policy.** No se añadió porque el frontend usa manejadores inline (`onclick`) y CDNs; una CSP estricta exige antes mover esos manejadores a `addEventListener`.

## Pruebas

- `tests/security.test.ts` cubre cabeceras, limitador (429), errores 500 genéricos, validación de `link_song`, CORS con `*` en producción y que `updatedetails` exige sesión.
- Suite completa: 28 de 28 pruebas pasan; `npm run lint` sin errores.
- Verificación de extremo a extremo contra PostgreSQL local: IDOR rechazado con 403, perfil sin `password_hash`, `link_song` con `javascript:` rechazado con 400, POST sin contraseña consume la vista (el segundo intento ya da 403) y el login 14 seguido da 429.
