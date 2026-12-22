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

function archivosConExtension(dir: string, extension: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return archivosConExtension(ruta, extension);
    return entrada.name.endsWith(extension) && !entrada.name.endsWith('.d.ts') ? [ruta] : [];
  });
}

test('cada script del frontend queda como JavaScript clásico válido al quitarle los tipos', () => {
  const archivos = archivosConExtension(carpetaTs, '.ts');
  assert.ok(archivos.length > 0);

  for (const archivo of archivos) {
    const codigo = quitarTipos(readFileSync(archivo, 'utf8'), archivo);
    // vm.Script compila como script clásico: falla con import/export o sintaxis TS sobrante.
    assert.doesNotThrow(() => new vm.Script(codigo, { filename: archivo }), archivo);
  }
});

test('cada script referenciado por las páginas se sirve como JavaScript', async () => {
  const paginas = archivosConExtension(path.resolve(carpetaTs, '../pages'), '.html');
  const rutas = new Set<string>();
  for (const pagina of paginas) {
    for (const match of readFileSync(pagina, 'utf8').matchAll(/<script\b[^>]*\bsrc=["'](\/js\/[^"']+)["']/gi)) {
      rutas.add(match[1]);
    }
  }
  assert.ok(rutas.size > 0);
  for (const ruta of rutas) {
    await request(app).get(ruta).expect('Content-Type', /javascript/).expect(200);
  }
});

test('GET /js/login.js sirve el TypeScript del frontend sin tipos', async () => {
  const response = await request(app).get('/js/login.js');

  assert.equal(response.statusCode, 200);
  assert.match(response.headers['content-type'] ?? '', /javascript/);
  assert.match(response.text, /async function obtenerPermisos\(\)/);
  assert.doesNotMatch(response.text, /interface RespuestaLogin|: Promise<PermisoModulo\[\]>/);
});

test('los scripts se revalidan en cada visita para no mezclar versiones tras un despliegue', async () => {
  const primera = await request(app).get('/js/admin/contenedores.js').expect(200);
  assert.equal(primera.headers['cache-control'], 'public, max-age=0');
  await request(app).get('/js/admin/contenedores.js').set('If-None-Match', primera.headers.etag).expect(304);
});

test('GET /js/ no sirve archivos fuera de frontend/ts ni los .d.ts', async () => {
  assert.equal((await request(app).get('/js/admin/menu.js')).statusCode, 200);
  assert.equal((await request(app).get('/js/types/global.d.js')).statusCode, 404);
  assert.equal((await request(app).get('/js/..%2f..%2fbackend%2fsrc%2fserver.js')).statusCode, 404);
  assert.equal((await request(app).get('/js/no-existe.js')).statusCode, 404);
});

test('el servidor publica los recursos de las páginas y mantiene privados los fuentes TypeScript', async () => {
  await request(app).get('/ts/login.ts').expect(404);
  await request(app).get('/ts/types/global.d.ts').expect(404);
  await request(app).get('/tsconfig.json').expect(404);
  await request(app).get('/styles/auth.css').expect(200);
  await request(app).get('/pages/login.html').expect(200);
  await request(app).get('/js/%ZZ.js').expect(400);
});
