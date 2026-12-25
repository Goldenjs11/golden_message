// Páginas públicas de un mensaje y de un contenedor. El HTML sale con el tema ya
// puesto en <body>: si lo pusiera el script al recibir los datos, la página se
// vería un momento con el dorado por defecto antes de cambiar de apariencia.
import { readFile } from 'node:fs/promises';
import type { Request, Response } from 'express';
import pool from '../config/db.ts';
import logger from '../utils/logger.ts';
import { MESSAGE_THEMES } from '../types/db.ts';

const CUERPO = '<body class="vw-body"';

function paginaConTema(archivo: string, parametro: string, consulta: string) {
  const ruta = new URL(`../../../frontend/pages/${archivo}`, import.meta.url);

  return async (req: Request, res: Response): Promise<void> => {
    const hash = req.query[parametro];
    let tema: string | null | undefined;
    if (typeof hash === 'string' && hash) {
      try {
        const { rows } = await pool.query<{ theme: string | null }>(consulta, [hash]);
        tema = rows[0]?.theme;
      } catch (error) {
        // Sin tema la página funciona igual: el script lo aplica al cargar los datos.
        logger.error({ err: error }, 'No se pudo leer el tema de la página');
      }
    }

    // Solo se escribe en el HTML un id del catálogo.
    const html = await readFile(ruta, 'utf8');
    const valido = MESSAGE_THEMES.find((id) => id === tema);
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(valido ? html.replace(CUERPO, `${CUERPO} data-gm-msg-theme="${valido}"`) : html);
  };
}

export const paginaMensaje = paginaConTema(
  'views_mensajes.html', 'id_messagge',
  'SELECT theme FROM goldenmessages.messages WHERE hash_link_id = $1');

export const paginaContenedor = paginaConTema(
  'views_contenedor.html', 'id',
  'SELECT theme FROM goldenmessages.message_containers WHERE hash_link_id = $1 AND estado = true');
