import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { validateContainerPayload, CONTAINER_MAX_MESSAGES } from '../backend/src/validators/validators.ts';

test('validateContainerPayload exige título y una lista ordenada de mensajes sin repetidos', () => {
  assert.equal(validateContainerPayload(null).ok, false);
  assert.equal(validateContainerPayload({ title: 'A', message_ids: [1] }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [] }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [1, 1] }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: ['1'] }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [0] }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [1], estado: 'si' }).ok, false);
  assert.equal(validateContainerPayload({ title: 'x'.repeat(151), message_ids: [1] }).ok, false);
  const demasiados = Array.from({ length: CONTAINER_MAX_MESSAGES + 1 }, (_, i) => i + 1);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: demasiados }).ok, false);

  const ok = validateContainerPayload({ title: '  Cumple  ', description: '  ', message_ids: [3, 1, 2] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { title: 'Cumple', description: null, estado: true, theme: undefined, messageIds: [3, 1, 2] });

  // Apariencia: solo temas del catálogo; vacío = clásico (NULL).
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [1], theme: 'inventado' }).ok, false);
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [1], theme: 'neon' }).value?.theme, 'neon');
  assert.equal(validateContainerPayload({ title: 'Cumple', message_ids: [1], theme: '' }).value?.theme, null);
});

test('las rutas de gestión de contenedores exigen sesión', async () => {
  await request(app).get('/api/containers').expect(401);
  await request(app).post('/api/containers').send({ title: 'x', message_ids: [1] }).expect(401);
  await request(app).put('/api/containers/1').send({ title: 'x', message_ids: [1] }).expect(401);
  await request(app).delete('/api/containers/1').expect(401);
});

test('GET /api/container/:hash es público y responde 404 si no existe', async () => {
  const response = await request(app).get('/api/container/no-existe');
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
});

test('GET /contenedor sirve la vista pública del contenedor', async () => {
  const response = await request(app).get('/contenedor?id=abc').expect(200);
  assert.match(response.text, /\/js\/contenedor\.js/);
});

// El servicio usa transacciones con pool.connect(), así que este test guarda datos
// de verdad y los borra al final (los usuarios se eliminan en cascada).
test('un contenedor agrupa mensajes propios, se comparte por QR y no consume vistas', async () => {
  const appUrlAnterior = process.env.APP_URL;
  process.env.APP_URL = 'https://mensajes.example';
  const usuarios: number[] = [];

  async function crearUsuario(): Promise<{ id: number; cookie: string }> {
    const username = randomUUID();
    const { rows: [usuario] } = await pool.query<{ id: number }>(
      `INSERT INTO goldenmessages.users (username, email, password_hash, verificado, username_public, username_public_share)
       VALUES ($1, $2, 'test', true, 'Ana', true) RETURNING id`, [username, `${username}@example.com`]
    );
    usuarios.push(usuario.id);
    return { id: usuario.id, cookie: `jwt=${jwt.sign({ id: usuario.id }, getJwtSecret())}` };
  }

  async function crearMensaje(cookie: string, userId: number, title: string, extra: Record<string, unknown> = {}): Promise<number> {
    const { body } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ title, user_id: userId, status: true, compartido: false, viewsLimit: 1, theme: 'romantic', ...extra }).expect(200);
    return body.message.id;
  }

  try {
    const ana = await crearUsuario();
    const otro = await crearUsuario();
    const m1 = await crearMensaje(ana.cookie, ana.id, 'Primero');
    const m2 = await crearMensaje(ana.cookie, ana.id, 'Segundo');
    const inactivo = await crearMensaje(ana.cookie, ana.id, 'Oculto', { status: false });
    const ajeno = await crearMensaje(otro.cookie, otro.id, 'Ajeno');

    // No se pueden meter mensajes de otra persona.
    const { body: rechazado } = await request(app).post('/api/containers').set('Cookie', ana.cookie)
      .send({ title: 'Cumple', message_ids: [m1, ajeno] }).expect(400);
    assert.match(rechazado.error, /creado tú/);

    // Crear: devuelve enlace y QR propios, en el orden pedido.
    const { body: creado } = await request(app).post('/api/containers').set('Cookie', ana.cookie)
      .send({ title: 'Cumple', description: 'Para ti', theme: 'birthday', message_ids: [m2, inactivo, m1] }).expect(201);
    const contenedor = creado.container;
    assert.equal(contenedor.theme, 'birthday');
    assert.deepEqual(contenedor.message_ids, [m2, inactivo, m1]);
    assert.match(contenedor.qr_code, /^data:image\/png;base64,/);
    assert.equal(contenedor.link, `https://mensajes.example/contenedor?id=${contenedor.hash_link_id}`);
    assert.match(contenedor.hash_link_id, /^[A-Za-z0-9_-]{24}$/);

    // Listado: solo los contenedores propios, con los mensajes propios disponibles.
    const { body: listado } = await request(app).get('/api/containers').set('Cookie', ana.cookie).expect(200);
    assert.deepEqual(listado.containers.map((c: { id: number }) => c.id), [contenedor.id]);
    assert.deepEqual(listado.messages.map((m: { id: number }) => m.id).sort(), [m1, m2, inactivo].sort());
    const { body: listadoOtro } = await request(app).get('/api/containers').set('Cookie', otro.cookie).expect(200);
    assert.equal(listadoOtro.containers.length, 0);

    // Vista pública: sin sesión, en orden, sin el mensaje inactivo y sin gastar vistas.
    const { body: publico } = await request(app).get(`/api/container/${contenedor.hash_link_id}`).expect(200);
    assert.equal(publico.content.title, 'Cumple');
    assert.equal(publico.content.description, 'Para ti');
    assert.equal(publico.content.theme, 'birthday');
    assert.equal(publico.content.banerUser.username_public, 'Ana');
    assert.deepEqual(publico.content.messages.map((m: { title: string }) => m.title), ['Segundo', 'Primero']);
    assert.equal(publico.content.messages[0].theme, 'romantic');
    assert.equal(typeof publico.content.messages[0].hash_link_id, 'string');
    assert.equal(publico.content.messages[0].id, undefined);
    const { rows: vistas } = await pool.query<{ views_count: number }>(
      'SELECT views_count FROM goldenmessages.messages WHERE id = ANY($1::int[])', [[m1, m2]]
    );
    assert.deepEqual(vistas.map((v) => v.views_count), [0, 0]);

    // Solo el dueño puede editar o eliminar.
    await request(app).put(`/api/containers/${contenedor.id}`).set('Cookie', otro.cookie)
      .send({ title: 'Robado', message_ids: [ajeno] }).expect(403);
    await request(app).delete(`/api/containers/${contenedor.id}`).set('Cookie', otro.cookie).expect(403);
    await request(app).put('/api/containers/999999999').set('Cookie', ana.cookie)
      .send({ title: 'Nada', message_ids: [m1] }).expect(404);

    // Editar: cambia título, orden y estado; el enlace y el QR se conservan.
    const { body: editado } = await request(app).put(`/api/containers/${contenedor.id}`).set('Cookie', ana.cookie)
      .send({ title: 'Cumple 30', message_ids: [m1], estado: false }).expect(200);
    assert.equal(editado.container.title, 'Cumple 30');
    assert.deepEqual(editado.container.message_ids, [m1]);
    assert.equal(editado.container.hash_link_id, contenedor.hash_link_id);
    assert.equal(editado.container.qr_code, contenedor.qr_code);

    // El tema se conserva si no se envía y cambia si se envía.
    assert.equal(editado.container.theme, 'birthday');
    const { body: retematizado } = await request(app).put(`/api/containers/${contenedor.id}`).set('Cookie', ana.cookie)
      .send({ title: 'Cumple 30', message_ids: [m1], estado: false, theme: 'galaxy' }).expect(200);
    assert.equal(retematizado.container.theme, 'galaxy');

    // Desactivado: la vista pública lo indica.
    const { body: desactivado } = await request(app).get(`/api/container/${contenedor.hash_link_id}`).expect(403);
    assert.equal(desactivado.disponible, false);

    // Eliminar: el QR deja de funcionar, pero los mensajes siguen existiendo.
    await request(app).delete(`/api/containers/${contenedor.id}`).set('Cookie', ana.cookie).expect(200);
    await request(app).get(`/api/container/${contenedor.hash_link_id}`).expect(404);
    const { rowCount } = await pool.query('SELECT 1 FROM goldenmessages.messages WHERE id = $1', [m1]);
    assert.equal(rowCount, 1);
  } finally {
    if (appUrlAnterior === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = appUrlAnterior;
    if (usuarios.length > 0) {
      await pool.query('DELETE FROM goldenmessages.users WHERE id = ANY($1::int[])', [usuarios]);
    }
  }
});
