import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { pool, query, withTransaction, closePool } from './pool';
import { env } from '../config/env';
import { log } from '../utils/logger';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

async function ensureMigrationsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

async function appliedSet(): Promise<Set<string>> {
  const { rows } = await query<{ filename: string }>('SELECT filename FROM schema_migrations');
  return new Set(rows.map((r) => r.filename));
}

async function runMigrations() {
  await ensureMigrationsTable();
  const applied = await appliedSet();
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [file]);
    });
    log.info('migration applied', { file });
  }
}

async function seedSuperAdmin() {
  const { rows } = await query<{ count: string }>('SELECT count(*)::text AS count FROM users');
  if (parseInt(rows[0].count, 10) > 0) {
    log.info('seed skipped: users already exist');
    return;
  }
  // Refuse to create the first Super Admin with the known in-source default password.
  // The operator must set an explicit, non-trivial SEED_ADMIN_PASSWORD before first seed.
  const provided = process.env.SEED_ADMIN_PASSWORD ?? '';
  if (provided.trim() === '') {
    throw new Error('Refusing to seed Super Admin with a default password. Set SEED_ADMIN_PASSWORD (min 12 chars) in .env before the first migrate.');
  }
  if (provided.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters.');
  }
  const hash = await bcrypt.hash(provided, 12);
  await query(
    `INSERT INTO users(username, display_name, role, status, password_hash)
     VALUES ($1, $2, 'super_admin', 'active', $3)`,
    [env.seedAdmin.username, 'Super Admin', hash]
  );
  log.info('seeded super_admin', { username: env.seedAdmin.username });
}

async function main() {
  try {
    await runMigrations();
    await seedSuperAdmin();
    log.info('migrate: done');
  } catch (err) {
    log.error('migrate: failed', { error: (err as Error).message });
    process.exitCode = 1;
  } finally {
    await closePool().catch(() => undefined);
    await pool.end().catch(() => undefined);
  }
}

main();
