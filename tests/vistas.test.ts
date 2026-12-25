import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { vistasRestantes, vistasAgotadas } from '../backend/src/utils/messageAccess.ts';
import { parseViewsLimit } from '../backend/src/validators/validators.ts';

test('un mensaje sin límite de vistas nunca se agota', () => {
  assert.equal(vistasRestantes({ max_views: null, views_count: 0 }), null);
  assert.equal(vistasRestantes({ max_views: null, views_count: 500 }), null);
  assert.equal(vistasAgotadas({ max_views: null, views_count: 500 }), false);

  assert.equal(vistasRestantes({ max_views: 3, views_count: 1 }), 2);
  assert.equal(vistasAgotadas({ max_views: 3, views_count: 2 }), false);
  assert.equal(vistasAgotadas({ max_views: 3, views_count: 3 }), true);
  assert.equal(vistasRestantes({ max_views: 3, views_count: 7 }), 0);
});

test('parseViewsLimit trata el valor vacío como sin límite y exige enteros positivos', () => {
  assert.equal(parseViewsLimit(undefined), null);
  assert.equal(parseViewsLimit(null), null);
  assert.equal(parseViewsLimit('  '), null);
  assert.equal(parseViewsLimit(5), 5);
  assert.equal(parseViewsLimit('5'), 5);
  for (const invalido of [0, -1, 1.5, '0', 'abc', '2x', 2147483648, true]) {
    assert.equal(parseViewsLimit(invalido), undefined, String(invalido));
  }
});

// Las aperturas concurrentes usan conexiones independientes y necesitan datos confirmados.
async function conUsuario(fn: (client: PoolClient, userId: number) => Promise<void>): Promise<void> {
  const client = await pool.connect();
  try {
    const userId = await crearUsuario(client);
    try {
      await fn(client, userId);
    } finally {
      await client.query('DELETE FROM goldenmessages.users WHERE id = $1', [userId]);
    }
  } finally {
    client.release();
  }
}

async function crearUsuario(client: PoolClient): Promise<number> {
  const username = randomUUID();
  const { rows: [usuario] } = await client.query<{ id: number }>(
    `INSERT INTO goldenmessages.users (username, email, password_hash, verificado)
     VALUES ($1, $2, 'test', true) RETURNING id`, [username, `${username}@example.com`]
  );
  return usuario.id;
}

async function crearMensaje(
  client: PoolClient,
  userId: number,
  { maxViews, viewsCount = 0, password = null }: { maxViews: number | null; viewsCount?: number; password?: string | null }
): Promise<{ id: number; hash: string }> {
  const hash = randomUUID();
  const passwordHash = password ? await bcryptjs.hash(password, 4) : null;
  const { rows: [mensaje] } = await client.query<{ id: number }>(
    `INSERT INTO goldenmessages.messages (user_id, title, max_views, views_count, password, hash_link_id)
     VALUES ($1, 'Prueba', $2, $3, $4, $5) RETURNING id`,
    [userId, maxViews, viewsCount, passwordHash, hash]
  );
  await client.query(
    `INSERT INTO goldenmessages.message_details (message_id, detail, position, priority)
     VALUES ($1, 'Hola', '1', 1)`, [mensaje.id]
  );
  return { id: mensaje.id, hash };
}

async function vistasDe(client: PoolClient, id: number): Promise<{ views_count: number; registradas: number }> {
  const { rows: [fila] } = await client.query<{ views_count: number; registradas: number }>(
    `SELECT views_count,
            (SELECT COUNT(*)::int FROM goldenmessages.message_views WHERE message_id = $1) AS registradas
     FROM goldenmessages.messages WHERE id = $1`, [id]
  );
  return fila;
}

test('abrir la página no cuenta como vista ni entrega las partes', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: 2 });

    for (let i = 0; i < 3; i++) {
      const { body } = await request(app).get(`/api/message/${hash}`).expect(200);
      assert.equal(body.vistasRestantes, 2);
      assert.equal(body.content.message.title, 'Prueba');
      assert.ok(!('messagedetails' in body.content), 'las partes solo llegan al abrir el mensaje');
    }

    assert.deepEqual(await vistasDe(client, id), { views_count: 0, registradas: 0 });
  });
});

test('abrir los detalles cuenta la vista y respeta el límite', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: 1 });

    const { body } = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(200);
    assert.equal(body.vistasRestantes, 0);
    assert.equal(body.messagedetails.length, 1);
    assert.equal(body.messagedetails[0].detail, 'Hola');
    assert.deepEqual(await vistasDe(client, id), { views_count: 1, registradas: 1 });

    const pagina = await request(app).get(`/api/message/${hash}`).expect(403);
    assert.equal(pagina.body.error, 'Este mensaje ya no está disponible');
    const abrir = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(403);
    assert.equal(abrir.body.messagedetails, undefined);
    assert.deepEqual(await vistasDe(client, id), { views_count: 1, registradas: 1 });
  });
});

test('un mensaje cerrado muestra su tema y quién lo envía, pero no el contenido', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: null });
    await client.query(
      "UPDATE goldenmessages.messages SET theme = 'sakura', start_date = NOW() + INTERVAL '2 days' WHERE id = $1", [id]);
    await client.query("UPDATE goldenmessages.users SET username_public = 'Golden' WHERE id = $1", [userId]);

    const anonimo = await request(app).get(`/api/message/${hash}`).expect(403);
    assert.ok(anonimo.body.disponible_en);
    assert.equal(anonimo.body.portada.theme, 'sakura');
    assert.equal(anonimo.body.portada.banerUser, undefined, 'sin permiso no se revela el nombre');

    await client.query('UPDATE goldenmessages.users SET username_public_share = true WHERE id = $1', [userId]);
    const { body } = await request(app).get(`/api/message/${hash}`).expect(403);
    assert.equal(body.portada.banerUser.username_public, 'Golden');
    assert.deepEqual(Object.keys(body.portada).sort(), ['banerUser', 'theme']);
    assert.equal(body.content, undefined);
  });
});

test('la página del mensaje y la del contenedor salen con su tema puesto', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: null });
    const pagina = async (ruta: string) => (await request(app).get(ruta).expect(200).expect('Content-Type', /html/)).text;
    const tema = /<body [^>]*data-gm-msg-theme="([^"]*)"/;

    assert.doesNotMatch(await pagina(`/views_message?id_messagge=${hash}`), tema);
    await client.query("UPDATE goldenmessages.messages SET theme = 'sakura' WHERE id = $1", [id]);
    assert.equal(tema.exec(await pagina(`/views_message?id_messagge=${hash}`))?.[1], 'sakura');

    const hashContenedor = randomUUID();
    await client.query(
      `INSERT INTO goldenmessages.message_containers (user_id, title, theme, hash_link_id, link, qr_code)
       VALUES ($1, 'Prueba', 'vaporwave', $2, 'x', 'x')`, [userId, hashContenedor]);
    assert.equal(tema.exec(await pagina(`/contenedor?id=${hashContenedor}`))?.[1], 'vaporwave');

    // Enlaces sin id, desconocidos o repetidos: la página se sirve sin tema.
    for (const consulta of ['', '?id_messagge=no-existe', '?id_messagge=a&id_messagge=b']) {
      assert.doesNotMatch(await pagina(`/views_message${consulta}`), tema);
    }
    assert.deepEqual(await vistasDe(client, id), { views_count: 0, registradas: 0 });
  });
});

test('un mensaje sin límite de vistas se puede abrir las veces que se quiera', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: null });

    const pagina = await request(app).get(`/api/message/${hash}`).expect(200);
    assert.equal(pagina.body.vistasRestantes, null);

    for (let i = 0; i < 4; i++) {
      const { body } = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(200);
      assert.equal(body.vistasRestantes, null);
      assert.equal(body.messagedetails.length, 1);
    }
    // Las vistas se siguen contando para las estadísticas del creador.
    assert.deepEqual(await vistasDe(client, id), { views_count: 4, registradas: 4 });
  });
});

test('un mensaje sin vistas con contraseña se abre con ella sin consumir vistas', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: 1, viewsCount: 1, password: 'secreta' });

    const sinPassword = await request(app).get(`/api/message/${hash}`).expect(403);
    assert.equal(sinPassword.body.requierePassword, true);
    await request(app).post(`/api/message/${hash}`).send({ password: 'mala' }).expect(401);
    await request(app).post(`/api/message/${hash}`).send({ password: 'secreta' }).expect(200);

    const abrirSin = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(403);
    assert.equal(abrirSin.body.requierePassword, true);
    const { body } = await request(app).post(`/api/message/${hash}/abrir`).send({ password: 'secreta' }).expect(200);
    assert.equal(body.messagedetails.length, 1);
    assert.deepEqual(await vistasDe(client, id), { views_count: 1, registradas: 1 });
  });
});

test('crear y editar un mensaje con el límite vacío lo deja sin límite', async (t) => {
  const appUrlAnterior = process.env.APP_URL;
  process.env.APP_URL = 'https://mensajes.example';
  t.after(() => {
    if (appUrlAnterior === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = appUrlAnterior;
  });
  await conUsuario(async (client, userId) => {
    const cookie = `jwt=${jwt.sign({ id: userId }, getJwtSecret())}`;

    await request(app).post('/api/message').set('Cookie', cookie)
      .send({ title: 'Hola', user_id: userId, status: true, compartido: false, viewsLimit: 0 }).expect(400);
    const { body } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ title: 'Hola', user_id: userId, status: true, compartido: false, viewsLimit: '' }).expect(200);
    assert.equal(body.message.max_views, null);

    const cambios = { title: 'Hola', expiresAt: '2099-01-01T00:00', status: true, compartido: false };
    const conLimite = await request(app).put(`/api/messagesupdate/${body.message.id}`).set('Cookie', cookie)
      .send({ ...cambios, viewsLimit: '3' }).expect(200);
    assert.equal(conLimite.body.data.max_views, 3);
    const omitido = await request(app).put(`/api/messagesupdate/${body.message.id}`).set('Cookie', cookie)
      .send({ ...cambios, status: false }).expect(200);
    assert.equal(omitido.body.data.max_views, 3);
    assert.equal(omitido.body.data.estado, false);
    const sinLimite = await request(app).put(`/api/messagesupdate/${body.message.id}`).set('Cookie', cookie)
      .send({ ...cambios, viewsLimit: '' }).expect(200);
    assert.equal(sinLimite.body.data.max_views, null);
    await request(app).put(`/api/messagesupdate/${body.message.id}`).set('Cookie', cookie)
      .send({ ...cambios, viewsLimit: 'muchas' }).expect(400);
  });
});

test('dos aperturas concurrentes solo consumen una última vista', async () => {
  await conUsuario(async (client, userId) => {
    const { id, hash } = await crearMensaje(client, userId, { maxViews: 1 });
    const abrir = () => request(app).post(`/api/message/${hash}/abrir`).send({});
    const respuestas = await Promise.all([abrir(), abrir()]);
    assert.deepEqual(respuestas.map(r => r.status).sort(), [200, 403]);
    assert.deepEqual(await vistasDe(client, id), { views_count: 1, registradas: 1 });
  });
});
