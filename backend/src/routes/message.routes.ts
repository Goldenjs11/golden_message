import { Router } from 'express';
import type { Request } from 'express';
import { createMessage, getMessage , getAllMessages, saveMessageDetails, getMessageById, getMessageDetailsById, updateDetails , updateMessage, getMessageReactions, saveMessageReaction, deleteMessageReaction, getOwnerMessageReactions} from '../controllers/message.controller.ts';
import {register, login, logout} from '../controllers/authentication.controller.ts';
import { methods as authorization, obtenerPermisos, requireAuth, verificarPropietario, verificarPropietarioMensaje } from '../middlewares/authorization.ts';
import { getUserById, updateUserById } from '../controllers/users.controller.ts';
import { rateLimit } from '../middlewares/security.ts';
import { getContainers, postContainer, putContainer, removeContainer, getContainerPublic } from '../controllers/container.controller.ts';
import { openMessage } from '../controllers/message.controller.ts';

const router = Router();

// Helpers para extraer el id del dueño / del mensaje en cada verificación de propiedad
const propietarioDeParam = (req: Request): number => Number(req.params.id);
// Cada ruta comprueba exactamente el campo que luego usa su controlador: si se aceptara
// "uno u otro", bastaría enviar los dos para pasar el control con uno y leer con el otro.
const propietarioDelMensajeNuevo = (req: Request): number => Number(req.body?.user_id);
const propietarioDelListado = (req: Request): number => Number(req.body?.idUsuario);
const messageIdDeParam = (req: Request): number => Number(req.params.id) || Number(req.params.messageId);
const messageIdDelBody = (req: Request): number => Number(req.body?.message_id);

// Límites contra fuerza bruta y abuso (por IP).
const limiteLogin = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Demasiados intentos de inicio de sesión. Espera unos minutos.' });
const limiteRegistro = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, message: 'Demasiados registros desde esta conexión. Inténtalo más tarde.' });
const limitePasswordMensaje = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Demasiados intentos. Espera unos minutos.' });
// Más holgado: en un evento, muchas personas abren el mismo mensaje desde un solo wifi.
const limiteAbrir = rateLimit({ windowMs: 15 * 60 * 1000, max: 120, message: 'Demasiados intentos. Espera unos minutos.' });
const limiteReacciones = rateLimit({ windowMs: 60 * 1000, max: 30 });
const limiteContenedorPublico = rateLimit({ windowMs: 60 * 1000, max: 60 });

router.post('/register', limiteRegistro, register);
router.post('/login', limiteLogin, login);
router.post('/logout', logout);

// ruta para obtener permisos del usuario
router.get('/permisos', authorization.soloSesion, obtenerPermisos);

// 🛡️ Las rutas de gestión de mensajes/perfil exigen autenticación y propiedad del recurso.
// El público solo accede a GET/POST /message/:id y a las reacciones (vía enlace QR).

// Crear mensaje: debe autenticarse y el usuario_id debe ser propio
router.post('/message', requireAuth, verificarPropietario(propietarioDelMensajeNuevo), createMessage);
// Ruta para actualizar mensaje por ID (solo dueño del mensaje)
router.put("/messagesupdate/:id", requireAuth, verificarPropietarioMensaje(messageIdDeParam), updateMessage);

// Listar mensajes: el idUsuario debe ser propio
router.post('/messages', requireAuth, verificarPropietario(propietarioDelListado), getAllMessages);

// Obtener un mensaje por ID (gestión): solo dueño
router.post('/messagesone/:id', requireAuth, verificarPropietarioMensaje(messageIdDeParam), getMessageById);

// Guardar detalles: solo dueño del mensaje al que pertenecen
router.post("/details", requireAuth, verificarPropietarioMensaje(messageIdDelBody), saveMessageDetails);
// Obtener detalles (gestión): solo dueño
router.post('/detailsone/:id', requireAuth, verificarPropietarioMensaje(messageIdDeParam), getMessageDetailsById);

// Reacciones y comentarios recibidos (gestión): solo dueño
router.get('/messagesone/:id/reactions', requireAuth, verificarPropietarioMensaje(messageIdDeParam), getOwnerMessageReactions);

//Actualizar detalles (solo dueño del mensaje)
router.put("/updatedetails/:messageId", requireAuth, verificarPropietarioMensaje(messageIdDeParam), updateDetails);

// ── Reacciones: públicas por diseño (cualquiera con el enlace del QR puede ver/reaccionar) ──
router.get('/message/:id/reactions', getMessageReactions);
router.post('/message/:id/reactions', limiteReacciones, saveMessageReaction);
router.delete('/message/:id/reactions', limiteReacciones, deleteMessageReaction);
// Ver/validar mensaje público vía enlace compartido
router.get('/message/:id', getMessage);
router.post('/message/:id', limitePasswordMensaje, getMessage);
// Abrir los detalles: cuenta la vista y devuelve las partes del mensaje
router.post('/message/:id/abrir', (req, res, next) => (req.body?.password ? limitePasswordMensaje : limiteAbrir)(req, res, next), openMessage);

/* Contenedores: un enlace/QR que agrupa varios mensajes */
// Gestión: el dueño se toma de la sesión; editar/eliminar comprueba la propiedad en el servicio.
router.get('/containers', requireAuth, getContainers);
router.post('/containers', requireAuth, postContainer);
router.put('/containers/:id', requireAuth, putContainer);
router.delete('/containers/:id', requireAuth, removeContainer);
// Vista pública vía enlace/QR del contenedor
router.get('/container/:id', limiteContenedorPublico, getContainerPublic);

/* Perfil Usuario */
// Ver perfil propio (o admin)
router.get('/user/:id', requireAuth, verificarPropietario(propietarioDeParam), getUserById);
// Actualizar datos de Usuario: solo el dueño del perfil (o admin); con whitelist de campos
router.put("/user/:id", requireAuth, verificarPropietario(propietarioDeParam), updateUserById);






export default router;
