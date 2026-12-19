// Formas que puede tener el usuario de origen (fila de BD o payload antiguo).
export interface UserLike {
  id?: number;
  username?: string | null;
  user?: string | null;
  nombre_usuario?: string | null;
  email?: string | null;
  telefono?: string | null;
}

export interface PublicUser {
  id?: number;
  username?: string | null;
  email?: string | null;
  telefono?: string | null;
}

export function serializeUserPublic(user: UserLike | null | undefined = {}): PublicUser {
  if (!user || typeof user !== 'object') {
    return {};
  }

  const safeUser: PublicUser = {
    id: user.id,
    username: user.username || user.user || user.nombre_usuario,
    email: user.email,
    telefono: user.telefono
  };

  return safeUser;
}
