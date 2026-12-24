import { readFileSync } from 'node:fs';
import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export const query = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await pool.query(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
}

export async function audit({ actor, action, deviceId = null, ip = null, details = {} }) {
  await pool.query(
    'INSERT INTO audit_logs (actor, action, device_id, ip, details) VALUES ($1, $2, $3, $4, $5)',
    [actor, action, deviceId, ip, details],
  );
}

export function startMaintenance() {
  const timer = setInterval(() => {
    pool
      .query(`DELETE FROM request_nonces WHERE seen_at < now() - interval '10 minutes'`)
      .catch((err) => console.error('nonce cleanup failed', err));
  }, 10 * 60_000);
  timer.unref();
}
