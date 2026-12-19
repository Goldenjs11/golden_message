import pool from '../config/db.ts';
import bcryptjs from 'bcryptjs';
import type { MessageRow } from '../types/db.ts';
import { themeOrNull } from '../validators/validators.ts';
import { generarQr } from '../utils/qr.ts';

/** Datos del formulario de creación (req.body). */
export interface CreateMessageInput {
  title: string;
  viewsLimit?: number | string | null;
  expiresAt?: string | null;
  status?: boolean | string | null;
  user_id: number | string;
  password?: string | null;
  link_song?: string | null;
  compartido?: boolean | string | null;
  startDate?: string | null;
  theme?: string | null;
  /** Texto opcional que se dibuja en el centro del QR. */
  nameQr?: string | null;
}

export interface CreateMessageResult {
  message: MessageRow;
  link: string;
  qrUrl: string;
}

export async function createMessageService({ title, viewsLimit, expiresAt, status, user_id, password, link_song, compartido, startDate, theme, nameQr }: CreateMessageInput): Promise<CreateMessageResult> {
  const urlMensaje = new URL('views_message', process.env.APP_URL);
  if (!['https:', 'http:'].includes(urlMensaje.protocol)) {
    throw new Error('APP_URL debe usar HTTP o HTTPS');
  }
  const query = `
    INSERT INTO goldenmessages.messages (title, max_views, expires_at, user_id, estado, password, link_song, compartido, start_date, theme)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *;
  `;

  // Sin contraseña guardamos NULL: así un mensaje sin clave no pide contraseña al agotarse.
  const hashedPassword = password ? await bcryptjs.hash(password, 10) : null;
  const { rows } = await pool.query<MessageRow>(query, [title, viewsLimit, expiresAt || null, user_id, status, hashedPassword, link_song, compartido, startDate, themeOrNull(theme)]);
  const message = rows[0];

  const hashedLink = await bcryptjs.hash(message.id.toString(), 10);
  urlMensaje.searchParams.set('id_messagge', hashedLink);
  const link = urlMensaje.href;

  const qrBase64 = await generarQr(link, nameQr);

  await pool.query(
    `UPDATE goldenmessages.messages SET link = $1, qr_code = $2, hash_link_id = $3 WHERE id = $4`,
    [link, qrBase64, hashedLink, message.id]
  );

  return { message, link, qrUrl: qrBase64 };
}

export async function getMessageStatsService(messageId: number | string): Promise<Pick<MessageRow, 'user_id'> | null> {
  const { rows } = await pool.query<Pick<MessageRow, 'user_id'>>(
    'SELECT user_id FROM goldenmessages.messages WHERE id = $1',
    [messageId]
  );

  return rows[0] || null;
}
