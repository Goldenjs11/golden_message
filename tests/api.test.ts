import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { uploadRoot, publicUploadBase } from '../backend/src/config/uploads.ts';
import { serializeUserPublic } from '../backend/src/utils/serializeUserPublic.ts';
import { validateReactionPayload, validateMessageFilters } from '../backend/src/validators/validators.ts';
import { isMessageExpired } from '../backend/src/utils/messageAccess.ts';
import { crearOpcionesCors, construirConfigCors, normalizarOrigen } from '../backend/src/config/cors.ts';

test('GET /health exposes application metadata and a valid service status payload', async () => {
  const response = await request(app).get('/health');

  assert.ok([200, 503].includes(response.statusCode));
  assert.equal(response.body.service, 'golden-message');
  assert.equal(typeof response.body.uptime, 'number');
  assert.ok(response.body.timestamp || response.body.timestamp === '');
});

test('POST /api/register rejects missing field validation before touching the database', async () => {
  const response = await request(app)
    .post('/api/register')
    .send({ email: 'bad-email', user: 'ab', password: '123' });

  assert.equal(response.statusCode, 400);
  assert.match(response.text, /email|user|password/i);
});

test('POST /api/login rejects malformed credentials before authentication', async () => {
  const response = await request(app)
    .post('/api/login')
    .send({ username: 'ab', password: '123' });

  assert.equal(response.statusCode, 400);
  assert.match(response.text, /username|password/i);
});

test('GET /api/message/not-found/reactions stays public and does not force auth', async () => {
  const response = await request(app).get('/api/message/not-found/reactions');

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error, 'Mensaje no encontrado');
});

test('POST /api/messages returns 401 for missing session and 401 for an invalid JWT cookie', async () => {
  const noSession = await request(app)
    .post('/api/messages')
    .send({ idUsuario: 1 });

  const badSession = await request(app)
    .post('/api/messages')
    .set('Cookie', ['jwt=not-a-real-token'])
    .send({ idUsuario: 1 });

  assert.equal(noSession.statusCode, 401);
  assert.equal(noSession.body.status, 'Error');
  assert.equal(noSession.body.message, 'No autorizado. Debes iniciar sesión.');

  assert.equal(badSession.statusCode, 401);
  assert.equal(badSession.body.status, 'Error');
  assert.equal(badSession.body.message, 'No autorizado. Debes iniciar sesión.');
});

test('package manifest exposes lint and typecheck scripts with ESLint and TypeScript dev dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

  assert.equal(pkg.scripts.lint, 'eslint .');
  assert.equal(pkg.scripts.typecheck, 'tsc && tsc -p frontend');
  // tsc viene de TypeScript 7 (alias typescript7); el nombre typescript apunta a la
  // API de TypeScript 6 porque typescript-eslint aún no soporta la 7 (ver README).
  assert.match(pkg.devDependencies.typescript7 ?? '', /^npm:typescript@[~^]7\.\d+\.\d+$/);
  assert.match(pkg.devDependencies.typescript ?? '', /^npm:@typescript\/typescript6@[~^]6\.\d+\.\d+$/);
  assert.match(pkg.devDependencies.eslint ?? '', /^\^\d+\.\d+\.\d+$/);
});

test('upload directory and public upload base are resolved from configuration instead of a relative router folder', () => {
  assert.ok(uploadRoot.length > 0);
  assert.equal(publicUploadBase, '/uploads');
});

test('serializeUserPublic strips sensitive fields from the authentication payload contract', () => {
  // Simula una fila completa de users: el serializador debe quedarse solo con lo público.
  const fila = {
    id: 3,
    username: 'nemo',
    email: 'nemo@example.com',
    password_hash: 'secret-hash',
    id_role: 2,
    verificado: false,
    token_verificacion: 'abc',
    telefono: '1234'
  };
  const profile: Record<string, unknown> = { ...serializeUserPublic(fila) };

  assert.equal(profile.id, 3);
  assert.equal(profile.username, 'nemo');
  assert.equal(profile.email, 'nemo@example.com');
  assert.equal(profile.telefono, '1234');
  assert.equal(profile.password_hash, undefined);
  assert.equal(profile.id_role, undefined);
  assert.equal(profile.verificado, undefined);
  assert.equal(profile.token_verificacion, undefined);
});

test('validateReactionPayload accepts a valid public reaction and rejects a duplicated or unknown type', () => {
  assert.equal(validateReactionPayload({ reactionType: 'like' }).ok, true);
  assert.equal(validateReactionPayload({ reactionType: 'love' }).ok, true);
  assert.equal(validateReactionPayload({ reactionType: 'alien' }).ok, false);
  assert.equal(validateReactionPayload({ reactionType: 'like', comment: 'x'.repeat(1001) }).ok, false);
});

test('GET /verificar/:token redirects to the login page with a predictable verified flag instead of crashing the flow', async () => {
  const response = await request(app)
    .get('/verificar/not-a-real-token')
    .redirects(0);

  assert.equal(response.statusCode, 302);
  assert.equal(response.headers.location, '/login?verified=0');
});

test('validateMessageFilters accepts a dashboard filter request with status and bounded dates while rejecting unsupported enum values', () => {
  assert.equal(validateMessageFilters({ estado: 'activo', startDate: '2026-09-01', endDate: '2026-09-30' }).ok, true);
  assert.equal(validateMessageFilters({ estado: 'fantasma' }).ok, false);
  assert.equal(validateMessageFilters({ startDate: 'no-es-fecha' }).ok, false);
});

test('isMessageExpired should detect an elapsed message window and keep valid messages reachable', () => {
  const expired = { expires_at: '2024-01-01T00:00:00.000Z' };
  const live = { expires_at: '2099-01-01T00:00:00.000Z' };

  assert.equal(isMessageExpired(expired), true);
  assert.equal(isMessageExpired(live), false);
});

test('POST /api/login survives an unknown Origin header instead of failing with a CORS 500', async () => {
  const response = await request(app)
    .post('/api/login')
    .set('Origin', 'https://golden-message.onrender.com')
    .send({ username: 'ab', password: '123' });

  assert.notEqual(response.statusCode, 500);
  assert.equal(response.statusCode, 400);
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('crearOpcionesCors allows the deployment origin exposed by Render and withholds headers from foreign origins', async () => {
  const { origin } = crearOpcionesCors({
    NODE_ENV: 'production',
    RENDER_EXTERNAL_URL: 'https://golden-message.onrender.com'
  });

  const resolver = (valor: string | undefined) => new Promise<boolean | undefined>((resolve, reject) => {
    origin(valor, (err, allowed) => (err ? reject(err) : resolve(allowed)));
  });

  assert.equal(await resolver('https://golden-message.onrender.com'), true);
  assert.equal(await resolver(undefined), true);
  assert.equal(await resolver('https://sitio-ajeno.com'), false);
});

test('construirConfigCors derives origins from APP_URL paths and trailing slashes without duplicating them', () => {
  const { origenes, permitirTodo } = construirConfigCors({
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://golden-message.onrender.com/, https://app.goldenmessage.com',
    APP_URL: 'https://golden-message.onrender.com/api'
  });

  assert.equal(permitirTodo, false);
  assert.equal(origenes.size, 2);
  assert.ok(origenes.has('https://golden-message.onrender.com'));
  assert.ok(origenes.has('https://app.goldenmessage.com'));
  assert.ok(!origenes.has('http://localhost:4000'));
});

test('normalizarOrigen reduces any configured URL form to a comparable origin', () => {
  assert.equal(normalizarOrigen('https://golden-message.onrender.com/api/'), 'https://golden-message.onrender.com');
  assert.equal(normalizarOrigen('golden-message.onrender.com'), 'https://golden-message.onrender.com');
  assert.equal(normalizarOrigen('   '), null);
  assert.equal(normalizarOrigen(undefined), null);
});

test('serializeMessage never exposes the message password hash and flags whether one exists', async () => {
  const { serializeMessage } = await import('../backend/src/utils/serializeMessage.ts');

  const protegido = serializeMessage({ id: 1, title: 'Hola', password: '$2b$10$hash' });
  assert.equal('password' in protegido, false);
  assert.equal(protegido.has_password, true);
  assert.equal(protegido.title, 'Hola');

  const abierto = serializeMessage({ id: 2, title: 'Libre', password: null });
  assert.equal('password' in abierto, false);
  assert.equal(abierto.has_password, false);

  assert.equal(serializeMessage(null), null);
});

test('GET /admin redirects visitors without a session back to the landing page', async () => {
  const response = await request(app).get('/admin');

  assert.equal(response.statusCode, 302);
  assert.equal(response.headers.location, '/');
});

test('el panel conserva los datos de perfil y crea enlaces públicos absolutos', async (t) => {
  const client = await pool.connect();
  const appUrlAnterior = process.env.APP_URL;
  try {
    await client.query('BEGIN');
    // Las peticiones HTTP usan la misma transacción que los datos de prueba.
    t.mock.method(pool, 'query', client.query.bind(client));
    const username = randomUUID();
    const { rows: [usuario] } = await client.query<{ id: number }>(
      `INSERT INTO goldenmessages.users (username, email, password_hash, verificado, username_public)
       VALUES ($1, $2, 'test', true, 'Luna') RETURNING id`, [username, `${username}@example.com`]
    );
    const cookie = `jwt=${jwt.sign({ id: usuario.id }, getJwtSecret())}`;
    const rutaPerfil = `/api/user/${usuario.id}`;
    await request(app).put(rutaPerfil).set('Cookie', cookie)
      .send({ username_public: 'Luna', name: 'Ana', banner_bg1: '#123456' }).expect(200);
    const { body: { user: [perfil] } } = await request(app).get(rutaPerfil).set('Cookie', cookie).expect(200);
    assert.equal(perfil.name, 'Ana');
    assert.equal(perfil.banner_bg1, '#123456');
    assert.equal(perfil.username_public_share, false);
    assert.ok(!('password_hash' in perfil) && !('token_verificacion' in perfil));

    process.env.APP_URL = 'https://mensajes.example';
    const { body } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ title: 'Hola', user_id: usuario.id, status: true, compartido: false }).expect(200);
    const url = new URL(body.link);
    const { rows: [guardado] } = await client.query(
      'SELECT hash_link_id, qr_code FROM goldenmessages.messages WHERE id = $1', [body.message.id]
    );
    assert.equal(url.origin, process.env.APP_URL);
    assert.equal(url.pathname, '/views_message');
    assert.equal(url.searchParams.get('id_messagge'), guardado.hash_link_id);
    assert.match(body.qrUrl, /^data:image\/png;base64,/);
    assert.equal(body.qrUrl, guardado.qr_code);
  } finally {
    if (appUrlAnterior === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = appUrlAnterior;
    t.mock.restoreAll();
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
});
