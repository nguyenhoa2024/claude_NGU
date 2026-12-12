import { Router, Request, Response, NextFunction } from 'express';
import { query } from '../../db/pool';
import { requireAuth, requirePermission } from '../../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('logs.view_activity'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? '30'), 10) || 30));
    const category = String(req.query.category ?? '').trim();
    const action = String(req.query.action ?? '').trim();
    const result = String(req.query.result ?? '').trim();

    const where: string[] = [];
    const params: any[] = [];
    if (category) { params.push(category); where.push(`category = $${params.length}`); }
    if (action) { params.push(`%${action}%`); where.push(`action ILIKE $${params.length}`); }
    if (result) { params.push(result); where.push(`result = $${params.length}`); }
    // Sensitive categories (security + audit) require the stronger permission.
    const { hasPermission } = await import('../auth/permissions');
    if (!hasPermission(req.user!.role, 'logs.view_audit')) {
      where.push(`category NOT IN ('security','audit')`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countRes = await query<{ count: string }>(`SELECT count(*)::text AS count FROM audit_logs ${whereSql}`, params);
    params.push(pageSize); params.push((page - 1) * pageSize);
    const { rows } = await query<any>(
      `SELECT id, category, actor_username, action, resource_type, resource_id, result, request_id, ip, metadata, created_at
         FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({
      items: rows.map((r) => ({
        id: r.id, category: r.category, actor: r.actor_username, action: r.action,
        resourceType: r.resource_type, resourceId: r.resource_id, result: r.result,
        requestId: r.request_id, ip: r.ip, metadata: r.metadata, at: r.created_at,
      })),
      total: parseInt(countRes.rows[0].count, 10), page, pageSize,
    });
  } catch (e) { next(e); }
});

export default router;
