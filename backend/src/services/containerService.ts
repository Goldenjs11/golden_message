// Contenedores de mensajes: un solo enlace y QR que agrupa varios mensajes.
// El contenedor no cambia las reglas de cada mensaje (vistas, fechas, contraseña):
// solo los lista. Al abrir uno, la vista del mensaje aplica sus propias reglas.
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import pool from '../config/db.ts';
import type { PoolClient } from 'pg';
import type { ContainerRow, MessageRow, PublicBanner } from '../types/db.ts';
import type { CleanContainer } from '../validators/validators.ts';

/** Contenedor con sus mensajes en orden, para el panel de su dueño. */
export interface ContainerWithItems extends ContainerRow {
  message_ids: number[];
}

/** Mensaje tal como se lista en la vista pública del contenedor. */
export interface PublicContainerMessage {
  title: string;
  theme: MessageRow['theme'];
  hash_link_id: string;
}

export interface PublicContainer {
  title: string;
  description: string | null;
  messages: PublicContainerMessage[];
  banerUser: PublicBanner | undefined;
}

export class ContainerError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** URL pública del contenedor: <APP_URL>/contenedor?id=<hash>. */
function construirEnlace(hash: string): string {
  const url = new URL('contenedor', process.env.APP_URL);
  if (!['https:', 'http:'].includes(url.protocol)) {
    throw new Error('APP_URL debe usar HTTP o HTTPS');
  }
  url.searchParams.set('id', hash);
  return url.href;
}

/** Comprueba que todos los mensajes existan y sean de `ownerId`. */
async function comprobarMensajesDelDueno(client: PoolClient, ownerId: number, messageIds: number[]): Promise<void> {
  const { rows } = await client.query<{ id: number }>(
    'SELECT id FROM goldenmessages.messages WHERE user_id = $1 AND id = ANY($2::int[])',
    [ownerId, messageIds]
  );
  if (rows.length !== messageIds.length) {
    throw new ContainerError(400, 'Solo puedes agregar mensajes que hayas creado tú');
  }
}

async function guardarItems(client: PoolClient, containerId: number, messageIds: number[]): Promise<void> {
  await client.query('DELETE FROM goldenmessages.message_container_items WHERE container_id = $1', [containerId]);
  await client.query(
    `INSERT INTO goldenmessages.message_container_items (container_id, message_id, position)
     SELECT $1, ids.message_id, ids.position
     FROM unnest($2::int[]) WITH ORDINALITY AS ids(message_id, position)`,
    [containerId, messageIds]
  );
}

async function enTransaccion<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function idsDeMensajes(containerIds: number[]): Promise<Map<number, number[]>> {
  const mapa = new Map<number, number[]>(containerIds.map((id) => [id, []]));
  if (containerIds.length === 0) return mapa;

  const { rows } = await pool.query<{ container_id: number; message_id: number }>(
    `SELECT container_id, message_id
     FROM goldenmessages.message_container_items
     WHERE container_id = ANY($1::int[])
     ORDER BY container_id, position`,
    [containerIds]
  );
  for (const row of rows) {
    mapa.get(row.container_id)?.push(row.message_id);
  }
  return mapa;
}

export async function listContainers(userId: number): Promise<ContainerWithItems[]> {
  const { rows } = await pool.query<ContainerRow>(
    'SELECT * FROM goldenmessages.message_containers WHERE user_id = $1 ORDER BY created_at DESC, id DESC',
    [userId]
  );
  const items = await idsDeMensajes(rows.map((c) => c.id));
  return rows.map((c) => ({ ...c, message_ids: items.get(c.id) ?? [] }));
}

/** Mensajes propios que se pueden meter en un contenedor. */
export async function listOwnMessages(userId: number): Promise<Pick<MessageRow, 'id' | 'title' | 'estado' | 'theme' | 'created_at'>[]> {
  const { rows } = await pool.query<Pick<MessageRow, 'id' | 'title' | 'estado' | 'theme' | 'created_at'>>(
    `SELECT id, title, estado, theme, created_at
     FROM goldenmessages.messages
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );
  return rows;
}

export async function createContainer(ownerId: number, datos: CleanContainer): Promise<ContainerWithItems> {
  const hash = crypto.randomBytes(18).toString('base64url');
  const link = construirEnlace(hash);
  const qr = await QRCode.toDataURL(link, { margin: 1, color: { dark: '#000000', light: '#ffffff' } });

  return enTransaccion(async (client) => {
    await comprobarMensajesDelDueno(client, ownerId, datos.messageIds);
    const { rows } = await client.query<ContainerRow>(
      `INSERT INTO goldenmessages.message_containers (user_id, title, description, estado, hash_link_id, link, qr_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [ownerId, datos.title, datos.description, datos.estado, hash, link, qr]
    );
    await guardarItems(client, rows[0].id, datos.messageIds);
    return { ...rows[0], message_ids: datos.messageIds };
  });
}

/** Devuelve el contenedor si `userId` puede gestionarlo (dueño o administrador). */
async function obtenerGestionable(client: PoolClient, containerId: number, userId: number, esAdmin: boolean): Promise<ContainerRow> {
  const { rows } = await client.query<ContainerRow>(
    'SELECT * FROM goldenmessages.message_containers WHERE id = $1 FOR UPDATE',
    [containerId]
  );
  const container = rows[0];
  if (!container) {
    throw new ContainerError(404, 'Contenedor no encontrado');
  }
  if (!esAdmin && container.user_id !== userId) {
    throw new ContainerError(403, 'No tienes permiso sobre este contenedor');
  }
  return container;
}

export async function updateContainer(containerId: number, userId: number, esAdmin: boolean, datos: CleanContainer): Promise<ContainerWithItems> {
  return enTransaccion(async (client) => {
    const actual = await obtenerGestionable(client, containerId, userId, esAdmin);
    // Los mensajes deben ser del dueño del contenedor (también si edita un administrador).
    await comprobarMensajesDelDueno(client, actual.user_id, datos.messageIds);
    const { rows } = await client.query<ContainerRow>(
      `UPDATE goldenmessages.message_containers
       SET title = $1, description = $2, estado = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [datos.title, datos.description, datos.estado, containerId]
    );
    await guardarItems(client, containerId, datos.messageIds);
    return { ...rows[0], message_ids: datos.messageIds };
  });
}

export async function deleteContainer(containerId: number, userId: number, esAdmin: boolean): Promise<void> {
  await enTransaccion(async (client) => {
    await obtenerGestionable(client, containerId, userId, esAdmin);
    await client.query('DELETE FROM goldenmessages.message_containers WHERE id = $1', [containerId]);
  });
}

/**
 * Vista pública por hash. No consume vistas de ningún mensaje: solo lista los
 * mensajes activos con el hash de su enlace, en el orden elegido.
 */
export async function getPublicContainer(hash: string): Promise<PublicContainer> {
  const { rows } = await pool.query<ContainerRow>(
    'SELECT * FROM goldenmessages.message_containers WHERE hash_link_id = $1',
    [hash]
  );
  const container = rows[0];
  if (!container) {
    throw new ContainerError(404, 'Contenedor no encontrado');
  }
  if (!container.estado) {
    throw new ContainerError(403, 'El creador ha desactivado este contenedor y no está disponible en este momento.');
  }

  const { rows: messages } = await pool.query<PublicContainerMessage>(
    `SELECT m.title, m.theme, m.hash_link_id
     FROM goldenmessages.message_container_items i
     JOIN goldenmessages.messages m ON m.id = i.message_id
     WHERE i.container_id = $1 AND m.estado = true AND m.hash_link_id IS NOT NULL
     ORDER BY i.position`,
    [container.id]
  );

  const { rows: [banerUser] } = await pool.query<PublicBanner>(
    `SELECT username_public, instagram_link, facebook_link,
            banner_bg1, banner_bg2, banner_text1, banner_text2
     FROM goldenmessages.users
     WHERE id = $1 AND username_public_share = true`,
    [container.user_id]
  );

  return { title: container.title, description: container.description, messages, banerUser };
}
