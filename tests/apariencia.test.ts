import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { quitarTipos } from '../backend/src/config/frontendScripts.ts';
import { MESSAGE_ANIMATIONS, MESSAGE_THEMES } from '../backend/src/types/db.ts';
import { isValidAnimation, isValidTheme, themeOrNull, animationOrNull } from '../backend/src/validators/validators.ts';

// Forma de window.gmApariencia que usan estos tests (tipos completos en frontend/ts/types/global.d.ts).
interface GmApariencia {
  ANIMACIONES: { id: string }[];
  TEMAS: { id: string; nombre: string; ambiente: string; colores: { fondo1: string; fondo2: string; texto1: string; texto2: string } }[];
  ANIMACION_POR_DEFECTO: string;
  TEMA_POR_DEFECTO: string;
  normalizarAnimacion(valor: unknown): string;
  normalizarTema(valor: unknown): string;
  obtenerTema(valor: unknown): { ambiente: string };
  animarTexto(elemento: object, texto: string, animacion: unknown, alTerminar?: () => void): () => void;
}

interface ElementoFalso {
  textContent: string;
  offsetWidth: number;
  clases: Set<string>;
  classList: { add(c: string): void; remove(c: string): void };
}

/** Ejecuta ts/core/apariencia.ts como lo haría el navegador y devuelve window.gmApariencia. */
function cargarApariencia(windowFalso: Record<string, unknown> = {}): GmApariencia {
  const archivo = new URL('../frontend/ts/core/apariencia.ts', import.meta.url);
  const codigo = quitarTipos(readFileSync(archivo, 'utf8'), archivo.pathname);
  const documento = {
    createElement: () => ({ className: '', textContent: '' }),
    createTextNode: (texto: string) => ({ textContent: texto })
  };
  const contexto = vm.createContext({ window: windowFalso, document: documento, setTimeout, clearTimeout });
  new vm.Script(codigo).runInContext(contexto);
  return windowFalso.gmApariencia as GmApariencia;
}

function elementoFalso(): ElementoFalso {
  const clases = new Set<string>();
  return {
    textContent: '',
    offsetWidth: 0,
    clases,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c) }
  };
}

test('el catálogo del frontend tiene exactamente las animaciones y temas que acepta el backend', () => {
  const apariencia = cargarApariencia();

  // El catálogo vive en otro realm (vm): se copia a arrays de este para compararlo.
  assert.deepEqual([...apariencia.ANIMACIONES.map((a) => a.id)], [...MESSAGE_ANIMATIONS]);
  assert.deepEqual([...apariencia.TEMAS.map((t) => t.id)], [...MESSAGE_THEMES]);
  assert.equal(apariencia.ANIMACION_POR_DEFECTO, 'typewriter');
  assert.equal(apariencia.TEMA_POR_DEFECTO, 'classic');

  for (const tema of apariencia.TEMAS) {
    for (const color of [tema.colores.fondo1, tema.colores.fondo2, tema.colores.texto1, tema.colores.texto2]) {
      // <input type="color"> solo acepta #rrggbb
      assert.match(color, /^#[0-9a-f]{6}$/, `${tema.id}: ${color}`);
    }
  }
});

test('cada tema tiene sus estilos y cada ambiente sus partículas en apariencia.css', () => {
  const apariencia = cargarApariencia();
  const css = readFileSync(new URL('../frontend/styles/core/apariencia.css', import.meta.url), 'utf8');

  assert.ok(apariencia.TEMAS.length >= 30, 'el catálogo debería ofrecer al menos 30 temas');
  assert.equal(new Set(apariencia.TEMAS.map((t) => t.nombre)).size, apariencia.TEMAS.length, 'nombres repetidos');

  for (const tema of apariencia.TEMAS) {
    if (tema.id === 'classic') continue;
    assert.ok(css.includes(`[data-gm-msg-theme="${tema.id}"] {`), `falta el bloque CSS del tema ${tema.id}`);
    if (tema.ambiente !== 'none') {
      assert.ok(css.includes(`.gm-ambient-${tema.ambiente} .gm-particle {`), `faltan las partículas ${tema.ambiente}`);
    }
  }
});

test('valores desconocidos o vacíos caen en la máquina de escribir y el tema clásico', () => {
  const apariencia = cargarApariencia();

  assert.equal(apariencia.normalizarAnimacion(null), 'typewriter');
  assert.equal(apariencia.normalizarAnimacion('explode'), 'typewriter');
  assert.equal(apariencia.normalizarAnimacion('glow'), 'glow');
  assert.equal(apariencia.normalizarTema(undefined), 'classic');
  assert.equal(apariencia.normalizarTema('<script>'), 'classic');
  assert.equal(apariencia.obtenerTema('neon').ambiente, 'stars');
});

test('animarTexto escribe letra a letra, palabra a palabra o con una clase CSS, y avisa al terminar', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const apariencia = cargarApariencia();

  // vm usa los setTimeout del contexto, que son los simulados.
  const letras = elementoFalso();
  let terminado = false;
  apariencia.animarTexto(letras, 'Hola', 'typewriter', () => { terminado = true; });
  assert.equal(letras.textContent, 'H');
  const avanzar = (ms: number, veces: number) => { for (let i = 0; i < veces; i++) t.mock.timers.tick(ms); };
  avanzar(35, 2);
  assert.equal(letras.textContent, 'Hol');
  avanzar(35, 2);
  assert.equal(letras.textContent, 'Hola');
  assert.equal(terminado, true);

  const palabras = elementoFalso();
  apariencia.animarTexto(palabras, 'Feliz día amor', 'words');
  assert.equal(palabras.textContent, 'Feliz');
  t.mock.timers.tick(160);
  assert.equal(palabras.textContent, 'Feliz día');
  t.mock.timers.tick(160);
  assert.equal(palabras.textContent, 'Feliz día amor');

  const brillo = elementoFalso();
  let brilloTerminado = false;
  apariencia.animarTexto(brillo, 'Gracias', 'glow', () => { brilloTerminado = true; });
  assert.equal(brillo.textContent, 'Gracias');
  assert.ok(brillo.clases.has('gm-anim-glow'));
  t.mock.timers.tick(900);
  assert.equal(brilloTerminado, true);
});

test('animarTexto muestra el texto completo de inmediato si el usuario prefiere menos movimiento', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const apariencia = cargarApariencia({ matchMedia: () => ({ matches: true }) });

  const elemento = elementoFalso();
  let terminado = false;
  apariencia.animarTexto(elemento, 'Sin prisa', 'typewriter', () => { terminado = true; });
  assert.equal(elemento.textContent, 'Sin prisa');
  // Termina cuando lo haría animado (35 ms por letra): si no, el texto se ocultaría antes.
  t.mock.timers.tick(35 * 9 - 1);
  assert.equal(terminado, false);
  t.mock.timers.tick(1);
  assert.equal(terminado, true);
});

test('animarTexto no parte los emojis y los separa del texto en degradado', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const apariencia = cargarApariencia();
  const vistos: string[] = [];
  const elemento = { ...elementoFalso(), replaceChildren(...nodos: { textContent: string; className?: string }[]) {
    vistos.push(...nodos.filter((n) => n.className === 'gm-emoji').map((n) => n.textContent));
    this.textContent = nodos.map((n) => n.textContent).join('');
  } };

  apariencia.animarTexto(elemento, 'Sí 👩🏽‍🚀🇨🇴 1️⃣', 'typewriter');
  for (let i = 0; i < 10; i++) t.mock.timers.tick(35);
  assert.equal(elemento.textContent, 'Sí 👩🏽‍🚀🇨🇴 1️⃣');
  assert.deepEqual([...new Set(vistos)], ['👩🏽‍🚀', '🇨🇴', '1️⃣']);
});

test('isValidTheme e isValidAnimation aceptan el catálogo y "sin elegir", y rechazan el resto', () => {
  for (const tema of MESSAGE_THEMES) assert.equal(isValidTheme(tema), true);
  for (const animacion of MESSAGE_ANIMATIONS) assert.equal(isValidAnimation(animacion), true);
  for (const vacio of [undefined, null, '']) {
    assert.equal(isValidTheme(vacio), true);
    assert.equal(isValidAnimation(vacio), true);
  }
  assert.equal(isValidTheme('dark'), false);
  assert.equal(isValidTheme(3), false);
  assert.equal(isValidAnimation('explode'), false);
  assert.equal(isValidAnimation(['fade']), false);
  assert.equal(themeOrNull(''), null);
  assert.equal(animationOrNull('fade'), 'fade');
});

test('el tema y las animaciones se guardan, se validan y llegan a la vista pública', async () => {
  const client = await pool.connect();
  const username = randomUUID();
  const appUrlAnterior = process.env.APP_URL;
  try {
    process.env.APP_URL = 'https://mensajes.example';

    const { rows: [usuario] } = await client.query<{ id: number }>(
      `INSERT INTO goldenmessages.users (username, email, password_hash, verificado)
       VALUES ($1, $2, 'test', true) RETURNING id`, [username, `${username}@example.com`]
    );
    const cookie = `jwt=${jwt.sign({ id: usuario.id }, getJwtSecret())}`;
    const base = { title: 'Feliz cumple', user_id: usuario.id, status: true, compartido: false, viewsLimit: 5 };

    // Crear: un tema desconocido se rechaza; uno válido se guarda.
    await request(app).post('/api/message').set('Cookie', cookie).send({ ...base, theme: 'tema-inexistente' }).expect(400);
    const { body: creado } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ ...base, theme: 'birthday' }).expect(200);
    const messageId = creado.message.id;
    assert.equal(creado.message.theme, 'birthday');

    // Actualizar sin theme conserva el guardado; con theme lo cambia; uno inválido se rechaza.
    const update = { title: 'Feliz cumple', viewsLimit: 5, expiresAt: '2099-01-01T00:00', status: true, compartido: false };
    const { body: sinTema } = await request(app).put(`/api/messagesupdate/${messageId}`).set('Cookie', cookie)
      .send(update).expect(200);
    assert.equal(sinTema.data.theme, 'birthday');
    const { body: conTema } = await request(app).put(`/api/messagesupdate/${messageId}`).set('Cookie', cookie)
      .send({ ...update, theme: 'neon' }).expect(200);
    assert.equal(conTema.data.theme, 'neon');
    await request(app).put(`/api/messagesupdate/${messageId}`).set('Cookie', cookie)
      .send({ ...update, theme: 'tema-inexistente' }).expect(400);

    // Detalles: animación inválida → 400; sin animación → NULL; válida → guardada.
    const detalle = { detail: 'Hola', position: 1, priority: 2, display_time: 3, font_size: '18', font_family: 'Arial' };
    await request(app).post('/api/details').set('Cookie', cookie)
      .send({ message_id: messageId, details: [{ ...detalle, animation: 'explode' }] }).expect(400);
    await request(app).post('/api/details').set('Cookie', cookie)
      .send({ message_id: messageId, details: [{ ...detalle, animation: 'glow' }, { ...detalle, position: 2 }] }).expect(201);

    const { rows: guardados } = await client.query<{ id: number; animation: string | null }>(
      'SELECT id, animation FROM goldenmessages.message_details WHERE message_id = $1 ORDER BY position', [messageId]
    );
    assert.deepEqual(guardados.map((d) => d.animation), ['glow', null]);

    // Actualizar detalles cambia la animación y rechaza valores desconocidos.
    await request(app).put(`/api/updatedetails/${messageId}`).set('Cookie', cookie)
      .send({ details: [{ ...detalle, id: guardados[0].id, animation: 'nope' }] }).expect(400);
    await request(app).put(`/api/updatedetails/${messageId}`).set('Cookie', cookie)
      .send({ details: [{ ...detalle, id: guardados[0].id, animation: 'bounce' }, { ...detalle, id: guardados[1].id, position: 2, animation: 'words' }] })
      .expect(200);

    // La vista pública recibe el tema del mensaje y, al abrirlo, la animación de cada detalle.
    const { rows: [{ hash_link_id }] } = await client.query<{ hash_link_id: string }>(
      'SELECT hash_link_id FROM goldenmessages.messages WHERE id = $1', [messageId]
    );
    const { body: publico } = await request(app).get(`/api/message/${encodeURIComponent(hash_link_id)}`).expect(200);
    assert.equal(publico.success, true);
    assert.equal(publico.content.message.theme, 'neon');
    // Las partes llegan al abrir el mensaje.
    const { body: abierto } = await request(app).post(`/api/message/${encodeURIComponent(hash_link_id)}/abrir`).send({}).expect(200);
    const animaciones = abierto.messagedetails
      .sort((a: { position: string }, b: { position: string }) => Number(a.position) - Number(b.position))
      .map((d: { animation: string }) => d.animation);
    assert.deepEqual(animaciones, ['bounce', 'words']);
  } finally {
    if (appUrlAnterior === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = appUrlAnterior;
    try {
      await client.query('DELETE FROM goldenmessages.users WHERE username = $1', [username]);
    } finally {
      client.release();
    }
  }
});
