import pool from './db.ts';
import type { PoolClient } from 'pg';

export async function enTransaccion<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  // El pool solo escucha los errores de las conexiones libres. Sin este escuchador, un
  // corte con PostgreSQL a mitad de una transacción detendría el servidor entero.
  let errorConexion: Error | undefined;
  const alCaer = (error: Error) => { errorConexion = error; };
  client.on('error', alCaer);
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK').catch((e: Error) => { errorConexion ??= e; });
    throw error;
  } finally {
    client.off('error', alCaer);
    // Con error, el pool descarta la conexión en vez de reutilizarla.
    client.release(errorConexion);
  }
}
