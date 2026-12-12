import fs from 'node:fs';
import path from 'node:path';
import { pool } from './db';

async function main() {
  await pool.query(`CREATE TABLE IF NOT EXISTS xtv_schema_migrations (
    filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  const dir = path.resolve(__dirname, '../migrations');
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
  for (const filename of files) {
    const exists = await pool.query('SELECT 1 FROM xtv_schema_migrations WHERE filename=$1', [filename]);
    if (exists.rowCount) continue;
    const sql = fs.readFileSync(path.join(dir, filename), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO xtv_schema_migrations(filename) VALUES($1)', [filename]);
      await client.query('COMMIT');
      console.log('[xtouchvibe] migration applied:', filename);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
}
main().catch((error) => { console.error('[xtouchvibe] migration failed', error); process.exitCode = 1; })
  .finally(() => pool.end());
