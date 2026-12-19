import type { SessionUser } from './db.ts';

// Los middlewares de autorización adjuntan el usuario de la sesión a la petición.
declare global {
  namespace Express {
    interface Request {
      usuario?: SessionUser;
    }
  }
}

export {};
