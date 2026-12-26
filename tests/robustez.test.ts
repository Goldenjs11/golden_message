import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { enTransaccion } from '../backend/src/config/transaction.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { tocaAvisarBloqueado } from '../backend/src/controllers/message.controller.ts';
import { crearMailNotificacionVisualizacionSimple } from '../backend/src/utils/mail.service.ts';
import { errorEnFechas, parseBooleano } from '../backend/src/validators/validators.ts';

interface Usuario { id: number; cookie: string }

// Los datos se confirman (los controladores usan sus propias transacciones) y se borran al final.
async function conUsuarios(cuantos: number, fn: (usuarios: Usuario[]) => Promise<void>): Promise<void> {
  const usuarios: Usuario[] = [];
  try {
    for (let i = 0; i < cuantos; i++) {
      const username = randomUUID();
      const { rows: [{ id }] } = await pool.query<{ id: number }>(
        `INSERT INTO goldenmessages.users (username, email, password_hash, verificado, id_role)
         VALUES ($1, $2, 'test', true, 2) RETURNING id`, [username, `${username}@example.com`]);
      usuarios.push({ id, cookie: `jwt=${jwt.sign({ id }, getJwtSecret())}` });
    }
    await fn(usuarios);
  } finally {
    await pool.query('DELETE FROM goldenmessages.users WHERE id = ANY($1::int[])', [usuarios.map((u) => u.id)]);
  }
}

async function crearMensaje(userId: number, columnas: Record<string, unknown> = {}): Promise<{ id: number; hash: string }> {
  const hash = randomUUID();
  const datos: Record<string, unknown> = { user_id: userId, title: 'Prueba', hash_link_id: hash, estado: true, compartido: false, ...columnas };
  const claves = Object.keys(datos);
  const { rows: [{ id }] } = await pool.query<{ id: number }>(
    `INSERT INTO goldenmessages.messages (${claves.join(', ')})
     VALUES (${claves.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, Object.values(datos));
  return { id, hash };
}

const parte = { detail: 'Hola', position: 1, priority: 2, display_time: 3, font_size: '18', font_family: 'Arial' };

const partesDe = async (messageId: number): Promise<string[]> => {
  const { rows } = await pool.query<{ detail: string }>(
    'SELECT detail FROM goldenmessages.message_details WHERE message_id = $1 ORDER BY id', [messageId]);
  return rows.map((fila) => fila.detail);
};

test('nadie lista ni crea mensajes de otra cuenta enviando dos ids de usuario', async () => {
  await conUsuarios(2, async ([ana, beto]) => {
    await crearMensaje(ana.id, { title: 'Secreto de Ana' });
    const listar = (body: object) => request(app).post('/api/messages').set('Cookie', beto.cookie).send(body);

    await listar({ user_id: beto.id, idUsuario: ana.id, messageCompleto: true }).expect(403);
    await listar({ idUsuario: ana.id }).expect(403);
    const { body } = await listar({ user_id: ana.id, idUsuario: beto.id }).expect(200);
    assert.ok(!body.messages.some((m: { title: string }) => m.title === 'Secreto de Ana'));

    await request(app).post('/api/message').set('Cookie', beto.cookie)
      .send({ title: 'Suplantado', user_id: ana.id, idUsuario: beto.id }).expect(403);
  });
});

test('los mensajes que otros comparten solo se listan mientras se podrían abrir', async () => {
  await conUsuarios(2, async ([ana, beto]) => {
    const compartido = { compartido: true };
    const casos: [string, Record<string, unknown>][] = [
      ['abierto', {}],
      ['futuro', { start_date: '2099-01-01T00:00' }],
      ['vencido', { expires_at: '2020-01-01T00:00' }],
      ['sin vistas', { max_views: 1, views_count: 1 }],
      ['inactivo', { estado: false }]
    ];
    const marca = randomUUID();
    for (const [nombre, columnas] of casos) await crearMensaje(ana.id, { ...compartido, ...columnas, title: `${marca} ${nombre}` });

    const titulos = async (usuario: Usuario): Promise<string[]> => {
      const { body } = await request(app).post('/api/messages').set('Cookie', usuario.cookie)
        .send({ idUsuario: usuario.id }).expect(200);
      return body.messages.map((m: { title: string }) => m.title).filter((t: string) => t.startsWith(marca));
    };
    assert.deepEqual(await titulos(beto), [`${marca} abierto`]);
    assert.equal((await titulos(ana)).length, casos.length, 'quien los creó los ve todos');
  });
});

test('las partes se guardan todas o ninguna, en el orden enviado', async () => {
  await conUsuarios(1, async ([ana]) => {
    const { id, hash } = await crearMensaje(ana.id);
    const guardar = (details: object[]) => request(app).post('/api/details').set('Cookie', ana.cookie).send({ message_id: id, details });

    for (const mala of [{ display_time: '' }, { display_time: 2.5 }, { position: 0 }, { priority: 9 }]) {
      const { body } = await guardar([parte, { ...parte, ...mala }]).expect(400);
      assert.match(body.message, /tarjeta 2/);
    }
    // PostgreSQL rechaza el carácter nulo: falla la segunda y no debe quedar la primera.
    await guardar([parte, { ...parte, detail: 'mal\0' }]).expect(500);
    assert.deepEqual(await partesDe(id), []);

    const textos = Array.from({ length: 12 }, (_, i) => `Texto ${i + 1}`);
    await guardar(textos.map((detail) => ({ ...parte, detail }))).expect(201);
    assert.deepEqual(await partesDe(id), textos);
    const { body } = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(200);
    assert.deepEqual(body.messagedetails.map((d: { detail: string }) => d.detail), textos);
  });
});

test('un fallo al actualizar las partes conserva las que había', async () => {
  await conUsuarios(1, async ([ana]) => {
    const { id } = await crearMensaje(ana.id);
    const actualizar = (details: object[]) => request(app).put(`/api/updatedetails/${id}`).set('Cookie', ana.cookie).send({ details });

    await actualizar([{ ...parte, detail: 'Uno' }, { ...parte, detail: 'Dos' }]).expect(200);
    await actualizar([{ ...parte, detail: 'Nuevo' }, { ...parte, detail: 'mal\0' }]).expect(500);
    assert.deepEqual(await partesDe(id), ['Uno', 'Dos']);
    await actualizar([{ ...parte, display_time: 0 }]).expect(400);
    await actualizar([{ ...parte, detail: 'Tres' }]).expect(200);
    assert.deepEqual(await partesDe(id), ['Tres']);
  });
});

test('una conexión que se cae a mitad de una transacción no tumba el servidor', async () => {
  await assert.rejects(enTransaccion(async (client) => {
    const { rows: [{ pid }] } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await pool.query('SELECT pg_terminate_backend($1)', [pid]);
    // Tiempo para que llegue el corte: sin escuchador, aquí se detendría el proceso.
    await new Promise((listo) => setTimeout(listo, 100));
    await client.query('SELECT 1');
  }));
  const { rows: [{ uno }] } = await pool.query<{ uno: number }>('SELECT 1 AS uno');
  assert.equal(uno, 1);
});

test('cambiar de reacción conserva el nombre y el comentario ya guardados', async () => {
  await conUsuarios(1, async ([ana]) => {
    const { id, hash } = await crearMensaje(ana.id);
    const reaccionar = (body: object) => request(app).post(`/api/message/${hash}/reactions`).send(body).expect(201);
    await reaccionar({ reactionType: 'like', viewerName: 'Luz', comment: 'Qué lindo' });
    await reaccionar({ reactionType: 'love', viewerName: '', comment: '' });

    const { rows } = await pool.query(
      'SELECT reaction_type, viewer_name, comment FROM goldenmessages.message_reactions WHERE message_id = $1', [id]);
    assert.deepEqual(rows, [{ reaction_type: 'love', viewer_name: 'Luz', comment: 'Qué lindo' }]);
  });
});

test('un mensaje sin textos no gasta vistas', async () => {
  await conUsuarios(1, async ([ana]) => {
    const { id, hash } = await crearMensaje(ana.id, { max_views: 1 });
    const { body } = await request(app).post(`/api/message/${hash}/abrir`).send({}).expect(409);
    assert.match(body.error, /todavía no tiene contenido/);
    const { rows: [fila] } = await pool.query('SELECT views_count FROM goldenmessages.messages WHERE id = $1', [id]);
    assert.equal(fila.views_count, 0);
  });
});

test('la contraseña admite espacios y el aviso dice por qué se cerró el mensaje', async () => {
  await conUsuarios(1, async ([ana]) => {
    const conEspacio = await crearMensaje(ana.id, { password: await bcryptjs.hash('mi clave ', 4), expires_at: '2020-01-01T00:00' });
    const sinEspacio = await crearMensaje(ana.id, { password: await bcryptjs.hash('clave', 4), max_views: 1, views_count: 1 });
    const abrir = (hash: string, password?: string) => request(app).post(`/api/message/${hash}`).send({ password });

    assert.match((await abrir(conEspacio.hash).expect(403)).body.error, /ya venció/);
    assert.match((await abrir(sinEspacio.hash).expect(403)).body.error, /máximo de vistas/);
    await abrir(conEspacio.hash, 'mi clave ').expect(200);
    await abrir(sinEspacio.hash, 'clave ').expect(200);
    await abrir(sinEspacio.hash, 'otra').expect(401);
  });
});

test('editar solo algunos datos conserva el resto y las fechas deben ir en orden', async () => {
  await conUsuarios(1, async ([ana]) => {
    const { id } = await crearMensaje(ana.id, {
      start_date: '2026-01-02T03:04', link_song: 'https://www.youtube.com/embed/abcdefghijk', compartido: true
    });
    const editar = (cambios: object) => request(app).put(`/api/messagesupdate/${id}`).set('Cookie', ana.cookie)
      .send({ title: 'Nuevo', expiresAt: '2099-01-01T00:00', status: 'true', ...cambios });

    const { body: { data } } = await editar({}).expect(200);
    assert.ok(data.start_date);
    assert.equal(data.link_song, 'https://www.youtube.com/embed/abcdefghijk');
    assert.equal(data.compartido, true);

    const { body: vaciado } = await editar({ startDate: '', link_song: '' }).expect(200);
    assert.equal(vaciado.data.start_date, null);
    assert.equal(vaciado.data.link_song, null);

    await editar({ title: '   ' }).expect(400);
    await editar({ startDate: '2099-01-01T00:00' }).expect(400);
    await editar({ expiresAt: 'mañana' }).expect(400);
    await editar({ status: 'quizás' }).expect(400);
  });
});

test('errorEnFechas y parseBooleano distinguen vacío de no válido', () => {
  assert.equal(errorEnFechas('', null), null);
  assert.equal(errorEnFechas('2026-12-31T23:00', '2027-01-01T00:00'), null);
  assert.match(errorEnFechas('2027-01-01T00:00', '2026-12-31T23:00') ?? '', /posterior/);
  assert.match(errorEnFechas('ayer', undefined) ?? '', /no es válida/);
  assert.deepEqual([true, 'true', false, 'false', '', null, undefined, 1, 'x'].map(parseBooleano),
    [true, true, false, false, null, null, null, undefined, undefined]);
});

test('los avisos por correo no se repiten en cada recarga ni llevan HTML ajeno', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  assert.equal(tocaAvisarBloqueado(-1), true);
  assert.equal(tocaAvisarBloqueado(-1), false);
  assert.equal(tocaAvisarBloqueado(-2), true);
  t.mock.timers.tick(15 * 60 * 1000);
  assert.equal(tocaAvisarBloqueado(-1), true);

  const html = crearMailNotificacionVisualizacionSimple('Ana <b>', '<a href="https://malo.example">Premio</a>');
  assert.ok(!html.includes('<a href="https://malo.example"') && !html.includes('Ana <b>'));
  assert.ok(html.includes('&lt;a href=&quot;https://malo.example&quot;&gt;Premio&lt;/a&gt;'));
});

test('el correo del perfil no se cambia desde la API', async () => {
  await conUsuarios(1, async ([ana]) => {
    await request(app).put(`/api/user/${ana.id}`).set('Cookie', ana.cookie)
      .send({ username_public: 'Ana', email: 'otra@example.com' }).expect(200);
    const { rows: [fila] } = await pool.query('SELECT email, username_public FROM goldenmessages.users WHERE id = $1', [ana.id]);
    assert.equal(fila.username_public, 'Ana');
    assert.notEqual(fila.email, 'otra@example.com');
  });
});

test('si la base falla, una sesión válida recibe 500 y no la orden de iniciar sesión', async (t) => {
  t.mock.method(pool, 'query', async () => { throw new Error('sin conexión'); });
  const { status } = await request(app).get('/api/containers').set('Cookie', `jwt=${jwt.sign({ id: 1 }, getJwtSecret())}`);
  assert.equal(status, 500);
});

test('el listado dice cuáles son propios y no entrega el enlace de los ajenos', async () => {
  await conUsuarios(2, async ([ana, beto]) => {
    await pool.query("UPDATE goldenmessages.users SET username_public = 'Ana', username_public_share = true WHERE id = $1", [ana.id]);
    const { id } = await crearMensaje(ana.id, { compartido: true, link: 'https://x.example/1', qr_code: 'data:qr' });
    const ver = async (usuario: Usuario, messageCompleto?: boolean) => {
      const { body } = await request(app).post('/api/messages').set('Cookie', usuario.cookie)
        .send({ idUsuario: usuario.id, messageCompleto }).expect(200);
      const { propio, autor, link, qr_code } = body.messages.find((m: { id: number }) => m.id === id);
      return { propio, autor, link, qr_code };
    };
    assert.deepEqual(await ver(ana, true), { propio: true, autor: null, link: 'https://x.example/1', qr_code: 'data:qr' });
    assert.deepEqual(await ver(ana), { propio: true, autor: null, link: null, qr_code: null });
    assert.deepEqual(await ver(beto, true), { propio: false, autor: 'Ana', link: null, qr_code: null });
  });
});

test('los permisos llegan uno por módulo, sin los denegados y con el usuario de la sesión', async () => {
  await conUsuarios(1, async ([ana]) => {
    const pedir = async () => (await request(app).get('/api/permisos').set('Cookie', ana.cookie).expect(200)).body;
    const { rows: [modulo] } = await pool.query<{ id: number; nombre: string }>(
      `SELECT m.id, m.nombre FROM goldenmessages.permisos_modulos m
       JOIN goldenmessages.permisos_asignados pa ON pa.id_permiso_modulo = m.id
       WHERE pa.id_role = 2 AND pa.estado LIMIT 1`);
    const asignar = (estado: boolean) => pool.query(
      'INSERT INTO goldenmessages.permisos_asignados (id_permiso_modulo, id_usuario, estado) VALUES ($1, $2, $3)', [modulo.id, ana.id, estado]);
    const veces = async () => (await pedir()).permisos.filter((p: { nombre: string }) => p.nombre === modulo.nombre).length;

    assert.equal((await pedir()).usuario.id, ana.id);
    try {
      await asignar(true);
      assert.equal(await veces(), 1);
      await pool.query('DELETE FROM goldenmessages.permisos_asignados WHERE id_usuario = $1', [ana.id]);
      await asignar(false);
      assert.equal(await veces(), 0);
    } finally {
      await pool.query('DELETE FROM goldenmessages.permisos_asignados WHERE id_usuario = $1', [ana.id]);
    }
  });
});

test('un registro sin confirmar se puede repetir y el enlace usado dos veces sigue siendo válido', async (t) => {
  const claveAnterior = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 're_prueba';
  process.env.JWT_EXPIRATION ??= '1d';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'correo-1' }));
  const usuario = `U${randomUUID()}`;
  const correo = `${usuario}@Example.com`;
  const registrar = (cambios: object = {}) => request(app).post('/api/register')
    .send({ email: ` ${correo} `, user: `${usuario} `, password: 'secreta1', name: 'Ana', ...cambios });
  const guardado = async () => (await pool.query(
    'SELECT id, email, username, verificado, token_verificacion FROM goldenmessages.users WHERE LOWER(email) = LOWER($1)', [correo])).rows;
  try {
    await registrar().expect(200);
    const [primero] = await guardado();
    assert.equal(primero.email, correo.toLowerCase());
    assert.equal(primero.username, usuario);

    await registrar({ password: 'de-otra-persona' }).expect(409);
    // Venció el enlace: el mismo correo puede volver a empezar.
    await pool.query("UPDATE goldenmessages.users SET token_verificacion = 'vencido' WHERE id = $1", [primero.id]);
    await registrar({ password: 'nueva-clave' }).expect(200);
    const filas = await guardado();
    assert.equal(filas.length, 1);
    assert.equal(filas[0].id, primero.id);

    const ruta = `/verificar/${filas[0].token_verificacion}`;
    for (let i = 0; i < 2; i++) await request(app).get(ruta).expect('Location', '/login?verified=1');
    await registrar().expect(409);
    // El teclado del móvil cambia mayúsculas y añade espacios.
    await request(app).post('/api/login').send({ username: `${usuario.toLowerCase()} `, password: 'nueva-clave' }).expect(200);
  } finally {
    await pool.query('DELETE FROM goldenmessages.users WHERE LOWER(email) = LOWER($1)', [correo]);
    if (claveAnterior === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = claveAnterior;
  }
});

test('el perfil rechaza colores y tipos no válidos', async () => {
  await conUsuarios(1, async ([ana]) => {
    const guardar = (cambios: object) => request(app).put(`/api/user/${ana.id}`).set('Cookie', ana.cookie)
      .send({ username_public: 'Ana', ...cambios });
    await guardar({ banner_bg1: 'red; background:url(x)' }).expect(400);
    await guardar({ name: { a: 1 } }).expect(400);
    await guardar({ username_public: 'x'.repeat(81) }).expect(400);
    await guardar({ banner_bg1: '#A1b2C3', telefono: '' }).expect(200);
  });
});
