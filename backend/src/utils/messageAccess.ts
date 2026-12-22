import type { MessageRow } from '../types/db.ts';

// Las fechas de un mensaje se eligen y se guardan como hora de Colombia, sin zona
// (columnas TIMESTAMP). Colombia no cambia de hora: siempre es UTC-5.
const DESFASE_COLOMBIA_MS = 5 * 60 * 60 * 1000;

/**
 * Instante real de una fecha guardada en hora de Colombia, sea cual sea la zona
 * horaria del servidor. null si no hay fecha o no es válida.
 */
export function instanteColombia(valor: Date | string | null | undefined): Date | null {
  if (!valor) return null;
  // Un texto con zona explícita ya es un instante.
  if (typeof valor === 'string' && /(z|[+-]\d{2}:?\d{2})$/i.test(valor)) {
    const instante = new Date(valor);
    return Number.isNaN(instante.getTime()) ? null : instante;
  }
  // pg convierte TIMESTAMP con la zona del servidor: los getters locales devuelven
  // la hora tal como se guardó.
  const local = valor instanceof Date ? valor : new Date(valor.replace(' ', 'T'));
  if (Number.isNaN(local.getTime())) return null;
  return new Date(Date.UTC(
    local.getFullYear(), local.getMonth(), local.getDate(),
    local.getHours(), local.getMinutes(), local.getSeconds()
  ) + DESFASE_COLOMBIA_MS);
}

export function isMessageExpired(message: Pick<MessageRow, 'expires_at'> | null | undefined): boolean {
  const expira = instanteColombia(message?.expires_at);
  return expira !== null && expira.getTime() <= Date.now();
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
