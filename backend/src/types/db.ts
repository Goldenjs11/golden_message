// Tipos de las filas que devuelve PostgreSQL (esquema en database/schema.sql).
// pg convierte TIMESTAMP en Date, INTEGER/SERIAL en number y BOOLEAN en boolean.

export interface UserRow {
  id: number;
  email: string;
  username: string;
  password_hash: string;
  verificado: boolean;
  token_verificacion: string | null;
  telefono: string | null;
  name: string | null;
  last_name: string | null;
  /** 1 = administrador, 2 = usuario */
  id_role: number;
  username_public: string | null;
  username_public_share: boolean;
  instagram_link: string | null;
  facebook_link: string | null;
  banner_bg1: string | null;
  banner_bg2: string | null;
  banner_text1: string | null;
  banner_text2: string | null;
  created_at: Date;
}

/** Usuario de la sesión, tal como lo carga revisarCookie (sin datos sensibles). */
export type SessionUser = Pick<UserRow, 'id' | 'name' | 'last_name' | 'email' | 'id_role' | 'verificado' | 'username'>;

/** Datos del creador de un mensaje que se usan para avisarle de una visualización. */
export type MessageOwnerContact = Pick<UserRow, 'name' | 'last_name' | 'email'>;

/** Perfil que se muestra como banner en la vista pública de un mensaje. */
export type PublicBanner = Pick<
  UserRow,
  'username_public' | 'instagram_link' | 'facebook_link' | 'banner_bg1' | 'banner_bg2' | 'banner_text1' | 'banner_text2'
>;

export interface MessageRow {
  id: number;
  user_id: number;
  title: string;
  max_views: number | null;
  views_count: number;
  expires_at: Date | string | null;
  start_date: Date | string | null;
  estado: boolean;
  /** Hash bcrypt; null si el mensaje no tiene contraseña. */
  password: string | null;
  link_song: string | null;
  compartido: boolean;
  link: string | null;
  qr_code: string | null;
  hash_link_id: string | null;
  /** Tema visual (MESSAGE_THEMES); null = clásico. */
  theme: MessageTheme | null;
  created_at: Date;
  updated_at: Date;
}

export interface MessageDetailRow {
  id: number;
  message_id: number;
  detail: string | null;
  position: string | null;
  priority: number | null;
  display_time: number | null;
  font_size: string | null;
  font_family: string | null;
  background_color: string | null;
  background_color2: string | null;
  text_color: string | null;
  text_color2: string | null;
  /** Animación de entrada (MESSAGE_ANIMATIONS); null = máquina de escribir. */
  animation: MessageAnimation | null;
  created_at: Date;
}

/** Detalle tal como llega del panel al crear o actualizar un mensaje. */
export type MessageDetailInput = Partial<Omit<MessageDetailRow, 'id' | 'message_id' | 'created_at'>> & {
  id?: number | string | null;
};

// Catálogo de apariencia. Debe coincidir con ANIMACIONES y TEMAS de
// frontend/ts/core/apariencia.ts (tests/apariencia.test.ts lo comprueba).
export const MESSAGE_ANIMATIONS = ['typewriter', 'fade', 'slide', 'words', 'bounce', 'glow'] as const;
export type MessageAnimation = (typeof MESSAGE_ANIMATIONS)[number];

export const MESSAGE_THEMES = [
  'classic', 'romantic', 'birthday', 'elegant', 'neon', 'nature',
  'christmas', 'winter', 'ocean', 'sunset', 'aurora', 'galaxy',
  'vaporwave', 'terminal', 'glass', 'brutalist', 'minimal', 'vintage',
  'autumn', 'sakura', 'tropical', 'halloween', 'disco', 'graduation',
  'wedding', 'baby', 'friendship', 'music', 'passion', 'coffee',
  'gratitude', 'mystic', 'candy', 'rainy', 'comic', 'luxury',
  'pride', 'mint', 'lavender'
] as const;
export type MessageTheme = (typeof MESSAGE_THEMES)[number];

export const REACTION_TYPES = ['like', 'love', 'smile', 'clap', 'star'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

export interface ContactRow {
  id: number;
  requester_id: number;
  addressee_id: number;
  status: 'pending' | 'accepted';
  created_at: Date;
  updated_at: Date;
}

export interface PermisoRow {
  id: number;
  nombre: string;
  contenido: string | null;
  icono: string | null;
  color: string | null;
  ruta: string | null;
  boton: string | null;
  estado: boolean | null;
}

/** Contenedor: un enlace/QR que agrupa varios mensajes (database/message_containers.sql). */
export interface ContainerRow {
  id: number;
  user_id: number;
  title: string;
  description: string | null;
  estado: boolean;
  /** Tema de la página del contenedor (database/container_appearance.sql). null = clásico. */
  theme: MessageTheme | null;
  hash_link_id: string | null;
  link: string | null;
  qr_code: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ContainerItemRow {
  id: number;
  container_id: number;
  message_id: number;
  position: number;
}
