import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import http from 'http';
import { query } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import os from 'os';

/** Port of our own device-control daemon (MJPEG /stream). LAN-first, configurable. */
const DEVICE_STREAM_PORT = parseInt(process.env.DEVICE_STREAM_PORT ?? '46960', 10) || 46960;
import { isStaff } from '../auth/permissions';
import { getAdapter } from './xxtouch.adapter';
import { fetchDeviceInfo } from './xxtouch.client';
import { isPrivateLanIPv4, isPrivateSubnetPrefix } from '../../utils/net';

const router = Router();
router.use(requireAuth);

/** Derive a /24 prefix (e.g. "192.168.7") from the server's first private IPv4. */
function defaultSubnetPrefix(): string | null {
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) {
        return a.address.split('.').slice(0, 3).join('.');
      }
    }
  }
  return null;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

async function loadDeviceRow(id: string) {
  const { rows } = await query<any>('SELECT * FROM devices WHERE id = $1', [id]);
  return rows[0];
}
async function assertDeviceAccess(req: Request, id: string) {
  const dev = await loadDeviceRow(id);
  if (!dev) throw err.notFound('Device not found');
  if (!isStaff(req.user!.role)) {
    const a = await query('SELECT 1 FROM device_assignments WHERE device_id = $1 AND user_id = $2', [id, req.user!.id]);
    if (a.rowCount === 0) throw err.forbidden('Device not assigned to you');
  }
  return dev;
}

function pub(r: any) {
  return {
    id: r.id,
    deviceUid: r.device_uid,
    name: r.name,
    model: r.model ?? null,
    iosVersion: r.ios_version ?? null,
    ipLan: r.ip_lan ?? null,
    status: r.status,
    groupId: r.group_id ?? null,
    groupName: r.group_name ?? null,
    lastSeenAt: r.last_seen_at ?? null,
    note: r.note ?? '',
    apiPort: r.api_port ?? 46952,
    screenW: r.screen_w ?? null,
    screenH: r.screen_h ?? null,
    battery: r.battery ?? null,
    assignedCount: r.assigned_count != null ? parseInt(r.assigned_count, 10) : undefined,
    createdAt: r.created_at,
  };
}

/** Adapter capability info — lets the UI honestly disable unsupported controls. */
router.get('/adapter', requirePermission('devices.view'), (_req, res) => {
  res.json(getAdapter().info());
});

/** Discover XXTouch devices on a LAN /24 by probing port 46952 /deviceinfo. */
router.post('/discover', requirePermission('devices.register'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const port = Math.min(65535, Math.max(1, parseInt(String(req.body?.port ?? '46952'), 10) || 46952));
    let prefix = String(req.body?.subnet ?? '').trim().replace(/\.$/, '');
    if (prefix) {
      // SSRF guard: only scan private LAN /24 ranges (never public / loopback / link-local).
      if (!isPrivateSubnetPrefix(prefix)) throw err.badRequest('subnet must be a private LAN /24 prefix like "192.168.6"', 'bad_subnet');
    } else {
      const d = defaultSubnetPrefix();
      if (!d) throw err.badRequest('Provide a subnet prefix like "192.168.6"');
      prefix = d;
    }
    const ips = Array.from({ length: 254 }, (_, i) => `${prefix}.${i + 1}`);
    const results = await mapLimit(ips, 48, async (ip) => {
      const info = await fetchDeviceInfo({ ip, port }, 1200);
      if (!info.online) return null;
      const raw = (info.raw ?? {}) as Record<string, any>;
      return {
        ip,
        port,
        deviceUid: raw.ndid || raw.deviceid || `xx-${ip}`,
        name: info.deviceName || info.marketingName || ip,
        model: info.marketingName || info.model || null,
        iosVersion: info.iosVersion || null,
        battery: info.battery ?? null,
      };
    });
    const found = results.filter(Boolean) as any[];
    // Mark which are already registered (by device_uid or ip)
    const uids = found.map((f) => f.deviceUid);
    const existing = uids.length
      ? await query<any>('SELECT device_uid, ip_lan FROM devices WHERE device_uid = ANY($1) OR ip_lan = ANY($2)', [uids, found.map((f) => f.ip)])
      : { rows: [] as any[] };
    const exUids = new Set(existing.rows.map((r) => r.device_uid));
    const exIps = new Set(existing.rows.map((r) => r.ip_lan));
    for (const f of found) f.alreadyRegistered = exUids.has(f.deviceUid) || exIps.has(f.ip);
    await auditReq(req, { category: 'audit', action: 'device.discover', resourceType: 'device', metadata: { subnet: prefix, port, found: found.length } });
    res.json({ subnet: prefix, port, scanned: ips.length, items: found });
  } catch (e) { next(e); }
});

/** Connect/refresh: pull live device info from the device and update the row. */
router.post('/:id/connect', requirePermission('devices.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dev = await assertDeviceAccess(req, req.params.id);
    if (!dev.ip_lan) throw err.badRequest('Device has no LAN IP configured', 'no_ip');
    const info = await getAdapter().getStatus({ ip: dev.ip_lan, port: dev.api_port ?? 46952 });
    const status = info.online ? (info.isLocked ? 'busy' : 'online') : 'offline';
    const { rows } = await query<any>(
      `UPDATE devices SET status = $1::device_status,
              model = COALESCE($2, model), ios_version = COALESCE($3, ios_version),
              screen_w = COALESCE($4, screen_w), screen_h = COALESCE($5, screen_h),
              battery = COALESCE($6, battery),
              last_seen_at = CASE WHEN $7 THEN now() ELSE last_seen_at END,
              updated_at = now()
         WHERE id = $8 RETURNING *`,
      [status, info.marketingName || info.model || null, info.iosVersion || null, info.width ?? null, info.height ?? null, info.battery ?? null, info.online, dev.id]
    );
    await auditReq(req, { category: 'audit', action: 'device.connect', resourceType: 'device', resourceId: dev.id, metadata: { online: info.online } });
    res.json({ ...pub(rows[0]), live: { online: info.online, isLocked: info.isLocked, isRunning: info.isRunning, battery: info.battery } });
  } catch (e) { next(e); }
});

/** Stream a live screen snapshot (PNG) from the device. Read-only. */
router.get('/:id/snapshot', requirePermission('live_screen.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dev = await assertDeviceAccess(req, req.params.id);
    if (!dev.ip_lan) throw err.badRequest('Device has no LAN IP configured', 'no_ip');
    const img = await getAdapter().screenshot({ ip: dev.ip_lan, port: dev.api_port ?? 46952 });
    if (!img) { res.status(503).json({ error: { code: 'device_unreachable', message: 'Could not capture a snapshot' } }); return; }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.send(img);
  } catch (e) { next(e); }
});

/** Relay the device daemon's MJPEG stream to the browser (smooth live view).
 *  Keeps auth/RBAC/tenant checks centralized; the browser never touches the
 *  device directly. Falls back cleanly with 502 if the daemon is unreachable
 *  (e.g. not installed yet) — the UI then uses snapshot polling. */
router.get('/:id/stream', requirePermission('live_screen.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dev = await assertDeviceAccess(req, req.params.id);
    if (!dev.ip_lan) throw err.badRequest('Device has no LAN IP configured', 'no_ip');

    const upstream = http.request(
      { host: dev.ip_lan, port: DEVICE_STREAM_PORT, path: '/stream', method: 'GET', timeout: 15000 },
      (up) => {
        if (up.statusCode !== 200) {
          up.resume();
          if (!res.headersSent) res.status(502).json({ error: { code: 'stream_unavailable', message: 'Device stream not available' } });
          return;
        }
        res.status(200);
        res.setHeader('Content-Type', up.headers['content-type'] || 'multipart/x-mixed-replace; boundary=frame');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Accel-Buffering', 'no');
        up.pipe(res);
        up.on('end', () => { try { res.end(); } catch { /* ignore */ } });
      }
    );
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: { code: 'stream_unavailable', message: 'Device stream not reachable' } });
      else { try { res.end(); } catch { /* ignore */ } }
    });
    // Stop the upstream when the browser disconnects.
    req.on('close', () => upstream.destroy());
    res.on('close', () => upstream.destroy());
    await auditReq(req, { category: 'audit', action: 'livescreen.stream', resourceType: 'device', resourceId: dev.id });
    upstream.end();
  } catch (e) { next(e); }
});

/** Smooth XXTouch live view: the backend polls the device's JPEG snapshot as fast
 *  as each frame returns and relays it as one long-lived MJPEG stream. A single
 *  connection with no per-frame HTTP/blob overhead — the browser renders it in a
 *  plain <img>. This mirrors how XXTouch's own web UI feels, via our auth/tenant
 *  boundary (the browser never touches the device directly). */
router.get('/:id/live.mjpeg', requirePermission('live_screen.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dev = await assertDeviceAccess(req, req.params.id);
    if (!dev.ip_lan) throw err.badRequest('Device has no LAN IP configured', 'no_ip');
    const t = { ip: dev.ip_lan as string, port: (dev.api_port ?? 46952) as number };
    const boundary = 'xxframe';
    res.writeHead(200, {
      'Content-Type': `multipart/x-mixed-replace; boundary=${boundary}`,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Accel-Buffering': 'no',
    });
    await auditReq(req, { category: 'audit', action: 'livescreen.mjpeg', resourceType: 'device', resourceId: dev.id });

    let closed = false;
    const stop = () => { closed = true; };
    req.on('close', stop); res.on('close', stop); res.on('error', stop);
    const MIN_FRAME_MS = 33; // cap ~30fps to bound device + proxy load
    const adapter = getAdapter();
    while (!closed) {
      const t0 = Date.now();
      let img: Buffer | null = null;
      try { img = await adapter.screenshot(t); } catch { img = null; }
      if (closed) break;
      if (img) {
        try {
          res.write(`--${boundary}\r\nContent-Type: image/jpeg\r\nContent-Length: ${img.length}\r\n\r\n`);
          res.write(img);
          const flushed = res.write('\r\n');
          if (!flushed && !closed) {
            // Slow client: wait for the socket to drain (or close) before the next
            // frame, so we never buffer faster than the client can consume.
            await new Promise<void>((resolve) => {
              const done = () => { res.off('drain', done); res.off('close', done); resolve(); };
              res.once('drain', done); res.once('close', done);
            });
          }
        } catch { break; } // client went away
      }
      if (closed) break;
      const elapsed = Date.now() - t0;
      const wait = img ? Math.max(0, MIN_FRAME_MS - elapsed) : 400; // back off when offline
      if (wait) await new Promise((r) => setTimeout(r, wait));
    }
    try { res.end(); } catch { /* ignore */ }
  } catch (e) { next(e); }
});

// ---------- List ----------
router.get('/', requirePermission('devices.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const staff = isStaff(req.user!.role);
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const groupId = String(req.query.groupId ?? '').trim();
    const params: any[] = [];
    const where: string[] = [];
    if (!staff) {
      // Customers see only devices assigned to them
      params.push(req.user!.id);
      where.push(`d.id IN (SELECT device_id FROM device_assignments WHERE user_id = $${params.length})`);
    }
    if (search) { params.push(`%${search}%`); where.push(`(d.device_uid ILIKE $${params.length} OR d.name ILIKE $${params.length})`); }
    if (status) { params.push(status); where.push(`d.status = $${params.length}`); }
    if (groupId) { params.push(groupId); where.push(`d.group_id = $${params.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await query<any>(
      `SELECT d.*, g.name AS group_name,
              (SELECT count(*) FROM device_assignments da WHERE da.device_id = d.id) AS assigned_count
         FROM devices d LEFT JOIN device_groups g ON g.id = d.group_id
         ${whereSql}
         ORDER BY d.created_at DESC`,
      params
    );
    res.json({ items: rows.map(pub) });
  } catch (e) { next(e); }
});

// ---------- Register (manual, since discovery is unverified) ----------
const createSchema = z.object({
  deviceUid: z.string().min(1).max(200),
  name: z.string().max(200).optional().default(''),
  model: z.string().max(100).optional(),
  iosVersion: z.string().max(50).optional(),
  ipLan: z.string().max(100).optional(),
  apiPort: z.coerce.number().int().min(1).max(65535).optional().default(46952),
  groupId: z.string().uuid().optional().nullable(),
  note: z.string().max(2000).optional().default(''),
});

router.post('/', requirePermission('devices.register'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest(parsed.error.issues[0]?.message ?? 'Invalid device');
    const d = parsed.data;
    // SSRF guard: the server later issues requests to this IP (connect/snapshot/stream/control).
    if (d.ipLan && !isPrivateLanIPv4(d.ipLan)) throw err.badRequest('ipLan must be a private LAN IPv4 (10/8, 172.16/12, 192.168/16)', 'bad_ip');
    const dup = await query('SELECT 1 FROM devices WHERE device_uid = $1', [d.deviceUid]);
    if (dup.rowCount > 0) throw err.conflict('Device UID already registered', 'duplicate_device');
    const { rows } = await query<any>(
      `INSERT INTO devices(device_uid, name, model, ios_version, ip_lan, api_port, group_id, note, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unknown') RETURNING *`,
      [d.deviceUid, d.name || d.deviceUid, d.model ?? null, d.iosVersion ?? null, d.ipLan ?? null, d.apiPort, d.groupId ?? null, d.note]
    );
    await auditReq(req, { category: 'audit', action: 'device.register', resourceType: 'device', resourceId: rows[0].id, metadata: { deviceUid: d.deviceUid } });
    res.status(201).json(pub(rows[0]));
  } catch (e) { next(e); }
});

const updateSchema = z.object({
  name: z.string().max(200).optional(),
  model: z.string().max(100).optional().nullable(),
  iosVersion: z.string().max(50).optional().nullable(),
  ipLan: z.string().max(100).optional().nullable(),
  apiPort: z.coerce.number().int().min(1).max(65535).optional(),
  groupId: z.string().uuid().optional().nullable(),
  note: z.string().max(2000).optional(),
});

router.put('/:id', requirePermission('devices.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid update');
    const d = parsed.data;
    // SSRF guard: reject non-private target IPs (null/'' clears the field and is allowed).
    if (d.ipLan != null && d.ipLan !== '' && !isPrivateLanIPv4(d.ipLan)) throw err.badRequest('ipLan must be a private LAN IPv4 (10/8, 172.16/12, 192.168/16)', 'bad_ip');
    const sets: string[] = [];
    const params: any[] = [];
    const push = (c: string, v: any) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (d.name !== undefined) push('name', d.name);
    if (d.model !== undefined) push('model', d.model);
    if (d.iosVersion !== undefined) push('ios_version', d.iosVersion);
    if (d.ipLan !== undefined) push('ip_lan', d.ipLan);
    if (d.apiPort !== undefined) push('api_port', d.apiPort);
    if (d.groupId !== undefined) push('group_id', d.groupId);
    if (d.note !== undefined) push('note', d.note);
    if (sets.length === 0) { const cur = await query<any>('SELECT * FROM devices WHERE id=$1', [req.params.id]); if (!cur.rows[0]) throw err.notFound('Device not found'); return res.json(pub(cur.rows[0])); }
    params.push(req.params.id);
    const { rows } = await query<any>(`UPDATE devices SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`, params);
    if (!rows[0]) throw err.notFound('Device not found');
    await auditReq(req, { category: 'audit', action: 'device.update', resourceType: 'device', resourceId: req.params.id, metadata: { fields: Object.keys(d) } });
    res.json(pub(rows[0]));
  } catch (e) { next(e); }
});

router.delete('/:id', requirePermission('devices.delete'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const r = await query('DELETE FROM devices WHERE id = $1', [req.params.id]);
    if (r.rowCount === 0) throw err.notFound('Device not found');
    await auditReq(req, { category: 'audit', action: 'device.delete', resourceType: 'device', resourceId: req.params.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Groups ----------
router.get('/groups/all', requirePermission('devices.view'), async (_req, res, next) => {
  try {
    const { rows } = await query<any>(`SELECT g.*, (SELECT count(*) FROM devices d WHERE d.group_id = g.id) AS device_count FROM device_groups g ORDER BY g.name`);
    res.json({ items: rows.map((r) => ({ id: r.id, name: r.name, deviceCount: parseInt(r.device_count, 10), createdAt: r.created_at })) });
  } catch (e) { next(e); }
});

router.post('/groups', requirePermission('devices.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    if (!name) throw err.badRequest('Group name required');
    const dup = await query('SELECT 1 FROM device_groups WHERE name = $1', [name]);
    if (dup.rowCount > 0) throw err.conflict('Group name already exists');
    const { rows } = await query<any>('INSERT INTO device_groups(name) VALUES ($1) RETURNING *', [name]);
    await auditReq(req, { category: 'audit', action: 'device_group.create', resourceType: 'device_group', resourceId: rows[0].id, metadata: { name } });
    res.status(201).json({ id: rows[0].id, name: rows[0].name });
  } catch (e) { next(e); }
});

router.delete('/groups/:id', requirePermission('devices.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await query('DELETE FROM device_groups WHERE id = $1', [req.params.id]);
    await auditReq(req, { category: 'audit', action: 'device_group.delete', resourceType: 'device_group', resourceId: req.params.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Assignment ----------
router.get('/:id/assignments', requirePermission('devices.assign'), async (req, res, next) => {
  try {
    const { rows } = await query<any>(
      `SELECT da.user_id, u.username, u.display_name FROM device_assignments da JOIN users u ON u.id = da.user_id WHERE da.device_id = $1 ORDER BY u.username`,
      [req.params.id]
    );
    res.json({ items: rows.map((r) => ({ userId: r.user_id, username: r.username, displayName: r.display_name })) });
  } catch (e) { next(e); }
});

const assignSchema = z.object({ userIds: z.array(z.string().uuid()).max(500) });
router.put('/:id/assignments', requirePermission('devices.assign'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = assignSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid assignment payload');
    const dev = await query('SELECT 1 FROM devices WHERE id = $1', [req.params.id]);
    if (dev.rowCount === 0) throw err.notFound('Device not found');
    const target = new Set(parsed.data.userIds);
    // Validate the target users exist before mutating — otherwise a stale/unknown
    // id would hit the FK and surface as a 500 instead of a clear 400.
    if (target.size > 0) {
      const exist = await query<{ id: string }>('SELECT id FROM users WHERE id = ANY($1)', [[...target]]);
      if (exist.rowCount !== target.size) throw err.badRequest('One or more users do not exist', 'unknown_user');
    }
    const cur = await query<any>('SELECT user_id FROM device_assignments WHERE device_id = $1', [req.params.id]);
    const curSet = new Set(cur.rows.map((r) => r.user_id));
    const toAdd = [...target].filter((u) => !curSet.has(u));
    const toRemove = [...curSet].filter((u) => !target.has(u));
    for (const u of toAdd) {
      await query('INSERT INTO device_assignments(device_id, user_id, assigned_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.params.id, u, req.user!.id]);
    }
    for (const u of toRemove) {
      await query('DELETE FROM device_assignments WHERE device_id = $1 AND user_id = $2', [req.params.id, u]);
      // Revoking assignment must end any active control lease for that user
      await query('UPDATE device_leases SET released_at = now() WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL', [req.params.id, u]);
    }
    await auditReq(req, { category: 'audit', action: 'device.assign', resourceType: 'device', resourceId: req.params.id, metadata: { added: toAdd.length, removed: toRemove.length } });
    res.json({ ok: true, added: toAdd.length, removed: toRemove.length });
  } catch (e) { next(e); }
});

export default router;
