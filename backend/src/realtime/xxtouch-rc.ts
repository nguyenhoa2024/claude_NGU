import { WebSocket } from 'ws';
import http from 'http';
import { log } from '../utils/logger';

/**
 * XXTouch Elite "RC" remote-control transport.
 *
 * The device's own web UI is smooth because touch goes over a PERSISTENT
 * WebSocket (ws://<device>:46968, subprotocol "RC") carrying normalized
 * touch events — not a slow per-tap Lua script launch. This module keeps one
 * such connection per device (pooled by ip:apiPort), spawns the on-device
 * screen service first, echoes the device heartbeat to stay alive, and
 * reconnects on drop. Coordinates are normalized [0,1]; the device maps them.
 */

const RC_PORT = 46968;
const SCREEN_SERVER = '/var/mobile/Media/1ferver/bin/web-screen.lua';
const IDLE_MS = 90_000;       // close a connection unused for this long
const CONNECT_TIMEOUT_MS = 6000;
const SPAWN_SETTLE_MS = 900;

export type RcPhase = 'down' | 'move' | 'up';

interface RcConn {
  ip: string;
  apiPort: number;
  ws: WebSocket | null;
  connecting: Promise<WebSocket | null> | null;
  lastUsed: number;
  dims?: { w: number; h: number };
}

const pool = new Map<string, RcConn>();
const keyOf = (ip: string, apiPort: number) => `${ip}:${apiPort}`;

function apiPost(ip: string, apiPort: number, path: string, body: string, timeoutMs = 5000): Promise<number> {
  return new Promise((resolve) => {
    const r = http.request(
      { host: ip, port: apiPort, path, method: 'POST', timeout: timeoutMs, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
      (res) => { res.resume(); res.on('end', () => resolve(res.statusCode ?? 0)); }
    );
    r.on('timeout', () => { r.destroy(); resolve(0); });
    r.on('error', () => resolve(0));
    r.write(body);
    r.end();
  });
}

function apiGetJson(ip: string, apiPort: number, path: string, timeoutMs = 4000): Promise<any> {
  return new Promise((resolve) => {
    const r = http.request({ host: ip, port: apiPort, path, method: 'GET', timeout: timeoutMs }, (res) => {
      const c: Buffer[] = [];
      res.on('data', (d) => c.push(d as Buffer));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString('utf8'))); } catch { resolve(null); } });
    });
    r.on('timeout', () => { r.destroy(); resolve(null); });
    r.on('error', () => resolve(null));
    r.end();
  });
}

/** Cached device screen size (for normalizing pixel coordinates). */
export async function rcDims(ip: string, apiPort: number): Promise<{ w: number; h: number } | null> {
  const conn = getConn(ip, apiPort);
  if (conn.dims) return conn.dims;
  const info = await apiGetJson(ip, apiPort, '/deviceinfo');
  const d = info?.data;
  if (d && Number(d.width) > 0 && Number(d.height) > 0) {
    conn.dims = { w: Number(d.width), h: Number(d.height) };
    return conn.dims;
  }
  return null;
}

function getConn(ip: string, apiPort: number): RcConn {
  const k = keyOf(ip, apiPort);
  let c = pool.get(k);
  if (!c) { c = { ip, apiPort, ws: null, connecting: null, lastUsed: Date.now() }; pool.set(k, c); }
  return c;
}

async function connect(conn: RcConn): Promise<WebSocket | null> {
  // Ask the device to (re)spawn the screen service that owns the RC socket.
  await apiPost(conn.ip, conn.apiPort, '/daemon_spawn', JSON.stringify({ filename: SCREEN_SERVER }));
  await new Promise((r) => setTimeout(r, SPAWN_SETTLE_MS));

  return await new Promise<WebSocket | null>((resolve) => {
    let settled = false;
    const ws = new WebSocket(`ws://${conn.ip}:${RC_PORT}`, 'RC');
    const to = setTimeout(() => { if (!settled) { settled = true; try { ws.terminate(); } catch { /* */ } resolve(null); } }, CONNECT_TIMEOUT_MS);
    ws.on('open', () => { if (!settled) { settled = true; clearTimeout(to); conn.ws = ws; resolve(ws); } });
    ws.on('message', (data) => {
      // Keep-alive: the device sends {"mode":"heart"}; echo it back.
      try { const m = JSON.parse(data.toString()); if (m && m.mode === 'heart') ws.send('{"mode":"heart"}'); } catch { /* ignore */ }
    });
    ws.on('close', () => { if (conn.ws === ws) conn.ws = null; if (!settled) { settled = true; clearTimeout(to); resolve(null); } });
    ws.on('error', (e) => { log.warn('rc socket error', { ip: conn.ip, error: (e as Error).message }); if (conn.ws === ws) conn.ws = null; if (!settled) { settled = true; clearTimeout(to); resolve(null); } });
  });
}

/** Ensure a live RC WebSocket to the device, (re)connecting as needed. */
export async function rcEnsure(ip: string, apiPort: number): Promise<WebSocket | null> {
  const conn = getConn(ip, apiPort);
  conn.lastUsed = Date.now();
  if (conn.ws && conn.ws.readyState === WebSocket.OPEN) return conn.ws;
  if (!conn.connecting) {
    conn.connecting = connect(conn).finally(() => { conn.connecting = null; });
  }
  return conn.connecting;
}

/** Send one touch event with NORMALIZED coordinates [0,1]. Returns success. */
export async function rcTouch(ip: string, apiPort: number, phase: RcPhase, nx: number, ny: number, finger = 1): Promise<boolean> {
  const ws = await rcEnsure(ip, apiPort);
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  try {
    ws.send(JSON.stringify({ mode: `norm-touch-${phase}`, x: clamp(nx), y: clamp(ny), norm: true, finger }));
    getConn(ip, apiPort).lastUsed = Date.now();
    return true;
  } catch { return false; }
}

/** Relay a raw validated RC message (used by the browser proxy). Returns success. */
export async function rcSendRaw(ip: string, apiPort: number, obj: Record<string, unknown>): Promise<boolean> {
  const ws = await rcEnsure(ip, apiPort);
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try { ws.send(JSON.stringify(obj)); getConn(ip, apiPort).lastUsed = Date.now(); return true; }
  catch { return false; }
}

/** A tap = down then up at the same normalized point. */
export async function rcTap(ip: string, apiPort: number, nx: number, ny: number): Promise<boolean> {
  const ok = await rcTouch(ip, apiPort, 'down', nx, ny);
  if (!ok) return false;
  await new Promise((r) => setTimeout(r, 40));
  return rcTouch(ip, apiPort, 'up', nx, ny);
}

/** A swipe = down, interpolated moves, up. Normalized coordinates. */
export async function rcSwipe(ip: string, apiPort: number, nx1: number, ny1: number, nx2: number, ny2: number, durMs = 280): Promise<boolean> {
  if (!(await rcTouch(ip, apiPort, 'down', nx1, ny1))) return false;
  const steps = 18;
  const stepMs = Math.max(8, Math.min(40, Math.round(durMs / steps)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await rcTouch(ip, apiPort, 'move', nx1 + (nx2 - nx1) * t, ny1 + (ny2 - ny1) * t);
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return rcTouch(ip, apiPort, 'up', nx2, ny2);
}

// Idle sweeper: drop connections nobody has used recently.
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [k, c] of pool) {
    if (now - c.lastUsed > IDLE_MS) {
      try { c.ws?.close(); } catch { /* */ }
      pool.delete(k);
    }
  }
}, 30_000);
sweeper.unref();
