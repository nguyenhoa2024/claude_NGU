import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root (one level above backend/)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
// Also allow backend-local .env as fallback (does not override)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

const ENCRYPTION_KEY = req('ENCRYPTION_KEY');
if (ENCRYPTION_KEY === 'CHANGE_ME' || Buffer.from(ENCRYPTION_KEY, 'hex').length !== 32) {
  throw new Error('ENCRYPTION_KEY must be 32 bytes (64 hex chars) and not the placeholder.');
}
const JWT_SECRET = req('JWT_SECRET');
if (JWT_SECRET === 'CHANGE_ME' || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 chars and not the placeholder.');
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: (process.env.NODE_ENV ?? 'development') === 'production',
  host: process.env.HOST ?? '0.0.0.0',
  port: parseInt(process.env.PORT ?? '8000', 10),

  pg: {
    host: process.env.PGHOST ?? '127.0.0.1',
    port: parseInt(process.env.PGPORT ?? '54330', 10),
    user: req('PGUSER', 'iphone_admin'),
    password: process.env.PGPASSWORD ?? '',
    database: req('PGDATABASE', 'iphone_manager'),
  },

  jwtSecret: JWT_SECRET,
  sessionTtlHours: parseInt(process.env.SESSION_TTL_HOURS ?? '12', 10),

  encryptionKey: Buffer.from(ENCRYPTION_KEY, 'hex'),
  encryptionKeyVersion: parseInt(process.env.ENCRYPTION_KEY_VERSION ?? '1', 10),

  seedAdmin: {
    username: process.env.SEED_ADMIN_USERNAME ?? 'admin',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe!2026',
  },

  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  tls: {
    cert: process.env.TLS_CERT_FILE ?? '',
    key: process.env.TLS_KEY_FILE ?? '',
  },
  get isTls(): boolean {
    return !!(process.env.TLS_CERT_FILE && process.env.TLS_KEY_FILE);
  },
};
