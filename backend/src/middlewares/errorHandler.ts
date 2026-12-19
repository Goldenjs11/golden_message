import type { NextFunction, Request, Response } from 'express';
import logger from '../utils/logger.ts';

/** Error con código HTTP; `status` lo usan los errores de body-parser y similares. */
export interface HttpError extends Error {
  statusCode?: number;
  status?: number;
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  const error: HttpError = new Error(`Ruta no encontrada: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  logger.warn({ err: error, req: { method: req.method, url: req.originalUrl } }, 'Ruta no encontrada');
  next(error);
}

export function errorHandler(err: HttpError, req: Request, res: Response, _next: NextFunction): Response {
  const statusCode = err.statusCode || err.status || 500;
  // En errores 5xx no devolvemos err.message al cliente: puede filtrar detalles internos.
  const message = statusCode >= 500
    ? 'Error interno del servidor'
    : (err.message || 'Error en la petición');

  if (statusCode >= 500) {
    logger.error({ err, req: { method: req.method, url: req.originalUrl } }, 'Error del servidor');
  } else {
    logger.warn({ err, req: { method: req.method, url: req.originalUrl } }, 'Error de petición');
  }

  return res.status(statusCode).json({
    status: 'Error',
    message
  });
}
