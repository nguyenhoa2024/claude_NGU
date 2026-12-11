import { Router, Request, Response, NextFunction } from 'express';
import { query } from '../../db/pool';
import { requireAuth } from '../../middleware/auth';
import { isStaff } from '../auth/permissions';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const staff = isStaff(req.user!.role);
    if (staff) {
      const [users, accounts, devices, deviceStatus, recentDevices, recentActivity] = await Promise.all([
        query<{ count: string }>(`SELECT count(*)::text AS count FROM users`),
        query<{ count: string }>(`SELECT count(*)::text AS count FROM accounts WHERE deleted_at IS NULL`),
        query<{ count: string }>(`SELECT count(*)::text AS count FROM devices`),
        query<any>(`SELECT status, count(*)::int AS n FROM devices GROUP BY status`),
        query<any>(`SELECT id, device_uid, name, status, last_seen_at FROM devices ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT 6`),
        query<any>(`SELECT action, actor_username, resource_type, result, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 10`),
      ]);
      const statusMap: Record<string, number> = {};
      deviceStatus.rows.forEach((r) => { statusMap[r.status] = r.n; });
      res.json({
        scope: 'admin',
        totals: {
          users: parseInt(users.rows[0].count, 10),
          accounts: parseInt(accounts.rows[0].count, 10),
          devices: parseInt(devices.rows[0].count, 10),
          online: statusMap['online'] ?? 0,
          offline: statusMap['offline'] ?? 0,
          busy: statusMap['busy'] ?? 0,
          error: statusMap['error'] ?? 0,
          unknown: statusMap['unknown'] ?? 0,
        },
        deviceStatus: statusMap,
        recentDevices: recentDevices.rows.map((r) => ({ id: r.id, deviceUid: r.device_uid, name: r.name, status: r.status, lastSeenAt: r.last_seen_at })),
        recentActivity: recentActivity.rows.map((r) => ({ action: r.action, actor: r.actor_username, resourceType: r.resource_type, result: r.result, at: r.created_at })),
      });
    } else {
      const [accounts, recentAccounts, devices] = await Promise.all([
        query<{ count: string }>(`SELECT count(*)::text AS count FROM accounts WHERE owner_user_id = $1 AND deleted_at IS NULL`, [req.user!.id]),
        query<any>(`SELECT id, uid, status, created_at FROM accounts WHERE owner_user_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 6`, [req.user!.id]),
        query<{ count: string }>(`SELECT count(*)::text AS count FROM device_assignments WHERE user_id = $1`, [req.user!.id]),
      ]);
      res.json({
        scope: 'customer',
        totals: {
          accounts: parseInt(accounts.rows[0].count, 10),
          devices: parseInt(devices.rows[0].count, 10),
        },
        recentAccounts: recentAccounts.rows.map((r) => ({ id: r.id, uid: r.uid, status: r.status, createdAt: r.created_at })),
      });
    }
  } catch (e) { next(e); }
});

export default router;
