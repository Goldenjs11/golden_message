import pool from '../config/db.ts';
import QRCode from 'qrcode';
import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { enviarMailNotificacionVisualizacionSimple } from '../utils/mail.service.ts';
import path from "path";
import  { fileURLToPath } from "url";
import { validateMessagePayload, validateReactionPayload, validateMessageFilters, isSafeSongLink, isValidTheme, isValidAnimation, themeOrNull, animationOrNull, THEME_ERROR, ANIMATION_ERROR } from '../validators/validators.ts';
import { createMessageService } from '../services/messageService.ts';
import { isMessageExpired, vistasAgotadas, vistasRestantes } from '../utils/messageAccess.ts';
import { serializeMessage } from '../utils/serializeMessage.ts';
import type { Request, Response } from 'express';
import type { CreateMessageInput } from '../services/messageService.ts';
import type {
    MessageDetailInput,
    MessageDetailRow,
    MessageOwnerContact,
    MessageRow,
    PublicBanner,
    ReactionType
} from '../types/db.ts';

import type { PoolClient } from 'pg';
import { enTransaccion } from '../config/transaction.ts';
import { parseViewsLimit, VIEWS_LIMIT_ERROR } from '../validators/validators.ts';

type IdParams = { id: string };

export interface UpdateMessageBody {
    title?: string;
    viewsLimit?: number | string | null;
    expiresAt?: string;
    status?: boolean | string;
    password?: string;
    link_song?: string | null;
    startDate?: string | null;
    compartido?: boolean | string;
    theme?: string | null;
}

export interface MessagesFilterBody {
    idUsuario?: number | string;
    messageCompleto?: boolean;
    estado?: string;
    startDate?: string;
    endDate?: string;
    usuario?: unknown;
}

export interface ReactionBody {
    reactionType?: string;
    viewerName?: unknown;
    comment?: unknown;
}

export interface ReactionSummary {
    counts: Record<ReactionType, number>;
    selectedReaction: ReactionType | null;
}

type PasswordAccessResult =
    | { success: true }
    | { success: false; status: number; error: string; requierePassword?: boolean };
// ⚡ Asegúrate de tener una fuente instalada o en ./fonts
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fontPath = path.join(__dirname, "../fonts/Story_Script/StoryScript-Regular.ttf");

// req.ip ya resuelve X-Forwarded-For según "trust proxy"; leer la cabecera a mano
// deja que cualquiera falsee su IP (y con ella el hash de visitante).
const getClientIp = (req: Request): string | null => req.ip || req.socket?.remoteAddress || null;

const REACTION_TYPES: Record<ReactionType, string> = {
    like: "Me gusta",
    love: "Me encanta",
    smile: "Sonrisa",
    clap: "Aplausos",
    star: "Especial"
};

const getViewerHash = (req: Request): string => {
    const ipAddress = getClientIp(req) || "";
    const userAgent = req.get("user-agent") || "";

    return crypto
        .createHash("sha256")
        .update(`${ipAddress}|${userAgent}`)
        .digest("hex");
};

const getMessageByHash = async (hashLinkId: string, client?: PoolClient): Promise<MessageRow | undefined> => {
    const { rows } = await (client ?? pool).query<MessageRow>(
        `SELECT * FROM goldenmessages.messages WHERE hash_link_id = $1${client ? ' FOR UPDATE' : ''}`,
        [hashLinkId]
    );

    return rows[0];
};

const notifyMessageView = (user: MessageOwnerContact | undefined, message: Pick<MessageRow, 'title'>): void => {
    if (!user?.email) {
        return;
    }

    const fullName = `${user.name || ""} ${user.last_name || ""}`.trim() || "Usuario";

    enviarMailNotificacionVisualizacionSimple(
        user.email,
        fullName,
        message.title || "Mensaje sin título"
    ).catch((error) => {
        console.error("Error al enviar correo de notificación:", (error as Error).message || error);
    });
};

const isReactionType = (valor: unknown): valor is ReactionType =>
    typeof valor === "string" && Object.hasOwn(REACTION_TYPES, valor);

const getReactionSummary = async (messageId: number, viewerHash: string | null): Promise<ReactionSummary> => {
    const { rows: countsRows } = await pool.query<{ reaction_type: ReactionType; total: number }>(
        `SELECT reaction_type, COUNT(*)::int AS total
         FROM goldenmessages.message_reactions
         WHERE message_id = $1
         GROUP BY reaction_type`,
        [messageId]
    );

    const counts: Record<ReactionType, number> = { like: 0, love: 0, smile: 0, clap: 0, star: 0 };

    countsRows.forEach((row) => {
        counts[row.reaction_type] = row.total;
    });

    let selectedReaction: ReactionType | null = null;
    if (viewerHash) {
        const { rows } = await pool.query<{ reaction_type: ReactionType }>(
            `SELECT reaction_type
             FROM goldenmessages.message_reactions
             WHERE message_id = $1 AND viewer_hash = $2
             LIMIT 1`,
            [messageId, viewerHash]
        );
        selectedReaction = rows[0]?.reaction_type || null;
    }

    return { counts, selectedReaction };
};

// Crear mensaje y generar QR
export const createMessage = async (req: Request<object, unknown, CreateMessageInput>, res: Response) => {
    try {
        const body = req.body;
        const validation = validateMessagePayload({ title: body.title, user_id: body.user_id });

        if (!validation.ok) {
            return res.status(400).json({ status: "Error", message: validation.errors.join('. ') });
        }

        if (!isSafeSongLink(body.link_song)) {
            return res.status(400).json({ status: "Error", message: "link_song debe ser un enlace embed de YouTube (https://www.youtube.com/embed/...)" });
        }

        if (!isValidTheme(body.theme)) {
            return res.status(400).json({ status: "Error", message: THEME_ERROR });
        }

        const viewsLimit = parseViewsLimit(body.viewsLimit);
        if (viewsLimit === undefined) {
            return res.status(400).json({ status: "Error", message: VIEWS_LIMIT_ERROR });
        }

        const result = await createMessageService({ ...body, viewsLimit });

        return res.json({ message: serializeMessage(result.message), messages: "Mensaje creado correctamente", link: result.link, qrUrl: result.qrUrl });
    } catch (error) {
        console.error("Error al crear el mensaje:", error);
        return res.status(500).json({ error: "Error interno del servidor" });
    }
};

export async function generarQRConTexto(link: string, texto?: string | null): Promise<string> {
  try {
  const { createCanvas, registerFont } = await import("canvas");
  registerFont(fontPath, { family: "StoryScript" });
  const canvasSize = 300;
  const canvas = createCanvas(canvasSize, canvasSize);
  const ctx = canvas.getContext("2d");

  // Fondo blanco
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  // Dibujar texto detrás del QR
  if (texto && texto.trim().length > 0) {
    const padding = 5;

    // Fuente más gruesa
    ctx.font = "bold 36px StoryScript";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const textMetrics = ctx.measureText(texto.trim());
    const textWidth = textMetrics.width;
    const textHeight = 36; // aproximado

    // Rectángulo blanco con padding detrás del texto
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(
      canvasSize / 2 - textWidth / 2 - padding,
      canvasSize / 2 - textHeight / 2 - padding,
      textWidth + padding * 2,
      textHeight + padding * 2
    );

    // Degradado dorado para el texto
    const gradient = ctx.createLinearGradient(0, 0, canvasSize, 0);
    gradient.addColorStop(0, "#FFD700");
    gradient.addColorStop(0.5, "#FFA500");
    gradient.addColorStop(1, "#FFD700");

    ctx.fillStyle = gradient;
    ctx.fillText(texto.trim(), canvasSize / 2, canvasSize / 2);

    // Contorno opcional
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#000000";
    ctx.strokeText(texto.trim(), canvasSize / 2, canvasSize / 2);
  }

  // Generar QR y dibujarlo encima del texto
  await QRCode.toCanvas(canvas, link, {
    margin: 1,
    color: { dark: "#000000", light: "#ffffff" } // el light sigue siendo blanco
  });

  return canvas.toDataURL();
  } catch (error) {
    console.warn("No se pudo cargar canvas. Generando QR basico:", (error as Error).message);
    return QRCode.toDataURL(link, {
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" }
    });
  }
}


// Controlador para actualizar mensaje
export const updateMessage = async (req: Request<IdParams, unknown, UpdateMessageBody>, res: Response) => {
    const { id } = req.params;
    const { title, expiresAt, status, password, link_song, startDate, compartido, theme } = req.body;

    try {
        // Validar campos obligatorios (password es opcional y el límite de vistas vacío = sin límite)
        if (!title || !expiresAt || status === undefined || status === null || status === '') {
            return res.status(400).json({ error: "title, expiresAt y status son obligatorios" });
        }

        const viewsLimit = parseViewsLimit(req.body.viewsLimit);
        if (viewsLimit === undefined) {
            return res.status(400).json({ error: VIEWS_LIMIT_ERROR });
        }

        if (!isSafeSongLink(link_song)) {
            return res.status(400).json({ error: "link_song debe ser un enlace embed de YouTube (https://www.youtube.com/embed/...)" });
        }

        if (!isValidTheme(theme)) {
            return res.status(400).json({ error: THEME_ERROR });
        }
        // Sin theme en el cuerpo (clientes antiguos) se conserva el tema guardado.
        const nuevoTema = themeOrNull(theme);

        let query: string;
        let values: unknown[];

        if (password && password.trim() !== "") {
            // 👉 Si viene password, lo incluimos
            const hashedPassword = await bcryptjs.hash(password, 10);

            query = `
                UPDATE goldenmessages.messages 
                SET title = $1, 
                    max_views = CASE WHEN $11::boolean THEN $2::int ELSE max_views END,
                    expires_at = $3, 
                    estado = $4,
                    password = $5,
                    link_song = $6,
                    start_date = $7,
                    compartido = $8,
                    theme = COALESCE($10, theme),
                    updated_at = NOW()
                WHERE id = $9
                RETURNING *;
            `;
            values = [title, viewsLimit, expiresAt, status, hashedPassword, link_song, startDate, compartido, id, nuevoTema, req.body.viewsLimit !== undefined];
        } else {
            // 👉 Si no viene password, no lo actualizamos
            query = `
                UPDATE goldenmessages.messages 
                SET title = $1, 
                    max_views = CASE WHEN $10::boolean THEN $2::int ELSE max_views END,
                    expires_at = $3, 
                    estado = $4,
                    link_song = $5,
                    start_date = $6,
                    compartido = $7,
                    theme = COALESCE($9, theme),
                    updated_at = NOW()
                WHERE id = $8
                RETURNING *;
            `;
            values = [title, viewsLimit, expiresAt, status, link_song, startDate, compartido, id, nuevoTema, req.body.viewsLimit !== undefined];
        }

        const result = await pool.query<MessageRow>(query, values);

        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Mensaje no encontrado" });
        }

        return res.status(200).json({
            success: true,
            message: "Mensaje actualizado correctamente",
            data: serializeMessage(result.rows[0]),
        });
    } catch (error) {
        console.error("Error al actualizar mensaje:", error);
        return res.status(500).json({ error: "Error interno del servidor" });
    }
};


// Obtener todos los mensajes
// Obtener todos los mensajes (simples o completos con detalles)
export const getAllMessages = async (req: Request<object, unknown, MessagesFilterBody>, res: Response) => {
    try {
        const { idUsuario, messageCompleto, estado, startDate, endDate, usuario } = req.body;

        const filtro = validateMessageFilters({ estado, startDate, endDate, usuario });
        if (!filtro.ok) {
            return res.status(400).json({ success: false, error: filtro.errors.join('. ') });
        }

        // Validamos que el ID esté presente
        if (!idUsuario) {
            return res.status(400).json({ error: "El idUsuario es obligatorio" });
        }

        // Traemos mensajes base
        const query = `
            SELECT id, title, estado, compartido, created_at, link_song, theme
            FROM goldenmessages.messages
            WHERE user_id = $1
               OR (compartido = true AND estado = true)
            ORDER BY created_at DESC
        `;
        type MessageSummary = Pick<MessageRow, 'id' | 'title' | 'estado' | 'compartido' | 'created_at' | 'link_song' | 'theme'>;
        const result = await pool.query<MessageSummary>(query, [idUsuario]);
        let messages: (MessageSummary & { details?: MessageDetailRow[] })[] = result.rows;

        // Si piden mensajes completos → anexar detalles de cada uno
        if (messageCompleto) {
            const mensajesConDetalles = [];
            for (const msg of messages) {
                const { rows: detalles } = await pool.query<MessageDetailRow>(
                    "SELECT * FROM goldenmessages.message_details WHERE message_id = $1 ORDER BY priority",
                    [msg.id]
                );
                mensajesConDetalles.push({
                    ...msg,
                    details: detalles
                });
            }
            messages = mensajesConDetalles;
        }

        return res.json({ success: true, messages });
    } catch (error) {
        console.error('Error al obtener los mensajes:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};




// Obtener un mensaje por ID
export const getMessageById = async (req: Request<IdParams>, res: Response) => {
    try {
        const { id } = req.params;

        const result = await pool.query<MessageRow>(
            'SELECT * FROM goldenmessages.messages WHERE id = $1 LIMIT 1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Mensaje no encontrado' });
        }

        res.json({ message: serializeMessage(result.rows[0]) });
    } catch (error) {
        console.error('Error al obtener el mensaje:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};


// Obtener los detalles del mensaje por ID
export const getMessageDetailsById = async (req: Request<IdParams>, res: Response) => {
    try {
        const { id } = req.params;

        const result = await pool.query<MessageDetailRow>(
            'SELECT * FROM goldenmessages.message_details WHERE message_id = $1 order by priority',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(200).json({ message: null });  // <-- Devolvemos vacío, no error
        }


        res.json({ message: result.rows });
    } catch (error) {
        console.error('Error al obtener los detalles del mensaje:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};



// ─── Vista pública: acceso y conteo de vistas ──────────────────────────────
// Abrir la página (GET/POST /message/:hash) solo comprueba si el mensaje se puede
// ver y devuelve su portada (título, tema, banner, vistas restantes). La vista se
// cuenta al abrir los detalles (POST /message/:hash/abrir), que es lo único que
// devuelve las partes del mensaje.

type AccesoMensaje =
    | { ok: true; message: MessageRow; user: MessageOwnerContact | undefined; accesoConPassword: boolean }
    | { ok: false; status: number; body: Record<string, unknown> };

// Comprueba si el mensaje se puede ver. Cuando se bloquea el acceso se avisa al
// creador si `notificarBloqueo` (al abrir la página), para no avisar dos veces.
const evaluarAccesoMensaje = async (
    hash: string,
    password: string | null | undefined,
    notificarBloqueo: boolean,
    client?: PoolClient
): Promise<AccesoMensaje> => {
    const message = await getMessageByHash(hash, client);

    // Si no existe el mensaje, no tenemos email → no notificamos
    if (!message) {
        return { ok: false, status: 404, body: { success: false, error: "Mensaje no encontrado" } };
    }

    const { rows: datesUsers } = await (client ?? pool).query<MessageOwnerContact>(
        "SELECT name, last_name, email FROM goldenmessages.users WHERE id = $1",
        [message.user_id]
    );
    const user = datesUsers[0];

    const bloquear = (status: number, body: Record<string, unknown>): AccesoMensaje => {
        if (notificarBloqueo) notifyMessageView(user, message);
        return { ok: false, status, body };
    };

    // Mensaje desactivado por su creador
    if (message.estado === false) {
        return bloquear(403, {
            success: false,
            error: "Lamentablemente, el usuario ha desactivado este mensaje y no está disponible en este momento.",
            disponible: false
        });
    }

    // Disponibilidad futura (fecha de inicio en hora de Colombia)
    if (message.start_date) {
        const startDate = new Date(
            new Date(
                message.start_date instanceof Date
                    ? message.start_date.toISOString()
                    : message.start_date.replace(" ", "T") + "Z"
            ).toLocaleString("en-US", { timeZone: "America/Bogota" })
        );
        const ahoraColombia = new Date(
            new Date().toLocaleString("en-US", { timeZone: "America/Bogota" })
        ).getTime();

        if (ahoraColombia < startDate.getTime()) {
            const options: Intl.DateTimeFormatOptions = {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                timeZone: 'America/Bogota'
            };
            return bloquear(403, {
                success: false,
                error: "El mensaje aún no está disponible",
                disponible_en: startDate.toISOString(),
                disponible_en_local: startDate.toLocaleString('es-CO', options)
            });
        }
    }

    // Expirado o sin vistas: solo se puede ver con la contraseña del mensaje,
    // y entonces no consume vistas.
    if (isMessageExpired(message) || vistasAgotadas(message)) {
        if (!message.password) {
            return bloquear(403, { success: false, error: "Este mensaje ya no está disponible" });
        }
        const result = await handlePasswordAccess(password, message);
        if (!result.success) {
            const { status, ...body } = result;
            return bloquear(status, body);
        }
        return { ok: true, message, user, accesoConPassword: true };
    }

    return { ok: true, message, user, accesoConPassword: false };
};

// 📌 Abrir la página del mensaje: comprueba el acceso sin contar la vista.
export const getMessage = async (req: Request<IdParams, unknown, { password?: string } | undefined>, res: Response) => {
    try {
        const id = decodeURIComponent(req.params.id);
        const password = req.method === "POST" ? req.body?.password : null;

        if (!id) {
            return res.status(400).json({ success: false, error: "ID de mensaje no proporcionado" });
        }

        const acceso = await evaluarAccesoMensaje(id, password, true);
        if (!acceso.ok) {
            return res.status(acceso.status).json(acceso.body);
        }
        const { message } = acceso;

        const { rows: [banerUser] } = await pool.query<PublicBanner>(
        `SELECT username_public, instagram_link, facebook_link,
                banner_bg1, banner_bg2, banner_text1, banner_text2
        FROM goldenmessages.users
        WHERE id = $1 AND username_public_share = true`,
        [message.user_id]
        );
        const reactions = await getReactionSummary(message.id, getViewerHash(req));

        // Las partes (messagedetails) no se envían aquí: llegan al abrir el mensaje.
        return res.json({
            success: true,
            content: { message: serializeMessage(message), banerUser, reactions },
            vistasRestantes: vistasRestantes(message),
            redirect: "/viewsmessage"
        });

    } catch (error) {
        console.error("💥 [ERROR] Ocurrió un error en getMessage():", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

// 📌 Abrir los detalles del mensaje: aquí se cuenta la vista y se entregan las partes.
export const openMessage = async (req: Request<IdParams, unknown, { password?: string } | undefined>, res: Response) => {
    try {
        const id = decodeURIComponent(req.params.id);

        if (!id) {
            return res.status(400).json({ success: false, error: "ID de mensaje no proporcionado" });
        }

        const resultado = await enTransaccion(async (client) => {
            const acceso = await evaluarAccesoMensaje(id, req.body?.password, false, client);
            if (!acceso.ok) return acceso;

            const { message, user, accesoConPassword } = acceso;
            if (!accesoConPassword) {
                await client.query(
                    'UPDATE goldenmessages.messages SET views_count = views_count + 1 WHERE id = $1',
                    [message.id]
                );
                message.views_count++;
            }
            await client.query(
                `INSERT INTO goldenmessages.message_views (message_id, ip_address, user_agent, viewed_at)
                 VALUES ($1, $2, $3, NOW())`,
                [message.id, getClientIp(req), req.get('user-agent') || null]
            );
            const { rows: messagedetails } = await client.query<MessageDetailRow>(
                'SELECT * FROM goldenmessages.message_details WHERE message_id = $1',
                [message.id]
            );
            return { ok: true as const, message, user, messagedetails };
        });
        if (!resultado.ok) return res.status(resultado.status).json(resultado.body);

        notifyMessageView(resultado.user, resultado.message);
        return res.json({
            success: true,
            messagedetails: resultado.messagedetails,
            vistasRestantes: vistasRestantes(resultado.message)
        });
    } catch (error) {
        console.error("💥 [ERROR] Ocurrió un error en openMessage():", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

// Reacciones públicas del mensaje
export const getMessageReactions = async (req: Request<IdParams>, res: Response) => {
    try {
        const id = decodeURIComponent(req.params.id);

        if (!id) {
            return res.status(400).json({ success: false, error: "ID de mensaje no proporcionado" });
        }

        const message = await getMessageByHash(id);
        if (!message) {
            return res.status(404).json({ success: false, error: "Mensaje no encontrado" });
        }

        const reactions = await getReactionSummary(message.id, getViewerHash(req));

        return res.json({ success: true, reactions });
    } catch (error) {
        console.error("Error al obtener reacciones:", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

/** Una reacción tal como la ve el creador del mensaje (sin IP, navegador ni hash). */
export interface OwnerReaction {
    id: number;
    reactionType: ReactionType;
    viewerName: string | null;
    comment: string | null;
    createdAt: Date;
    updatedAt: Date;
}

// 🔹 Reacciones y comentarios recibidos, para el panel del creador del mensaje.
// La ruta ya comprueba que quien pide es el dueño (o admin); aquí el id es el numérico del mensaje.
export const getOwnerMessageReactions = async (req: Request<IdParams>, res: Response) => {
    try {
        const messageId = Number(req.params.id);
        const { rows } = await pool.query<OwnerReaction>(
            `SELECT id,
                    reaction_type AS "reactionType",
                    viewer_name AS "viewerName",
                    comment,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
             FROM goldenmessages.message_reactions
             WHERE message_id = $1
             ORDER BY updated_at DESC, id DESC`,
            [messageId]
        );

        const counts: Record<ReactionType, number> = { like: 0, love: 0, smile: 0, clap: 0, star: 0 };
        for (const row of rows) {
            if (isReactionType(row.reactionType)) {
                counts[row.reactionType] += 1;
            }
        }

        return res.json({
            success: true,
            total: rows.length,
            totalComments: rows.filter((row) => row.comment).length,
            counts,
            reactions: rows
        });
    } catch (error) {
        console.error("Error al obtener las reacciones del mensaje:", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

export const saveMessageReaction = async (req: Request<IdParams, unknown, ReactionBody>, res: Response) => {
    try {
        const id = decodeURIComponent(req.params.id);
        const { reactionType, viewerName, comment } = req.body;

        if (!id) {
            return res.status(400).json({ success: false, error: "ID de mensaje no proporcionado" });
        }

        const validation = validateReactionPayload({ reactionType, comment: typeof comment === "string" ? comment : null });
        if (!validation.ok) {
            return res.status(400).json({ success: false, error: validation.errors.join('. ') });
        }

        if (!isReactionType(reactionType)) {
            return res.status(400).json({ success: false, error: "Reaccion no valida" });
        }

        const message = await getMessageByHash(id);
        if (!message) {
            return res.status(404).json({ success: false, error: "Mensaje no encontrado" });
        }

        const ipAddress = getClientIp(req);
        const userAgent = req.get("user-agent") || null;
        const viewerHash = getViewerHash(req);
        const cleanViewerName = typeof viewerName === "string" && viewerName.trim()
            ? viewerName.trim().slice(0, 120)
            : null;
        const cleanComment = typeof comment === "string" && comment.trim()
            ? comment.trim().slice(0, 1000)
            : null;

        await pool.query(
            `INSERT INTO goldenmessages.message_reactions
             (message_id, reaction_type, viewer_name, comment, ip_address, user_agent, viewer_hash, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
             ON CONFLICT (message_id, viewer_hash)
             DO UPDATE SET
                reaction_type = EXCLUDED.reaction_type,
                viewer_name = EXCLUDED.viewer_name,
                comment = EXCLUDED.comment,
                ip_address = EXCLUDED.ip_address,
                user_agent = EXCLUDED.user_agent,
                updated_at = NOW()`,
            [message.id, reactionType, cleanViewerName, cleanComment, ipAddress, userAgent, viewerHash]
        );

        const reactions = await getReactionSummary(message.id, viewerHash);

        return res.status(201).json({
            success: true,
            message: "Reaccion guardada correctamente",
            reactions
        });
    } catch (error) {
        console.error("Error al guardar reaccion:", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

export const deleteMessageReaction = async (req: Request<IdParams>, res: Response) => {
    try {
        const id = decodeURIComponent(req.params.id);

        if (!id) {
            return res.status(400).json({ success: false, error: "ID de mensaje no proporcionado" });
        }

        const message = await getMessageByHash(id);
        if (!message) {
            return res.status(404).json({ success: false, error: "Mensaje no encontrado" });
        }

        const viewerHash = getViewerHash(req);

        await pool.query(
            `DELETE FROM goldenmessages.message_reactions
             WHERE message_id = $1 AND viewer_hash = $2`,
            [message.id, viewerHash]
        );

        const reactions = await getReactionSummary(message.id, viewerHash);

        return res.json({
            success: true,
            message: "Reaccion eliminada correctamente",
            reactions
        });
    } catch (error) {
        console.error("Error al eliminar reaccion:", error);
        return res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
};

// Valida la contraseña de un mensaje expirado o sin vistas.
const handlePasswordAccess = async (
    password: string | null | undefined,
    message: MessageRow
): Promise<PasswordAccessResult> => {
    if (!password) {
        return { success: false, status: 403, requierePassword: true, error: "Este mensaje alcanzó el máximo de vistas, ingresa la contraseña para verlo" };
    }

    const isMatch = await bcryptjs.compare(password, message.password ?? "");
    if (!isMatch) {
        return { success: false, status: 401, error: "Contraseña incorrecta" };
    }

    return { success: true };
};
export const saveMessageDetails = async (req: Request<object, unknown, { message_id?: number | string; details?: MessageDetailInput[] }>, res: Response) => {
    try {
        const { message_id, details } = req.body;


        if (!message_id || !details || !Array.isArray(details) || details.length === 0) {
            return res.status(400).json({ success: false, message: "Faltan los detalles o el ID del mensaje" });
        }

        if (details.some((det) => !isValidAnimation(det?.animation))) {
            return res.status(400).json({ success: false, message: ANIMATION_ERROR });
        }

        // Insertar cada detalle en la base de datos
        const inserts = details.map(async (det) => {
            const query = `
                INSERT INTO goldenmessages.message_details (
                    message_id, detail, position, priority,
                    display_time, font_size, font_family,
                    background_color, background_color2, text_color, text_color2, animation, created_at
                )
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
                RETURNING id
            `;

            const values = [
                message_id,
                det.detail,
                det.position,
                det.priority,
                det.display_time,
                det.font_size,
                det.font_family,
                det.background_color,
                det.background_color2,
                det.text_color,
                det.text_color2,
                animationOrNull(det.animation)
            ];

            const result = await pool.query<Pick<MessageDetailRow, 'id'>>(query, values);
            return result.rows[0];
        });

        const results = await Promise.all(inserts);

        res.status(201).json({
            success: true,
            message: "Detalles guardados correctamente",
            data: results
        });

    } catch (error) {
        console.error("Error al guardar detalles:", error);
        res.status(500).json({ success: false, message: "Error interno del servidor" });
    }
};


export const updateDetails = async (req: Request<{ messageId: string }, unknown, { details?: MessageDetailInput[] }>, res: Response) => {
    const { messageId } = req.params;
    const { details } = req.body;


    if (!Array.isArray(details)) {
        return res.status(400).json({ message: "details debe ser un arreglo" });
    }

    if (details.some((d) => !isValidAnimation(d?.animation))) {
        return res.status(400).json({ message: ANIMATION_ERROR });
    }

    try {
        // Primero, eliminamos los detalles existentes que ya no están en el array
        const existingDetails = await pool.query<Pick<MessageDetailRow, 'id'>>(
            "SELECT id FROM goldenmessages.message_details WHERE message_id = $1",
            [messageId]
        );

        const incomingIds = details.filter(d => d.id).map(d => parseInt(String(d.id), 10));
        const idsDelMensaje = new Set(existingDetails.rows.map(row => row.id));

        // Un id que no pertenece a este mensaje sería un detalle de otro usuario (IDOR).
        if (incomingIds.some(id => !idsDelMensaje.has(id))) {
            return res.status(403).json({ message: "Uno o más detalles no pertenecen a este mensaje" });
        }
        const idsToDelete = existingDetails.rows
            .filter(row => !incomingIds.includes(row.id))
            .map(row => row.id);

        if (idsToDelete.length > 0) {
            await pool.query(
                `DELETE FROM goldenmessages.message_details WHERE id = ANY($1::int[])`,
                [idsToDelete]
            );
        }

        // Ahora actualizamos o insertamos los detalles nuevos
        for (const d of details) {
            if (d.id) {
                // Actualizamos los existentes
                await pool.query(
                    `UPDATE goldenmessages.message_details 
                     SET detail = $1, position = $2, priority = $3, display_time = $4,
                         font_size = $5, font_family = $6, background_color = $7, background_color2 = $8, text_color = $9 , text_color2 = $10,
                         animation = $13
                     WHERE id = $11 AND message_id = $12`,
                    [
                        d.detail,
                        d.position,
                        d.priority,
                        d.display_time,
                        d.font_size,
                        d.font_family,
                        d.background_color,
                        d.background_color2,
                        d.text_color,
                        d.text_color2,
                        d.id,
                        messageId,
                        animationOrNull(d.animation)
                    ]
                );
            } else {
                // Insertamos nuevos
                await pool.query(
                    `INSERT INTO goldenmessages.message_details 
                     (message_id, detail, position, priority, display_time, font_size, font_family, background_color, background_color2, text_color, text_color2, animation)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, $10, $11, $12)`,
                    [
                        messageId,
                        d.detail,
                        d.position,
                        d.priority,
                        d.display_time,
                        d.font_size,
                        d.font_family,
                        d.background_color,
                        d.background_color2,
                        d.text_color,
                        d.text_color2,
                        animationOrNull(d.animation)
                    ]
                );
            }
        }

        res.status(200).json({ message: "Detalles actualizados correctamente" });
    } catch (error) {
        console.error("Error al actualizar detalles:", error);
        res.status(500).json({ message: "Error interno del servidor" });
    }
};


// Compartir un mensaje con una lista de amigos
export const shareMessageWithFriends = async (req: Request<IdParams, unknown, { recipientIds?: (number | string)[] }>, res: Response) => {
    try {
        const { id } = req.params; // id del mensaje
        const { recipientIds } = req.body; // array de ids de usuario
 
        if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
            return res.status(400).json({ error: "Debes indicar al menos un destinatario" });
        }
 
        const inserts = recipientIds.map((recipientId) =>
            pool.query(
                `INSERT INTO goldenmessages.message_recipients (message_id, recipient_id)
                 VALUES ($1, $2)
                 ON CONFLICT (message_id, recipient_id) DO NOTHING`,
                [id, recipientId]
            )
        );
 
        await Promise.all(inserts);
 
        res.json({ status: "ok", message: "Mensaje compartido con tus amigos" });
    } catch (error) {
        console.error("Error al compartir mensaje con amigos:", error);
        res.status(500).json({ error: "Error interno del servidor" });
    }
};
 
// Mensajes que mis amigos me compartieron directamente
export const getMessagesSharedWithMe = async (req: Request<{ userId: string }>, res: Response) => {
    try {
        const { userId } = req.params;
 
        const { rows } = await pool.query(
            `SELECT m.id, m.title, m.estado, m.link, m.qr_code, m.created_at,
                    u.username_public AS compartido_por
             FROM goldenmessages.message_recipients mr
             JOIN goldenmessages.messages m ON m.id = mr.message_id
             JOIN goldenmessages.users u ON u.id = m.user_id
             WHERE mr.recipient_id = $1
             ORDER BY mr.created_at DESC`,
            [userId]
        );
 
        res.json({ messages: rows });
    } catch (error) {
        console.error("Error al obtener mensajes compartidos conmigo:", error);
        res.status(500).json({ error: "Error interno del servidor" });
    }
};