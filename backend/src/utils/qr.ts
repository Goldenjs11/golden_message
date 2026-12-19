// Generación del código QR de un mensaje, con un texto opcional en el centro.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import type * as Canvas from 'canvas';
import logger from './logger.ts';

/** Máximo de caracteres del texto del QR (igual que el maxlength del formulario). */
export const QR_TEXT_MAX_LENGTH = 10;

const QR_SIZE = 300;
const COLORES = { dark: '#000000', light: '#ffffff' };
const FUENTE = 'StoryScript';
const RUTA_FUENTE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fonts/Story_Script/StoryScript-Regular.ttf');

// El texto tapa parte de los módulos, así que el recuadro se limita a una franja
// central pequeña y el QR usa corrección de errores alta (H, ~30 % recuperable).
const ANCHO_MAX_TEXTO = QR_SIZE * 0.5;
const TAM_FUENTE_MAX = 40;
const TAM_FUENTE_MIN = 14;
const RELLENO = 6;

type CanvasModule = typeof Canvas;
let canvasModule: Promise<CanvasModule | null> | null = null;

/** Carga node-canvas y registra la fuente una sola vez; null si no está disponible. */
function cargarCanvas(): Promise<CanvasModule | null> {
  canvasModule ??= import('canvas')
    .then((mod) => {
      mod.registerFont(RUTA_FUENTE, { family: FUENTE });
      return mod;
    })
    .catch((error: unknown) => {
      logger.warn(`No se pudo cargar canvas; los QR se generarán sin texto: ${(error as Error).message}`);
      return null;
    });
  return canvasModule;
}

/** Normaliza el texto del QR: recorta espacios y devuelve null si queda vacío. */
export function qrTextOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const texto = value.trim();
  return texto.length > 0 ? texto : null;
}

/** Vacío o una cadena de hasta QR_TEXT_MAX_LENGTH caracteres (sin contar espacios de los extremos). */
export function isValidQrText(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'string') return false;
  return [...value.trim()].length <= QR_TEXT_MAX_LENGTH;
}

export const QR_TEXT_ERROR = `nameQr debe ser un texto de hasta ${QR_TEXT_MAX_LENGTH} caracteres`;

/**
 * Devuelve el QR del enlace como data URL PNG. Si hay texto, se dibuja en un
 * recuadro blanco en el centro, encima de los módulos.
 */
export async function generarQr(link: string, texto?: string | null): Promise<string> {
  const etiqueta = qrTextOrNull(texto);
  const canvasLib = etiqueta ? await cargarCanvas() : null;

  if (!etiqueta || !canvasLib) {
    return QRCode.toDataURL(link, { margin: 1, color: COLORES, ...(etiqueta ? { errorCorrectionLevel: 'H' } : {}) });
  }

  const canvas = canvasLib.createCanvas(QR_SIZE, QR_SIZE);
  await QRCode.toCanvas(canvas as unknown as Parameters<typeof QRCode.toCanvas>[0], link, {
    margin: 1,
    width: QR_SIZE,
    errorCorrectionLevel: 'H',
    color: COLORES
  });

  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // La fuente se achica hasta que el texto quepa en la franja central.
  let tamano = TAM_FUENTE_MAX;
  ctx.font = `bold ${tamano}px ${FUENTE}`;
  let ancho = ctx.measureText(etiqueta).width;
  while (ancho > ANCHO_MAX_TEXTO && tamano > TAM_FUENTE_MIN) {
    tamano -= 1;
    ctx.font = `bold ${tamano}px ${FUENTE}`;
    ancho = ctx.measureText(etiqueta).width;
  }
  ancho = Math.min(ancho, ANCHO_MAX_TEXTO);

  const centro = QR_SIZE / 2;
  const altoCaja = tamano + RELLENO * 2;
  const anchoCaja = ancho + RELLENO * 2;
  ctx.fillStyle = COLORES.light;
  ctx.fillRect(centro - anchoCaja / 2, centro - altoCaja / 2, anchoCaja, altoCaja);

  const degradado = ctx.createLinearGradient(centro - ancho / 2, 0, centro + ancho / 2, 0);
  degradado.addColorStop(0, '#FFD700');
  degradado.addColorStop(0.5, '#FFA500');
  degradado.addColorStop(1, '#FFD700');
  ctx.fillStyle = degradado;
  ctx.fillText(etiqueta, centro, centro, ANCHO_MAX_TEXTO);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#000000';
  ctx.strokeText(etiqueta, centro, centro, ANCHO_MAX_TEXTO);

  return canvas.toDataURL('image/png');
}
