import type { MessageRow } from '../types/db.ts';

export function isMessageExpired(message: Pick<MessageRow, 'expires_at'> | null | undefined): boolean {
  if (!message || !message.expires_at) {
    return false;
  }

  const expiresAt = new Date(message.expires_at);
  if (Number.isNaN(expiresAt.getTime())) {
    return false;
  }

  return expiresAt.getTime() <= Date.now();
}

type MensajeConVistas = Pick<MessageRow, 'max_views' | 'views_count'>;

/** Vistas que quedan, o null si el mensaje no tiene límite (max_views NULL: se puede ver las veces que se quiera). */
export function vistasRestantes(message: MensajeConVistas): number | null {
  if (message.max_views === null || message.max_views === undefined) return null;
  return Math.max(message.max_views - message.views_count, 0);
}

export function vistasAgotadas(message: MensajeConVistas): boolean {
  return vistasRestantes(message) === 0;
}
