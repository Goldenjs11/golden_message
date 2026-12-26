import type { ValidationResult } from '../types/validation.ts';
import { REACTION_TYPES, MESSAGE_ANIMATIONS, MESSAGE_THEMES } from '../types/db.ts';
import type { MessageAnimation, MessageTheme } from '../types/db.ts';
import { instanteColombia } from '../utils/messageAccess.ts';

export type { ValidationResult };

// Los payloads llegan de req.body: los campos pueden faltar, por eso son opcionales.
export interface RegistrationPayload {
  email?: string;
  user?: string;
  password?: string;
}

export interface LoginPayload {
  username?: string;
  password?: string;
}

export interface MessagePayload {
  title?: string;
  user_id?: number | string;
}

export interface ReactionPayload {
  reactionType?: string;
  comment?: string | null;
}

export interface ProfileUpdatePayload {
  username_public?: string;
  name?: string;
  last_name?: string;
  facebook_link?: string;
  instagram_link?: string;
  username_public_share?: string | boolean;
  [campo: string]: unknown;
}

export interface MessageFiltersPayload {
  estado?: string;
  startDate?: string;
  endDate?: string;
  usuario?: unknown;
}

export function validateRegistration(payload: RegistrationPayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  if (typeof payload.email !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(payload.email.trim())) {
    errors.push('email es obligatorio y debe tener un formato válido');
  }

  if (typeof payload.user !== 'string' || payload.user.trim().length < 3) {
    errors.push('user es obligatorio y debe tener al menos 3 caracteres');
  }

  if (typeof payload.password !== 'string' || payload.password.length < 6) {
    errors.push('password es obligatorio y debe tener al menos 6 caracteres');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

export function validateLogin(payload: LoginPayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  if (typeof payload.username !== 'string' || payload.username.trim().length < 3) {
    errors.push('username es obligatorio');
  }

  if (typeof payload.password !== 'string' || payload.password.length < 6) {
    errors.push('password es obligatorio y debe tener al menos 6 caracteres');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

export function validateMessagePayload(payload: MessagePayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  if (typeof payload.title !== 'string' || payload.title.trim().length < 2) {
    errors.push('title es obligatorio');
  }

  if (!payload.user_id) {
    errors.push('user_id es obligatorio');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

export const VIEWS_LIMIT_ERROR = 'viewsLimit debe ser un número entero mayor que 0, o vacío para no tener límite';

/**
 * Límite de vistas de un mensaje: vacío (o null) significa sin límite y se guarda
 * como NULL; si no, un entero mayor que 0. Devuelve undefined si el valor no es válido.
 */
export function parseViewsLimit(value: unknown): number | null | undefined {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }
  const numero = typeof value === 'string' ? Number(value.trim()) : value;
  return typeof numero === 'number' && Number.isInteger(numero) && numero > 0 && numero <= 2147483647 ? numero : undefined;
}

/** true/false tal cual o como texto (formularios); null si no viene; undefined si no es válido. */
export function parseBooleano(value: unknown): boolean | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

/** Problema de las fechas de un mensaje (ambas opcionales), o null si son correctas. */
export function errorEnFechas(startDate: unknown, expiresAt: unknown): string | null {
  const fechas = [startDate, expiresAt].map((valor) => {
    if (esVacio(valor)) return null;
    return typeof valor === 'string' ? instanteColombia(valor) ?? undefined : undefined;
  });
  if (fechas.includes(undefined)) return 'La fecha de inicio o la de expiración no es válida';
  const [inicio, fin] = fechas;
  return inicio && fin && fin <= inicio ? 'La fecha de expiración debe ser posterior a la de inicio' : null;
}

export function validateReactionPayload(payload: ReactionPayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  const allowed: readonly string[] = REACTION_TYPES;
  if (!payload.reactionType || !allowed.includes(payload.reactionType)) {
    errors.push('reactionType es obligatorio y debe ser uno de like, love, smile, clap o star');
  }

  if (payload.comment && typeof payload.comment === 'string' && payload.comment.trim().length > 1000) {
    errors.push('comment no debe superar 1000 caracteres');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

const CAMPOS_COLOR_PERFIL = ['banner_bg1', 'banner_bg2', 'banner_text1', 'banner_text2'] as const;
const CAMPOS_TEXTO_PERFIL = ['username_public', 'name', 'last_name', 'telefono', 'facebook_link', 'instagram_link', ...CAMPOS_COLOR_PERFIL] as const;

export function validateProfileUpdatePayload(payload: ProfileUpdatePayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  const noTexto = CAMPOS_TEXTO_PERFIL.filter((campo) => !esVacio(payload[campo]) && typeof payload[campo] !== 'string');
  if (noTexto.length > 0) {
    return { ok: false, errors: noTexto.map((campo) => `${campo} debe ser texto`) };
  }

  const profileName = (payload.username_public || '').trim();
  if (!profileName) {
    errors.push('username_public es obligatorio');
  } else if (profileName.length > 80) {
    errors.push('username_public no debe superar 80 caracteres');
  }

  for (const campo of CAMPOS_COLOR_PERFIL) {
    if (!esVacio(payload[campo]) && !/^#[0-9a-f]{6}$/i.test(payload[campo] as string)) {
      errors.push(`${campo} debe ser un color como #9c7a3c`);
    }
  }

  const name = (payload.name || '').trim();
  if (payload.name !== undefined && name.length > 80) {
    errors.push('name no debe superar 80 caracteres');
  }

  const lastName = (payload.last_name || '').trim();
  if (payload.last_name !== undefined && lastName.length > 80) {
    errors.push('last_name no debe superar 80 caracteres');
  }

  const urlPattern = /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/.*)?$/i;
  if (payload.facebook_link && !urlPattern.test(payload.facebook_link.trim())) {
    errors.push('facebook_link debe tener un formato de URL válido');
  }

  if (payload.instagram_link && !urlPattern.test(payload.instagram_link.trim())) {
    errors.push('instagram_link debe tener un formato de URL válido');
  }

  const share = String(payload.username_public_share ?? '');
  if (payload.username_public_share !== undefined && !['true', 'false'].includes(share)) {
    errors.push('username_public_share debe ser true o false');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

export function validateMessageFilters(payload: MessageFiltersPayload | null | undefined): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  const estado = (payload.estado || '').toLowerCase();
  if (estado && !['activo', 'inactivo', 'privado', 'compartido'].includes(estado)) {
    errors.push('estado debe ser activo, inactivo, privado o compartido');
  }

  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (payload.startDate && !datePattern.test(payload.startDate)) {
    errors.push('startDate debe usar formato YYYY-MM-DD');
  }

  if (payload.endDate && !datePattern.test(payload.endDate)) {
    errors.push('endDate debe usar formato YYYY-MM-DD');
  }

  if (payload.startDate && payload.endDate && payload.startDate > payload.endDate) {
    errors.push('startDate no puede ser posterior a endDate');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [] };
}

// link_song se pinta como src de un <iframe> en la vista pública y en el panel.
// Solo aceptamos embeds HTTPS de YouTube: un "javascript:" o un dominio ajeno
// permitiría ejecutar código en el origen de la app (XSS).
const YOUTUBE_EMBED = /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[\w-]{6,20}(\?[\w\-=&%.]*)?$/;

export function isSafeSongLink(value: unknown): boolean {
  if (value === undefined || value === null || value === '') {
    return true;
  }
  return typeof value === 'string' && YOUTUBE_EMBED.test(value.trim());
}

// Apariencia: tema del mensaje y animación de cada detalle. Vacío o ausente
// significa "sin elegir" (se muestra el tema clásico / la máquina de escribir).
function esVacio(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

export function isValidTheme(value: unknown): boolean {
  return esVacio(value) || (typeof value === 'string' && (MESSAGE_THEMES as readonly string[]).includes(value));
}

export function isValidAnimation(value: unknown): boolean {
  return esVacio(value) || (typeof value === 'string' && (MESSAGE_ANIMATIONS as readonly string[]).includes(value));
}

/** Valor que se guarda en la base: null si no se eligió. Llamar solo tras validar. */
export function themeOrNull(value: unknown): MessageTheme | null {
  return esVacio(value) ? null : (value as MessageTheme);
}

export function animationOrNull(value: unknown): MessageAnimation | null {
  return esVacio(value) ? null : (value as MessageAnimation);
}

export const THEME_ERROR = `theme debe ser uno de ${MESSAGE_THEMES.join(', ')}`;
export const ANIMATION_ERROR = `animation debe ser uno de ${MESSAGE_ANIMATIONS.join(', ')}`;

/** Mayor id posible en PostgreSQL (INTEGER): uno mayor haría fallar la consulta. */
export const ID_MAXIMO = 2147483647;

export const CONTAINER_TITLE_MAX = 150;
export const CONTAINER_DESCRIPTION_MAX = 500;
export const CONTAINER_MAX_MESSAGES = 50;

export interface ContainerPayload {
  title?: unknown;
  description?: unknown;
  estado?: unknown;
  theme?: unknown;
  message_ids?: unknown;
}

/** Datos de un contenedor ya validados y limpios. */
export interface CleanContainer {
  title: string;
  description: string | null;
  estado: boolean;
  /** undefined = no se envió (al editar se conserva el tema guardado). */
  theme: MessageTheme | null | undefined;
  messageIds: number[];
}

/**
 * Valida el cuerpo de crear/editar contenedor. message_ids es la lista ordenada
 * de mensajes (sin repetidos, al menos uno). estado ausente = activo.
 */
export function validateContainerPayload(payload: ContainerPayload | null | undefined): ValidationResult & { value?: CleanContainer } {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload inválido'] };
  }

  const errors: string[] = [];
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (title.length < 2) {
    errors.push('title es obligatorio');
  } else if (title.length > CONTAINER_TITLE_MAX) {
    errors.push(`title admite como máximo ${CONTAINER_TITLE_MAX} caracteres`);
  }

  let description: string | null = null;
  if (payload.description !== undefined && payload.description !== null) {
    if (typeof payload.description !== 'string') {
      errors.push('description debe ser texto');
    } else if (payload.description.trim().length > CONTAINER_DESCRIPTION_MAX) {
      errors.push(`description admite como máximo ${CONTAINER_DESCRIPTION_MAX} caracteres`);
    } else {
      description = payload.description.trim() || null;
    }
  }

  let estado = true;
  if (payload.estado !== undefined) {
    if (typeof payload.estado !== 'boolean') {
      errors.push('estado debe ser true o false');
    } else {
      estado = payload.estado;
    }
  }

  if (!isValidTheme(payload.theme)) {
    errors.push(THEME_ERROR);
  }

  const ids = payload.message_ids;
  const messageIds: number[] = [];
  if (!Array.isArray(ids) || ids.length === 0) {
    errors.push('message_ids debe ser una lista con al menos un mensaje');
  } else if (ids.length > CONTAINER_MAX_MESSAGES) {
    errors.push(`Un contenedor admite como máximo ${CONTAINER_MAX_MESSAGES} mensajes`);
  } else if (!ids.every((id) => Number.isInteger(id) && id > 0 && id <= ID_MAXIMO)) {
    errors.push('message_ids solo admite ids de mensaje');
  } else if (new Set(ids).size !== ids.length) {
    errors.push('message_ids no puede repetir mensajes');
  } else {
    messageIds.push(...(ids as number[]));
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const theme = payload.theme === undefined ? undefined : themeOrNull(payload.theme);
  return { ok: true, errors: [], value: { title, description, estado, theme, messageIds } };
}
