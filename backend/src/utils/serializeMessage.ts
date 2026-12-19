// Quita de un mensaje los campos que nunca deben salir del servidor
// (por ejemplo, el hash de la contraseña de acceso al mensaje).
const CAMPOS_PRIVADOS = ['password'] as const;
type CampoPrivado = (typeof CAMPOS_PRIVADOS)[number];

export type SafeMessage<T> = Omit<T, CampoPrivado> & { has_password: boolean };

export function serializeMessage<T extends { password?: string | null }>(message: T): SafeMessage<T>;
export function serializeMessage(message: null | undefined): null;
export function serializeMessage<T extends { password?: string | null }>(message: T | null | undefined): SafeMessage<T> | null {
  if (!message || typeof message !== 'object') {
    return null;
  }

  const safeMessage: Partial<T> & { has_password: boolean } = { ...message, has_password: Boolean(message.password) };
  for (const campo of CAMPOS_PRIVADOS) {
    delete safeMessage[campo];
  }
  return safeMessage as SafeMessage<T>;
}
