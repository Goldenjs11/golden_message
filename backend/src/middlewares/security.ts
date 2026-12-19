// Middlewares de seguridad sin dependencias externas.
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface RateLimitOptions {
  /** Duración de la ventana en milisegundos. */
  windowMs?: number;
  /** Peticiones permitidas por IP en cada ventana. */
  max?: number;
  message?: string;
}

interface Entrada {
  count: number;
  reset: number;
}

// Cabeceras HTTP básicas de endurecimiento. No se define Content-Security-Policy
// porque el frontend usa manejadores inline (onclick) y CDNs; ver docs/seguridad.md.
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }

  next();
}

// Limitador de peticiones en memoria por IP (ventana fija).
// Suficiente para una sola instancia; con varias réplicas hace falta un almacén
// compartido (Redis) para que el límite sea global.
export function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, message }: RateLimitOptions = {}): RequestHandler {
  const hits = new Map<string, Entrada>();

  const limpiar = setInterval(() => {
    const ahora = Date.now();
    for (const [clave, entrada] of hits) {
      if (entrada.reset <= ahora) {
        hits.delete(clave);
      }
    }
  }, windowMs);
  limpiar.unref();

  return function rateLimitMiddleware(req, res, next) {
    const clave = req.ip || req.socket?.remoteAddress || 'desconocida';
    const ahora = Date.now();
    let entrada = hits.get(clave);

    if (!entrada || entrada.reset <= ahora) {
      entrada = { count: 0, reset: ahora + windowMs };
      hits.set(clave, entrada);
    }

    entrada.count += 1;
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(max - entrada.count, 0)));

    if (entrada.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entrada.reset - ahora) / 1000)));
      return res.status(429).json({
        status: 'Error',
        success: false,
        message: message || 'Demasiadas peticiones. Inténtalo de nuevo más tarde.',
        error: message || 'Demasiadas peticiones. Inténtalo de nuevo más tarde.'
      });
    }

    return next();
  };
}
