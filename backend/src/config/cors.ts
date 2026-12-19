import process from 'node:process';
import { URL } from 'node:url';
import type { CorsOptions } from 'cors';
import logger from '../utils/logger.ts';

type Env = Record<string, string | undefined>;
type CustomOrigin = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => void;

export interface ConfigCors {
  permitirTodo: boolean;
  origenes: Set<string>;
}

// Normaliza cualquier URL a su origen ("scheme://host[:puerto]").
// APP_URL puede traer path (ej. http://localhost:4000/api) y CORS_ORIGIN puede
// traer barra final; ambos casos deben acabar en el mismo origen comparable.
export function normalizarOrigen(valor: unknown): string | null {
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  if (!limpio) {
    return null;
  }

  try {
    return new URL(limpio).origin.toLowerCase();
  } catch {
    // Permite configurar solo el host (ej. "mi-app.onrender.com").
    try {
      return new URL(`https://${limpio}`).origin.toLowerCase();
    } catch {
      return null;
    }
  }
}

// Orígenes permitidos: los declarados en CORS_ORIGIN más el dominio propio del
// despliegue. En Render ese dominio llega en RENDER_EXTERNAL_URL; en local sale
// de APP_URL. Sin esto, un despliegue sin CORS_ORIGIN no se reconoce a sí mismo.
export function construirConfigCors(env: Env = process.env): ConfigCors {
  const declarados = env.CORS_ORIGIN?.split(',') ?? [];
  // '*' con credentials: true hace que cors refleje cualquier Origin y le permita
  // leer respuestas autenticadas. Solo se acepta fuera de producción.
  const pideTodo = declarados.some((valor) => valor.trim() === '*');
  const permitirTodo = pideTodo && env.NODE_ENV !== 'production';
  if (pideTodo && !permitirTodo) {
    logger.warn('CORS_ORIGIN="*" se ignora en producción; declara los orígenes explícitamente');
  }

  const candidatos = [...declarados, env.RENDER_EXTERNAL_URL, env.APP_URL];

  // localhost solo fuera de producción: en producción sería un origen
  // cross-site ajeno al despliegue.
  if (env.NODE_ENV !== 'production') {
    candidatos.push(`http://localhost:${env.PORT || 4000}`);
  }

  const origenes = new Set(
    candidatos.map(normalizarOrigen).filter((origen): origen is string => Boolean(origen))
  );

  return { permitirTodo, origenes };
}

export function crearOpcionesCors(env: Env = process.env): CorsOptions & { origin: CustomOrigin } {
  const { permitirTodo, origenes } = construirConfigCors(env);

  return {
    origin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
      // Sin cabecera Origin (curl, health checks, navegación directa) no hay
      // nada que validar.
      if (!origin) {
        return callback(null, true);
      }

      const normalizado = normalizarOrigen(origin);
      if (permitirTodo || (normalizado && origenes.has(normalizado))) {
        return callback(null, true);
      }

      // Origen desconocido: respondemos sin cabeceras CORS en lugar de lanzar un
      // error. Lanzarlo lo convertía en un 500 del errorHandler y tumbaba también
      // las peticiones same-origin, que mandan Origin en POST/PUT/DELETE. Así el
      // navegador bloquea lo cross-origin y lo same-origin sigue funcionando.
      logger.warn({ origin }, 'Origen sin cabeceras CORS: no está en CORS_ORIGIN');
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  };
}
