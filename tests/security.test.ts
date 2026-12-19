import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import { rateLimit } from '../backend/src/middlewares/security.ts';
import { errorHandler } from '../backend/src/middlewares/errorHandler.ts';
import { isSafeSongLink } from '../backend/src/validators/validators.ts';
import { construirConfigCors } from '../backend/src/config/cors.ts';

test('las respuestas llevan cabeceras de seguridad y no anuncian Express', async () => {
  const response = await request(app).get('/login');

  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['x-frame-options'], 'SAMEORIGIN');
  assert.equal(response.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(response.headers['x-powered-by'], undefined);
});

test('rateLimit responde 429 al superar el máximo de peticiones por IP', async () => {
  const mini = express();
  mini.post('/login', rateLimit({ windowMs: 60_000, max: 2 }), (req, res) => res.json({ ok: true }));

  assert.equal((await request(mini).post('/login')).statusCode, 200);
  assert.equal((await request(mini).post('/login')).statusCode, 200);
  const bloqueada = await request(mini).post('/login');
  assert.equal(bloqueada.statusCode, 429);
  assert.ok(Number(bloqueada.headers['retry-after']) > 0);
});

test('errorHandler no filtra el mensaje interno de un error 500', async () => {
  const mini = express();
  mini.get('/boom', () => {
    throw new Error('password authentication failed for user "admin" at 10.0.0.5');
  });
  mini.use(errorHandler);

  const response = await request(mini).get('/boom');
  assert.equal(response.statusCode, 500);
  assert.equal(response.body.message, 'Error interno del servidor');
});

test('isSafeSongLink solo acepta embeds HTTPS de YouTube', () => {
  assert.equal(isSafeSongLink(''), true);
  assert.equal(isSafeSongLink(null), true);
  assert.equal(isSafeSongLink('https://www.youtube.com/embed/MATmOn-Nk5Y?autoplay=1&mute=0&loop=1&playlist=MATmOn-Nk5Y'), true);
  assert.equal(isSafeSongLink('https://www.youtube-nocookie.com/embed/MATmOn-Nk5Y'), true);

  assert.equal(isSafeSongLink('javascript:alert(document.cookie)'), false);
  assert.equal(isSafeSongLink('https://evil.example/embed/abc123'), false);
  assert.equal(isSafeSongLink('https://www.youtube.com/embed/abc123" onload="alert(1)'), false);
  assert.equal(isSafeSongLink('http://www.youtube.com/embed/MATmOn-Nk5Y'), false);
});

test('CORS_ORIGIN="*" no abre la API con credenciales en producción', () => {
  assert.equal(construirConfigCors({ NODE_ENV: 'production', CORS_ORIGIN: '*' }).permitirTodo, false);
  assert.equal(construirConfigCors({ NODE_ENV: 'development', CORS_ORIGIN: '*' }).permitirTodo, true);
});

test('PUT /api/updatedetails/:id exige sesión', async () => {
  const response = await request(app)
    .put('/api/updatedetails/1')
    .send({ details: [{ id: 999, detail: 'x' }] });

  assert.equal(response.statusCode, 401);
});
