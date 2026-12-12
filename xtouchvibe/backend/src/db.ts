import { Pool } from 'pg';
import { config } from './config';

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: config.NODE_ENV === 'production' && process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined
});
pool.on('error', (error) => console.error('[xtouchvibe:db] idle client error', error.message));
