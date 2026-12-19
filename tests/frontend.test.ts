import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import { quitarTipos } from '../backend/src/config/frontendScripts.ts';

const carpetaTs = fileURLToPath(new URL('../frontend/ts/', import.meta.url));

function scriptsFrontend(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return scriptsFrontend(ruta);
    return entrada.name.endsWith('.ts') && !entrada.name.endsWith('.d.ts') ? [ruta] : [];
  });
}

test('cada script del frontend queda como JavaScript clásico válido al quitarle los tipos', () => {
  const archivos = scriptsFrontend(carpetaTs);
  assert.equal(archivos.length, 11);

  for (const archivo of archivos) {
    const codigo = quitarTipos(readFileSync(archivo, 'utf8'), archivo);
    // vm.Script compila como script clásico: falla con import/export o sintaxis TS sobrante.
    assert.doesNotThrow(() => new vm.Script(codigo, { filename: archivo }), archivo);
  }
});

test('GET /js/login.js sirve el TypeScript del frontend sin tipos', async () => {
  const response = await request(app).get('/js/login.js');

  assert.equal(response.statusCode, 200);
  assert.match(response.headers['content-type'] ?? '', /javascript/);
  assert.match(response.text, /async function obtenerPermisos\(\)/);
  assert.doesNotMatch(response.text, /interface RespuestaLogin|: Promise<PermisoModulo\[\]>/);
});

test('GET /js/ no sirve archivos fuera de frontend/ts ni los .d.ts', async () => {
  assert.equal((await request(app).get('/js/admin/menu.js')).statusCode, 200);
  assert.equal((await request(app).get('/js/types/global.d.js')).statusCode, 404);
  assert.equal((await request(app).get('/js/..%2f..%2fbackend%2fsrc%2fserver.js')).statusCode, 404);
  assert.equal((await request(app).get('/js/no-existe.js')).statusCode, 404);
});
