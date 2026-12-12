import http from 'http';
import https from 'https';
import fs from 'fs';
import { createApp } from './app';
import { env } from './config/env';
import { initSocket } from './realtime/socket';
import { attachRcRelay } from './realtime/rc-relay';
import { pool } from './db/pool';
import { log } from './utils/logger';

async function main() {
  // Verify DB connectivity before accepting traffic.
  try {
    await pool.query('SELECT 1');
  } catch (e) {
    log.error('startup: database unreachable', { error: (e as Error).message });
    process.exit(1);
  }

  const app = createApp();
  const server = env.isTls
    ? https.createServer({ cert: fs.readFileSync(env.tls.cert), key: fs.readFileSync(env.tls.key) }, app)
    : http.createServer(app);
  const io = initSocket(server);
  app.set('io', io);
  // Live-screen touch relay (browser <-> device RC socket). Shares the HTTP server;
  // only claims the /ws/rc upgrade path, leaving Socket.IO's own path untouched.
  attachRcRelay(server);

  server.listen(env.port, env.host, () => {
    log.info('server listening', { host: env.host, port: env.port, env: env.nodeEnv, tls: env.isTls });
  });

  // Periodic cleanup of expired/released leases and expired sessions (lightweight).
  const cleanup = setInterval(async () => {
    try {
      await pool.query(`UPDATE device_leases SET released_at = now() WHERE released_at IS NULL AND expires_at < now()`);
      await pool.query(`DELETE FROM user_sessions WHERE expires_at < now() - interval '7 days'`);
    } catch (e) {
      log.warn('cleanup tick failed', { error: (e as Error).message });
    }
  }, 60_000);
  cleanup.unref();

  const shutdown = (signal: string) => {
    log.info('shutting down', { signal });
    clearInterval(cleanup);
    io.close();
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    // Force-exit if not closed in time
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
