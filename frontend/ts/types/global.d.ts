// Tipos compartidos por los scripts del frontend. Este archivo solo existe para
// el type checker: nunca se sirve al navegador.

declare global {
  /** Usuario guardado en sessionStorage.infoUsuario tras el login (POST /api/login). */
  interface InfoUsuario {
    id: number;
    username?: string | null;
    email?: string | null;
    telefono?: string | null;
    id_sesion?: number;
  }

  /** Módulo del panel guardado en sessionStorage.permisos (GET /api/permisos). */
  interface PermisoModulo {
    id: number;
    nombre: string | null;
    contenido: string | null;
    icono: string | null;
    color: string | null;
    ruta: string | null;
    boton: string | null;
    estado: boolean | null;
  }

  /** Detalle (diapositiva) de un mensaje, tal como lo devuelve la API. */
  interface DetalleMensaje {
    id?: number | string | null;
    message_id?: number;
    detail: string | null;
    position: string | null;
    priority: number | string | null;
    display_time: number | string | null;
    font_size: string | null;
    font_family: string | null;
    background_color: string | null;
    background_color2: string | null;
    text_color: string | null;
    text_color2: string | null;
    /** Id de ANIMACIONES (core/apariencia.ts); null = máquina de escribir. */
    animation?: string | null;
  }

  /** Mensaje sin el hash de la contraseña (serializeMessage en el backend). */
  interface Mensaje {
    id: number;
    user_id: number;
    title: string;
    max_views: number | null;
    views_count: number;
    expires_at: string | null;
    start_date: string | null;
    estado: boolean;
    has_password?: boolean;
    link_song: string | null;
    compartido: boolean;
    link: string | null;
    qr_code: string | null;
    hash_link_id: string | null;
    /** Id de TEMAS (core/apariencia.ts); null = clásico. */
    theme?: string | null;
    created_at: string;
    updated_at?: string;
    details?: DetalleMensaje[];
  }

  type TipoReaccion = 'like' | 'love' | 'smile' | 'clap' | 'star';

  interface ResumenReacciones {
    counts: Record<TipoReaccion, number>;
    selectedReaction: TipoReaccion | null;
  }

  /** Perfil público del creador que se pinta como banner en la vista pública. */
  interface BannerUsuario {
    username_public: string | null;
    instagram_link: string | null;
    facebook_link: string | null;
    banner_bg1: string | null;
    banner_bg2: string | null;
    banner_text1: string | null;
    banner_text2: string | null;
  }

  // Bootstrap 5 llega por CDN (bootstrap.bundle.min.js): solo lo que se usa.
  const bootstrap: {
    Modal: {
      new (elemento: Element | string, opciones?: Record<string, unknown>): { show(): void; hide(): void };
      getOrCreateInstance(elemento: Element): { show(): void; hide(): void };
    };
    Alert: { getOrCreateInstance(elemento: Element): { close(): void } };
  };

  // API de iframes de YouTube (https://www.youtube.com/iframe_api): solo lo que se usa.
  interface YTPlayer {
    unMute(): void;
    isMuted(): boolean;
    setVolume(volumen: number): void;
    playVideo(): void;
    pauseVideo(): void;
    getPlayerState(): number;
  }

  interface YTNamespace {
    Player: new (
      elementoId: string,
      opciones: {
        width?: string;
        height?: string;
        videoId?: string | null;
        playerVars?: Record<string, string | number | null>;
        events?: {
          onReady?: () => void;
          onStateChange?: (evento: { data: number }) => void;
          onError?: (evento: { data: number }) => void;
        };
      }
    ) => YTPlayer;
    PlayerState: { PLAYING: number };
  }

  type IdAnimacion = 'typewriter' | 'fade' | 'slide' | 'words' | 'bounce' | 'glow';
  type IdTema =
    | 'classic' | 'romantic' | 'birthday' | 'elegant' | 'neon' | 'nature'
    | 'christmas' | 'winter' | 'ocean' | 'sunset' | 'aurora' | 'galaxy'
    | 'vaporwave' | 'terminal' | 'glass' | 'brutalist' | 'minimal' | 'vintage'
    | 'autumn' | 'sakura' | 'tropical' | 'halloween' | 'disco' | 'graduation'
    | 'wedding' | 'baby' | 'friendship' | 'music' | 'passion' | 'coffee'
    | 'gratitude' | 'mystic' | 'candy' | 'rainy' | 'comic' | 'luxury'
    | 'pride' | 'mint' | 'lavender';
  type AmbienteTema =
    | 'none' | 'hearts' | 'confetti' | 'sparkles' | 'stars' | 'petals'
    | 'snow' | 'bubbles' | 'bokeh' | 'rain' | 'embers' | 'leaves' | 'notes' | 'balloons' | 'fireflies';

  interface AnimacionMensaje {
    id: IdAnimacion;
    nombre: string;
    descripcion: string;
  }

  /** Colores y fuente que el tema propone para los detalles nuevos. */
  interface ColoresTema {
    fondo1: string;
    fondo2: string;
    texto1: string;
    texto2: string;
    fuente: string;
  }

  interface TemaMensaje {
    id: IdTema;
    nombre: string;
    descripcion: string;
    ambiente: AmbienteTema;
    colores: ColoresTema;
  }

  /** Rejilla de temas del panel, creada por gmApariencia.crearSelectorTemas. */
  interface SelectorTemas {
    valor(): IdTema;
    seleccionar(tema: unknown): void;
  }

  /** Catálogo de animaciones y temas (ts/core/apariencia.ts). */
  interface GmApariencia {
    ANIMACIONES: AnimacionMensaje[];
    TEMAS: TemaMensaje[];
    ANIMACION_POR_DEFECTO: IdAnimacion;
    TEMA_POR_DEFECTO: IdTema;
    normalizarAnimacion(valor: unknown): IdAnimacion;
    normalizarTema(valor: unknown): IdTema;
    obtenerTema(valor: unknown): TemaMensaje;
    ponerTexto(elemento: HTMLElement, texto: string): void;
    letrasDe(texto: string): string[];
    animarTexto(elemento: HTMLElement, texto: string, animacion: unknown, alTerminar?: () => void): () => void;
    aplicarTema(raiz: HTMLElement, tema: unknown): void;
    iniciarAmbiente(contenedor: HTMLElement, tema: unknown): () => void;
    pintarTarjeta(tema: unknown, datosBaner: BannerUsuario | undefined): void;
    crearSelectorTemas(
      contenedor: HTMLElement,
      grupo: string,
      alCambiar: (tema: IdTema, muestra: HTMLElement) => void
    ): SelectorTemas;
  }

  /** Animaciones de identidad de las pantallas de creación (ts/core/motion.ts). */
  interface GmMotion {
    celebrar(titulo?: string, subtitulo?: string): void;
    destello(elemento: HTMLElement, cantidad?: number): void;
    revelar(panel: HTMLElement): void;
    cargando(boton: HTMLButtonElement | null, activo: boolean, texto?: string): void;
    retirar(elemento: Element, alTerminar?: () => void): void;
  }

  interface Window {
    gmApariencia?: GmApariencia;
    gmMotion?: GmMotion;
    /** Texto para el usuario ante una respuesta fallida de la API (ts/core/shell.ts). */
    gmTextoError?: (estado: number, datos: unknown, porDefecto: string) => string;
    gmTheme?: { aplicarTema(tema: string): void; alternarTema(): void };
    onYouTubeIframeAPIReady?: () => void;
    YT?: YTNamespace;
  }
}

export {};
