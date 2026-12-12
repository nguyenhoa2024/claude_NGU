import { Server as HttpServer } from 'http';
import { Server as IOServer, Socket } from 'socket.io';
import crypto from 'crypto';
import { query } from '../db/pool';
import { env } from '../config/env';
import { SESSION_COOKIE } from '../middleware/auth';
import { log } from '../utils/logger';

/**
 * Socket.IO server, same origin. Authenticates via the signed session cookie,
 * validates the Origin, and cleans up on disconnect. Used for realtime device
 * status / dashboard pushes. No device stream is carried here until the XXTouch
 * transport is verified.
 */
export function parseSignedCookie(raw: string | undefined, name: string): string | null {
  if (!raw) return null;
  const pairs = raw.split(';').map((p) => p.trim());
  for (const p of pairs) {
    const idx = p.indexOf('=');
    if (idx === -1) continue;
    const k = p.slice(0, idx);
    if (k !== name) continue;
    let v = decodeURIComponent(p.slice(idx + 1));
    // cookie-parser signed cookie format: s:<value>.<sig>
    if (v.startsWith('s:')) {
      const unsigned = v.slice(2);
      const dot = unsigned.lastIndexOf('.');
      if (dot === -1) return null;
      const val = unsigned.slice(0, dot);
      const sig = unsigned.slice(dot + 1);
      const expected = crypto.createHmac('sha256', env.jwtSecret).update(val).digest('base64').replace(/=+$/, '');
      if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return val;
      return null;
    }
    return v;
  }
  return null;
}

export function initSocket(server: HttpServer): IOServer {
  const allowed = env.allowedOrigins;
  const io = new IOServer(server, {
    cors: allowed.length ? { origin: allowed, credentials: true } : { origin: false },
    serveClient: false,
  });

  io.use(async (socket: Socket, nextFn) => {
    try {
      const token = parseSignedCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
      if (!token) return nextFn(new Error('unauthorized'));
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const { rows } = await query<any>(
        `SELECT u.id, u.username, u.role, s.expires_at, s.revoked_at, u.status
           FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1`,
        [tokenHash]
      );
      const row = rows[0];
      if (!row || row.revoked_at || new Date(row.expires_at) < new Date() || row.status !== 'active') {
        return nextFn(new Error('unauthorized'));
      }
      (socket.data as any).user = { id: row.id, username: row.username, role: row.role };
      nextFn();
    } catch (e) {
      nextFn(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket.data as any).user;
    socket.join(`user:${user.id}`);
    log.info('socket connected', { user: user.username });
    socket.on('disconnect', () => {
      // Rooms auto-clean; nothing to leak here.
      log.info('socket disconnected', { user: user.username });
    });
  });

  return io;
}
