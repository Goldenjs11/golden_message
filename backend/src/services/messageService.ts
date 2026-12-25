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
  // El enlace usa el ID. Reservarlo permite guardar el mensaje completo en un solo INSERT.
  const { rows: [reserva] } = await pool.query<{ id: number }>(
    "SELECT nextval(pg_get_serial_sequence('goldenmessages.messages', 'id'))::int AS id"
  );
  const hashedLink = await bcryptjs.hash(String(reserva.id), 10);
  urlMensaje.searchParams.set('id_messagge', hashedLink);
  const link = urlMensaje.href;
  const qrBase64 = await generarQr(link, nameQr);
  const hashedPassword = password ? await bcryptjs.hash(password, 10) : null;

  const { rows: [message] } = await pool.query<MessageRow>(
    `INSERT INTO goldenmessages.messages
       (id, title, max_views, expires_at, user_id, estado, password, link_song,
        compartido, start_date, theme, link, qr_code, hash_link_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING *`,
    [reserva.id, title, viewsLimit, expiresAt || null, user_id, status, hashedPassword,
      link_song || null, compartido, startDate || null, themeOrNull(theme), link, qrBase64, hashedLink]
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
