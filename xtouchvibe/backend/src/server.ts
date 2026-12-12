import { createApp } from './app';
import { config } from './config';
import { pool } from './db';

const server = createApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[xtouchvibe] API listening on :${config.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`[xtouchvibe] ${signal}; shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
