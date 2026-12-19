// Compatibilidad temporal: el Start Command de Render todavía es
// `node backend/src/server.js`. Node 26 ejecuta TypeScript directamente, así
// que este archivo solo arranca server.ts. Bórralo cuando Render use
// `node backend/src/server.ts`.
import { iniciarServidor } from './server.ts';

export { app } from './server.ts';

if (import.meta.main) {
  iniciarServidor();
}
