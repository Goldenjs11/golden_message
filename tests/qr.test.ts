import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import jsQRModulo from 'jsqr';
import { createCanvas, loadImage } from 'canvas';
import { app } from '../backend/src/server.ts';
import pool from '../backend/src/config/db.ts';
import { getJwtSecret } from '../backend/src/config/jwt.ts';
import { generarQr, isValidQrText, qrTextOrNull, QR_TEXT_MAX_LENGTH } from '../backend/src/utils/qr.ts';

// jsqr es CommonJS y exporta la función como module.exports; sus tipos la declaran como default.
const jsQR = jsQRModulo as unknown as typeof jsQRModulo.default;

const LINK = 'https://mensajes.example/views_message?id_messagge=%242b%2410%24abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ0123';

/** Lee un QR (data URL PNG) como lo haría la cámara de un teléfono. */
async function leerQr(dataUrl: string): Promise<{ texto: string | null; centro: Uint8ClampedArray }> {
  const imagen = await loadImage(dataUrl);
  const canvas = createCanvas(imagen.width, imagen.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imagen, 0, 0);
  const datos = ctx.getImageData(0, 0, imagen.width, imagen.height);
  const lado = Math.round(imagen.width * 0.1);
  const centro = ctx.getImageData(imagen.width / 2 - lado, imagen.height / 2 - lado / 2, lado * 2, lado).data;
  return { texto: jsQR(datos.data, datos.width, datos.height)?.data ?? null, centro };
}

/** Cuenta píxeles ni blancos ni negros: el texto dorado del centro. */
function pixelesDorados(pixeles: Uint8ClampedArray): number {
  let n = 0;
  for (let i = 0; i < pixeles.length; i += 4) {
    const [r, g, b] = [pixeles[i], pixeles[i + 1], pixeles[i + 2]];
    if (r > 200 && g > 120 && b < 80) n++;
  }
  return n;
}

test('el texto del QR se valida y normaliza', () => {
  for (const valido of [undefined, null, '', '   ', 'Golden', ' Golden ', 'a'.repeat(QR_TEXT_MAX_LENGTH), 'Te amo ❤️'.slice(0, 8)]) {
    assert.equal(isValidQrText(valido), true, String(valido));
  }
  for (const invalido of ['a'.repeat(QR_TEXT_MAX_LENGTH + 1), '💛'.repeat(6), 3, ['Golden'], { texto: 'x' }]) {
    assert.equal(isValidQrText(invalido), false, String(invalido));
  }
  assert.equal(qrTextOrNull('  Golden '), 'Golden');
  assert.equal(qrTextOrNull('   '), null);
  assert.equal(qrTextOrNull(undefined), null);
});

test('el QR con texto lleva el texto en el centro y sigue siendo legible', async () => {
  const sinTexto = await generarQr(LINK);
  const conTexto = await generarQr(LINK, 'Golden');
  const textoLargo = await generarQr(LINK, 'Feliz2027!');

  for (const qr of [sinTexto, conTexto, textoLargo]) {
    assert.match(qr, /^data:image\/png;base64,/);
  }

  const leidoSin = await leerQr(sinTexto);
  const leidoCon = await leerQr(conTexto);
  const leidoLargo = await leerQr(textoLargo);
  assert.equal(leidoSin.texto, LINK);
  assert.equal(leidoCon.texto, LINK);
  assert.equal(leidoLargo.texto, LINK);

  assert.equal(pixelesDorados(leidoSin.centro), 0);
  assert.ok(pixelesDorados(leidoCon.centro) > 50, 'el texto dorado no aparece en el centro');
  assert.ok(pixelesDorados(leidoLargo.centro) > 20, 'el texto largo no aparece en el centro');

  // Solo espacios equivale a no poner texto.
  assert.equal(await generarQr(LINK, '   '), sinTexto);
});

test('POST /api/message guarda el QR con el texto pedido y rechaza textos inválidos', async (t) => {
  const client = await pool.connect();
  const appUrlAnterior = process.env.APP_URL;
  try {
    await client.query('BEGIN');
    t.mock.method(pool, 'query', client.query.bind(client));
    process.env.APP_URL = 'https://mensajes.example';

    const username = randomUUID();
    const { rows: [usuario] } = await client.query<{ id: number }>(
      `INSERT INTO goldenmessages.users (username, email, password_hash, verificado)
       VALUES ($1, $2, 'test', true) RETURNING id`, [username, `${username}@example.com`]
    );
    const cookie = `jwt=${jwt.sign({ id: usuario.id }, getJwtSecret())}`;
    const base = { title: 'Feliz cumple', user_id: usuario.id, status: true, compartido: false, viewsLimit: 5 };

    await request(app).post('/api/message').set('Cookie', cookie)
      .send({ ...base, nameQr: 'a'.repeat(QR_TEXT_MAX_LENGTH + 1) }).expect(400);
    await request(app).post('/api/message').set('Cookie', cookie)
      .send({ ...base, nameQr: 42 }).expect(400);

    // Un enlace que excede la capacidad del QR no debe dejar un mensaje incompleto.
    process.env.APP_URL = `https://mensajes.example/${'a'.repeat(4000)}/`;
    await request(app).post('/api/message').set('Cookie', cookie).send({ ...base, nameQr: 'Golden' }).expect(500);
    const { rowCount } = await client.query('SELECT id FROM goldenmessages.messages WHERE user_id = $1', [usuario.id]);
    assert.equal(rowCount, 0);
    process.env.APP_URL = 'https://mensajes.example';

    const { body: conTexto } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ ...base, nameQr: ' Golden ' }).expect(200);
    const { body: sinTexto } = await request(app).post('/api/message').set('Cookie', cookie)
      .send({ ...base, nameQr: '' }).expect(200);

    const { rows } = await client.query<{ id: number; link: string; qr_code: string }>(
      'SELECT id, link, qr_code FROM goldenmessages.messages WHERE id = ANY($1) ORDER BY id',
      [[conTexto.message.id, sinTexto.message.id]]
    );
    const guardadoCon = rows.find((r) => r.id === conTexto.message.id)!;
    const guardadoSin = rows.find((r) => r.id === sinTexto.message.id)!;

    // Lo que devuelve la API es lo que queda guardado (y lo que ve el panel y la vista pública).
    assert.equal(conTexto.qrUrl, guardadoCon.qr_code);
    assert.equal(sinTexto.qrUrl, guardadoSin.qr_code);

    const leidoCon = await leerQr(guardadoCon.qr_code);
    const leidoSin = await leerQr(guardadoSin.qr_code);
    assert.equal(leidoCon.texto, guardadoCon.link);
    assert.equal(leidoSin.texto, guardadoSin.link);
    assert.ok(pixelesDorados(leidoCon.centro) > 50, 'el QR guardado no lleva el texto');
    assert.equal(pixelesDorados(leidoSin.centro), 0);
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
