// Sirve los scripts del frontend escritos en TypeScript.
//
// Las páginas cargan /js/<ruta>.js como scripts clásicos. El código fuente está en
// frontend/ts/<ruta>.ts: aquí se le quitan los tipos con amaro (el mismo
// "type stripping" que usa Node) y se entrega como JavaScript. Así no hay paso
// de build ni archivos generados en el repositorio, y Render no necesita cambios.
// El resultado se guarda en memoria y se regenera si el .ts cambia.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { transformSync } from 'amaro';
import type { RequestHandler } from 'express';
import logger from '../utils/logger.ts';

interface EntradaCache {
  mtimeMs: number;
  codigo: string;
}

/** Quita los tipos de un archivo TypeScript del frontend. */
export function quitarTipos(codigoTs: string, nombre: string): string {
  return transformSync(codigoTs, { mode: 'strip-only', filename: nombre }).code;
}

export function servirScriptsFrontend(carpetaTs: string): RequestHandler {
  const raiz = path.resolve(carpetaTs);
  const cache = new Map<string, EntradaCache>();

  return async (req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.path.endsWith('.js')) {
      return next();
    }

    // /admin/menu.js -> <raiz>/admin/menu.ts, sin salir de la carpeta.
    let relativa: string;
    try {
      relativa = decodeURIComponent(req.path).replace(/\.js$/, '.ts');
    } catch {
      return res.sendStatus(400);
    }
    const archivo = path.resolve(raiz, `.${relativa}`);
    if (!archivo.startsWith(raiz + path.sep) || archivo.toLowerCase().endsWith('.d.ts')) {
      return next();
    }

    let mtimeMs: number;
    try {
      const info = await stat(archivo);
      if (!info.isFile()) return next();
      mtimeMs = info.mtimeMs;
    } catch {
      return next();
    }

    try {
      let entrada = cache.get(archivo);
      if (!entrada || entrada.mtimeMs !== mtimeMs) {
        const fuente = await readFile(archivo, 'utf8');
        entrada = { mtimeMs, codigo: quitarTipos(fuente, archivo) };
        cache.set(archivo, entrada);
      }

      res.type('application/javascript');
      res.setHeader('Last-Modified', new Date(mtimeMs).toUTCString());
      // Como express.static: el navegador revalida siempre (304 si no cambió). Sin esta
      // cabecera reutiliza scripts viejos durante horas y los mezcla con la página nueva.
      res.setHeader('Cache-Control', 'public, max-age=0');
      return res.send(entrada.codigo);
    } catch (error) {
      logger.error({ err: error, archivo }, 'No se pudo preparar el script del frontend');
      return next(error);
    }
  };
}
