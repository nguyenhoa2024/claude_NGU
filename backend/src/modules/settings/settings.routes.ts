import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import { getAdapter } from '../devices/xxtouch.adapter';

const router = Router();
router.use(requireAuth);

const DEFAULTS = {
  productName: 'iPhone Manager',
  defaultLocale: 'vi',
  timezone: 'Asia/Ho_Chi_Minh',
  sessionTimeoutHours: 12,
};

router.get('/', requirePermission('settings.view'), async (_req, res, next) => {
  try {
    const { rows } = await query<any>(`SELECT key, value FROM app_settings`);
    const stored: Record<string, unknown> = {};
    rows.forEach((r) => { stored[r.key] = r.value; });
    res.json({ settings: { ...DEFAULTS, ...stored } });
  } catch (e) { next(e); }
});

const updateSchema = z.object({
  productName: z.string().max(100).optional(),
  defaultLocale: z.enum(['vi', 'en']).optional(),
  timezone: z.string().max(80).optional(),
  sessionTimeoutHours: z.number().int().min(1).max(168).optional(),
});

router.put('/', requirePermission('settings.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid settings');
    for (const [k, v] of Object.entries(parsed.data)) {
      await query(
        `INSERT INTO app_settings(key, value, updated_by) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
        [k, JSON.stringify(v), req.user!.id]
      );
    }
    await auditReq(req, { category: 'audit', action: 'settings.update', resourceType: 'settings', metadata: { fields: Object.keys(parsed.data) } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// System status — honest: reports DB + adapter. No fabricated device telemetry.
// Admin-only: server uptime/memory are operational details, not for customers.
router.get('/system-status', requirePermission('system.monitor'), async (_req, res, next) => {
  try {
    let db = false;
    try { await query('SELECT 1'); db = true; } catch { db = false; }
    res.json({
      database: { ok: db, kind: 'postgresql', note: db ? 'connected' : 'unreachable' },
      xxtouch: getAdapter().info(),
      uptimeSeconds: Math.round(process.uptime()),
      memory: process.memoryUsage().rss,
    });
  } catch (e) { next(e); }
});

export default router;
