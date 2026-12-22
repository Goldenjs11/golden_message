import test from 'node:test';
import assert from 'node:assert/strict';
import { instanteColombia, isMessageExpired } from '../backend/src/utils/messageAccess.ts';

// pg entrega un TIMESTAMP como Date con la hora guardada en la zona del servidor.
const guardada = () => new Date(2026, 11, 23, 7, 0);

test('la hora guardada se interpreta como hora de Colombia en cualquier zona del servidor', () => {
  const zona = process.env.TZ;
  try {
    for (const tz of ['UTC', 'America/Bogota', 'America/New_York']) {
      process.env.TZ = tz;
      assert.equal(instanteColombia(guardada())?.toISOString(), '2026-12-23T12:00:00.000Z', tz);
      assert.equal(instanteColombia('2026-12-23 07:00:00')?.toISOString(), '2026-12-23T12:00:00.000Z', tz);
    }
  } finally {
    if (zona === undefined) delete process.env.TZ;
    else process.env.TZ = zona;
  }
  assert.equal(instanteColombia('2026-12-23T07:00:00.000Z')?.toISOString(), '2026-12-23T07:00:00.000Z');
  assert.equal(instanteColombia(null), null);
  assert.equal(instanteColombia('no es fecha'), null);
});

test('un mensaje caduca a su hora de Colombia, no cinco horas antes', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T11:59:00Z') });
  assert.equal(isMessageExpired({ expires_at: guardada() }), false);
  t.mock.timers.setTime(Date.parse('2026-12-23T12:00:00Z'));
  assert.equal(isMessageExpired({ expires_at: guardada() }), true);
});
