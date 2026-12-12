import { Server as HttpServer, IncomingMessage } from 'http';
import { Duplex } from 'stream';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'url';
import { query } from '../db/pool';
import { env } from '../config/env';
import { SESSION_COOKIE } from '../middleware/auth';
import { parseSignedCookie } from './socket';
import { rcSendRaw } from './xxtouch-rc';
import { isStaff, Role } from '../modules/auth/permissions';
import { log } from '../utils/logger';

/**
 * Browser <-> backend <-> device touch relay for the Live Screen.
 *
 * The browser opens a native WebSocket to /ws/rc?device=<id>. We authenticate
 * via the signed session cookie (same mechanism as Socket.IO), verify the user
 * may control that device AND holds the active lease, then relay validated
 * normalized touch events to the device's RC socket. This gives the same smooth,
 * live drag experience as XXTouch's own web UI — without exposing the device to
 * the browser directly. The screen itself is still delivered by snapshot polling.
 */

const RELAY_PATH = '/ws/rc';
const LEASE_RECHECK_MS = 15_000;
const ALLOWED_MODES = new Set(['norm-touch-down', 'norm-touch-move', 'norm-touch-up', 'wheel']);

interface RelayUser { id: string; role: Role }

async function authFromCookies(cookieHeader: string | undefined): Promise<RelayUser | null> {
  const token = parseSignedCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const { rows } = await query<any>(
    `SELECT u.id, u.role, s.expires_at, s.revoked_at, u.status
       FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1`,
    [tokenHash]
  );
  const row = rows[0];
  if (!row || row.revoked_at || new Date(row.expires_at) < new Date() || row.status !== 'active') return null;
  return { id: row.id, role: row.role };
}

/** Caller must have device access AND hold an active (unexpired) lease. */
async function canControl(user: RelayUser, deviceId: string): Promise<{ ip: string; apiPort: number } | null> {
  if (!isStaff(user.role)) {
    const a = await query('SELECT 1 FROM device_assignments WHERE device_id = $1 AND user_id = $2', [deviceId, user.id]);
    if (a.rowCount === 0) return null;
  }
  const lease = await query(
    `SELECT 1 FROM device_leases WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL AND expires_at > now()`,
    [deviceId, user.id]
  );
  if (lease.rowCount === 0) return null;
  const { rows } = await query<any>('SELECT ip_lan, api_port FROM devices WHERE id = $1', [deviceId]);
  if (!rows[0] || !rows[0].ip_lan) return null;
  return { ip: rows[0].ip_lan, apiPort: rows[0].api_port ?? 46952 };
}

/** Same-origin / allowed-origin check to prevent cross-site WebSocket hijacking. */
function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser client (no Origin) — cookie still required
  const allowed = env.allowedOrigins;
  if (allowed.length && allowed.includes(origin)) return true;
  try {
    const host = req.headers.host;
    return !!host && new URL(origin).host === host; // same-origin
  } catch { return false; }
}

export function attachRcRelay(server: HttpServer): void {
  // Touch messages are tiny JSON; cap the frame size so an authenticated client
  // cannot push oversized frames at the device/backend.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    let pathname: string;
    try { pathname = new URL(req.url ?? '', `http://${req.headers.host}`).pathname; }
    catch { return; }
    if (pathname !== RELAY_PATH) return; // leave other paths (e.g. Socket.IO) alone

    const reject = (code: number, msg: string) => {
      socket.write(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };

    if (!originAllowed(req)) return reject(403, 'Forbidden');

    (async () => {
      const user = await authFromCookies(req.headers.cookie);
      if (!user) return reject(401, 'Unauthorized');
      const url = new URL(req.url ?? '', `http://${req.headers.host}`);
      const deviceId = url.searchParams.get('device') ?? '';
      if (!deviceId) return reject(400, 'Bad Request');
      const target = await canControl(user, deviceId);
      if (!target) return reject(409, 'No Lease');

      wss.handleUpgrade(req, socket, head, (ws) => handleSession(ws, user, deviceId, target));
    })().catch(() => reject(500, 'Server Error'));
  });

  log.info('rc relay attached', { path: RELAY_PATH });
}

function handleSession(ws: WebSocket, user: RelayUser, deviceId: string, target: { ip: string; apiPort: number }) {
  let alive = true;
  const close = () => { if (alive) { alive = false; try { ws.close(); } catch { /* */ } } };

  // Re-verify the lease periodically and renew it on activity; drop if revoked/taken.
  const recheck = setInterval(async () => {
    try {
      const ok = await query(
        `UPDATE device_leases SET expires_at = now() + interval '10 minutes'
          WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL AND expires_at > now()`,
        [deviceId, user.id]
      );
      if (ok.rowCount === 0) close();
    } catch { /* keep session; next tick retries */ }
  }, LEASE_RECHECK_MS);

  ws.on('message', (data) => {
    let msg: any;
    try { msg = JSON.parse(data.toString()); } catch { return; }
    if (!msg || typeof msg.mode !== 'string' || !ALLOWED_MODES.has(msg.mode)) return;
    const clamp = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; };
    const finger = Number.isInteger(msg.finger) && msg.finger >= 1 && msg.finger <= 28 ? msg.finger : 1;
    const out: Record<string, unknown> = { mode: msg.mode, x: clamp(msg.x), y: clamp(msg.y), norm: true, finger };
    if (msg.mode === 'wheel') { out.deltaY = Number(msg.deltaY) || 0; out.rotateQuarter = Number(msg.rotateQuarter) || 0; }
    rcSendRaw(target.ip, target.apiPort, out).catch(() => { /* best effort */ });
  });

  ws.on('close', () => { clearInterval(recheck); alive = false; });
  ws.on('error', () => { clearInterval(recheck); close(); });

  // Nudge the client so it knows the channel is live.
  try { ws.send(JSON.stringify({ mode: 'ready' })); } catch { /* */ }
}
