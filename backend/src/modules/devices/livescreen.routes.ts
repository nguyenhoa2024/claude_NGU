import { Router, Request, Response, NextFunction } from 'express';
import { query, withTransaction } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import { isStaff } from '../auth/permissions';
import { getAdapter } from './xxtouch.adapter';

const router = Router();
router.use(requireAuth);

const LEASE_MINUTES = 10;

async function assertCanAccessDevice(req: Request, deviceId: string) {
  if (isStaff(req.user!.role)) {
    const d = await query('SELECT 1 FROM devices WHERE id = $1', [deviceId]);
    if (d.rowCount === 0) throw err.notFound('Device not found');
    return;
  }
  const d = await query('SELECT 1 FROM device_assignments WHERE device_id = $1 AND user_id = $2', [deviceId, req.user!.id]);
  if (d.rowCount === 0) throw err.forbidden('Device not assigned to you');
}

/** Honest stream status: there is no verified transport yet, so no stream is served. */
router.get('/:id/stream', requirePermission('live_screen.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertCanAccessDevice(req, req.params.id);
    const info = getAdapter().info();
    res.json({
      available: info.capabilities.stream,
      state: info.capabilities.stream ? 'ready' : 'unavailable',
      reason: info.capabilities.stream ? null : info.note,
    });
  } catch (e) { next(e); }
});

/** Acquire exclusive control lease (one active controller per device). */
router.post('/:id/lease', requirePermission('live_screen.control'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertCanAccessDevice(req, req.params.id);
    const takeover = String(req.query.takeover ?? '') === 'true';
    const result = await withTransaction(async (client) => {
      const active = await client.query<any>('SELECT * FROM device_leases WHERE device_id = $1 AND released_at IS NULL FOR UPDATE', [req.params.id]);
      const now = Date.now();
      const existing = active.rows[0];
      if (existing && new Date(existing.expires_at).getTime() > now && existing.holder_user_id !== req.user!.id) {
        if (!takeover) {
          return { conflict: true, holderUserId: existing.holder_user_id, expiresAt: existing.expires_at };
        }
        // Takeover requires the takeover permission
        const { hasPermission } = await import('../auth/permissions');
        if (!hasPermission(req.user!.role, 'live_screen.takeover')) {
          return { conflict: true, holderUserId: existing.holder_user_id, expiresAt: existing.expires_at, needTakeover: true };
        }
        await client.query('UPDATE device_leases SET released_at = now() WHERE id = $1', [existing.id]);
      } else if (existing && existing.holder_user_id === req.user!.id) {
        // Renew
        const exp = new Date(now + LEASE_MINUTES * 60000);
        await client.query('UPDATE device_leases SET expires_at = $1 WHERE id = $2', [exp, existing.id]);
        return { leaseId: existing.id, expiresAt: exp };
      } else if (existing) {
        // Expired lease — release it
        await client.query('UPDATE device_leases SET released_at = now() WHERE id = $1', [existing.id]);
      }
      const exp = new Date(now + LEASE_MINUTES * 60000);
      const ins = await client.query<any>(
        'INSERT INTO device_leases(device_id, holder_user_id, expires_at) VALUES ($1,$2,$3) RETURNING id, expires_at',
        [req.params.id, req.user!.id, exp]
      );
      return { leaseId: ins.rows[0].id, expiresAt: ins.rows[0].expires_at };
    });

    if ((result as any).conflict) {
      await auditReq(req, { category: 'audit', action: 'livescreen.lease.denied', resourceType: 'device', resourceId: req.params.id, result: 'denied' });
      throw err.conflict('Device is currently controlled by another user', 'device_busy');
    }
    await auditReq(req, { category: 'audit', action: takeover ? 'livescreen.takeover' : 'livescreen.lease', resourceType: 'device', resourceId: req.params.id });
    res.json(result);
  } catch (e) { next(e); }
});

router.delete('/:id/lease', requirePermission('live_screen.control'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await query('UPDATE device_leases SET released_at = now() WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL', [req.params.id, req.user!.id]);
    await auditReq(req, { category: 'audit', action: 'livescreen.lease.release', resourceType: 'device', resourceId: req.params.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Control (requires an active lease held by the caller) ----------
async function target(req: Request): Promise<{ ip: string; port: number }> {
  await assertCanAccessDevice(req, req.params.id);
  const lease = await query(
    'SELECT 1 FROM device_leases WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL AND expires_at > now()',
    [req.params.id, req.user!.id]
  );
  if (lease.rowCount === 0) throw err.conflict('You must hold the control lease first', 'no_lease');
  const { rows } = await query<any>('SELECT ip_lan, api_port FROM devices WHERE id = $1', [req.params.id]);
  if (!rows[0] || !rows[0].ip_lan) throw err.badRequest('Device has no LAN IP', 'no_ip');
  // Renew lease on activity
  await query('UPDATE device_leases SET expires_at = now() + interval \'10 minutes\' WHERE device_id = $1 AND holder_user_id = $2 AND released_at IS NULL', [req.params.id, req.user!.id]);
  return { ip: rows[0].ip_lan, port: rows[0].api_port ?? 46952 };
}

const numBody = (v: any) => (typeof v === 'number' && isFinite(v) ? v : NaN);

router.post('/:id/tap', requirePermission('live_screen.control'), async (req, res, next) => {
  try {
    const t = await target(req);
    const x = numBody(req.body?.x), y = numBody(req.body?.y);
    if (isNaN(x) || isNaN(y)) throw err.badRequest('x and y are required numbers');
    const ok = await getAdapter().tap(t, x, y);
    await auditReq(req, { category: 'audit', action: 'livescreen.tap', resourceType: 'device', resourceId: req.params.id, metadata: { x: Math.round(x), y: Math.round(y) } });
    res.json({ ok });
  } catch (e) { next(e); }
});

router.post('/:id/swipe', requirePermission('live_screen.control'), async (req, res, next) => {
  try {
    const t = await target(req);
    const x1 = numBody(req.body?.x1), y1 = numBody(req.body?.y1), x2 = numBody(req.body?.x2), y2 = numBody(req.body?.y2);
    if ([x1, y1, x2, y2].some((v) => isNaN(v))) throw err.badRequest('x1,y1,x2,y2 required finite numbers');
    const ok = await getAdapter().swipe(t, x1, y1, x2, y2);
    await auditReq(req, { category: 'audit', action: 'livescreen.swipe', resourceType: 'device', resourceId: req.params.id });
    res.json({ ok });
  } catch (e) { next(e); }
});

const ALLOWED_KEYS = new Set(['HOMEBUTTON', 'LOCK', 'VOLUME_UP', 'VOLUME_DOWN', 'MUTE', 'POWER', 'SNAPSHOT']);
router.post('/:id/key', requirePermission('live_screen.control'), async (req, res, next) => {
  try {
    const t = await target(req);
    const key = String(req.body?.key ?? '');
    if (!ALLOWED_KEYS.has(key)) throw err.badRequest('Unsupported key');
    const ok = await getAdapter().key(t, key);
    await auditReq(req, { category: 'audit', action: 'livescreen.key', resourceType: 'device', resourceId: req.params.id, metadata: { key } });
    res.json({ ok });
  } catch (e) { next(e); }
});

router.post('/:id/text', requirePermission('live_screen.control'), async (req, res, next) => {
  try {
    const t = await target(req);
    const text = String(req.body?.text ?? '');
    if (text.length === 0 || text.length > 2000) throw err.badRequest('text length 1..2000');
    const ok = await getAdapter().inputText(t, text);
    // Do NOT log the text content (may be sensitive); only its length.
    await auditReq(req, { category: 'audit', action: 'livescreen.text', resourceType: 'device', resourceId: req.params.id, metadata: { length: text.length } });
    res.json({ ok });
  } catch (e) { next(e); }
});

export default router;
