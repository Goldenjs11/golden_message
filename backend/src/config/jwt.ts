// Secreto de firma de los JWT. En producción server.ts exige 32+ caracteres;
// fuera de producción, si falta, jsonwebtoken falla al firmar o verificar
// (mismo comportamiento que antes, pero con el tipo string explícito).
export function getJwtSecret(): string {
  return process.env.JWT_SECRET ?? '';
}
