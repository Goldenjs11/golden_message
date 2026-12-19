import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';

test('GET /api/messagesone/:id/reactions exige sesión', async () => {
  await request(app).get('/api/messagesone/1/reactions').expect(401);
});

// Crea mensajes reales (el servicio usa transacciones) y los borra al final en cascada.
test('el creador ve las reacciones y comentarios de su mensaje; nadie más puede', async () => {
  const appUrlAnterior = process.env.APP_URL;
  process.env.APP_URL = 'https://mensajes.example';
  const usuarios: number[] = [];

  async function crearUsuario(): Promise<{ id: number; cookie: string }> {
    const username = randomUUID();
    const { rows: [usuario] } = await pool.query<{ id: number }>(
      `INSERT INTO goldenmessages.users (username, email, password_hash, verificado)
       VALUES ($1, $2, 'test', true) RETURNING id`, [username, `${username}@example.com`]
    );
    usuarios.push(usuario.id);
    return { id: usuario.id, cookie: `jwt=${jwt.sign({ id: usuario.id }, getJwtSecret())}` };
  }

  try {
    const ana = await crearUsuario();
    const otro = await crearUsuario();
    for (const id of ['abc', '0', '1.5', '2147483648']) {
      await request(app).get(`/api/messagesone/${id}/reactions`).set('Cookie', ana.cookie).expect(400);
    }

    const { body: creado } = await request(app).post('/api/message').set('Cookie', ana.cookie)
      .send({ title: 'Para ti', user_id: ana.id, status: true, compartido: false, viewsLimit: 3 }).expect(200);
    const id: number = creado.message.id;
    const { rows: [{ hash_link_id: hash }] } = await pool.query<{ hash_link_id: string }>(
      'SELECT hash_link_id FROM goldenmessages.messages WHERE id = $1', [id]
    );

    // Sin reacciones todavía.
    const { body: vacio } = await request(app).get(`/api/messagesone/${id}/reactions`).set('Cookie', ana.cookie).expect(200);
    assert.equal(vacio.total, 0);
    assert.deepEqual(vacio.reactions, []);
    assert.deepEqual(vacio.counts, { like: 0, love: 0, smile: 0, clap: 0, star: 0 });

    // Tres visitantes distintos (otro navegador = otro visitante) reaccionan por el enlace público.
    await request(app).post(`/api/message/${encodeURIComponent(hash)}/reactions`).set('User-Agent', 'navegador-1')
      .send({ reactionType: 'love', viewerName: '  Luis  ', comment: '¡Me encantó!' }).expect(201);
    await request(app).post(`/api/message/${encodeURIComponent(hash)}/reactions`).set('User-Agent', 'navegador-2')
      .send({ reactionType: 'love' }).expect(201);
    await request(app).post(`/api/message/${encodeURIComponent(hash)}/reactions`).set('User-Agent', 'navegador-3')
      .send({ reactionType: 'clap', comment: 'Gracias' }).expect(201);

    const { body } = await request(app).get(`/api/messagesone/${id}/reactions`).set('Cookie', ana.cookie).expect(200);
    assert.equal(body.success, true);
    assert.equal(body.total, 3);
    assert.equal(body.totalComments, 2);
    assert.deepEqual(body.counts, { like: 0, love: 2, smile: 0, clap: 1, star: 0 });

    // La más reciente primero, con nombre y comentario.
    assert.equal(body.reactions[0].reactionType, 'clap');
    assert.equal(body.reactions[0].comment, 'Gracias');
    assert.equal(body.reactions[0].viewerName, null);
    const luis = body.reactions.find((r: { viewerName: string | null }) => r.viewerName === 'Luis');
    assert.ok(luis);
    assert.equal(luis.comment, '¡Me encantó!');
    assert.equal(luis.reactionType, 'love');

    // Nunca expone datos del visitante.
    for (const reaccion of body.reactions) {
      assert.deepEqual(Object.keys(reaccion).sort(), ['comment', 'createdAt', 'id', 'reactionType', 'updatedAt', 'viewerName']);
    }

    // Otra persona no puede leer las reacciones de un mensaje ajeno.
    await request(app).get(`/api/messagesone/${id}/reactions`).set('Cookie', otro.cookie).expect(403);
  } finally {
    if (appUrlAnterior === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = appUrlAnterior;
    if (usuarios.length > 0) {
      await pool.query('DELETE FROM goldenmessages.users WHERE id = ANY($1::int[])', [usuarios]);
    }
  }
});

test('la página de edición tiene la tarjeta de reacciones y su script la carga', () => {
  const html = readFileSync(new URL('../frontend/pages/admin/creacion mensajes.html', import.meta.url), 'utf8');
  assert.match(html, /id="reactionsCard"/);
  assert.match(html, /id="commentList"/);
  const script = readFileSync(new URL('../frontend/ts/admin/creacionmensajes.ts', import.meta.url), 'utf8');
  assert.match(script, /\/api\/messagesone\/\$\{encodeURIComponent\(id\)\}\/reactions/);
  // Los textos de visitantes se pintan con textContent, nunca con innerHTML.
  const pintar = script.slice(script.indexOf('function pintarReaccionesRecibidas'), script.indexOf('// 🔹 Redirección para editar los detalles'));
  assert.doesNotMatch(pintar, /innerHTML/);
});
