// Quita de un mensaje los campos que nunca deben salir del servidor
// (por ejemplo, el hash de la contraseña de acceso al mensaje).
const CAMPOS_PRIVADOS = ['password'];

export function serializeMessage(message) {
  if (!message || typeof message !== 'object') {
    return message ?? null;
  }

  const safeMessage = { ...message, has_password: Boolean(message.password) };
  for (const campo of CAMPOS_PRIVADOS) {
    delete safeMessage[campo];
  }
  return safeMessage;
}
