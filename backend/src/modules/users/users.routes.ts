import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import { Role } from '../auth/permissions';

const router = Router();
router.use(requireAuth);

function pub(r: any) {
  return {
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email ?? null,
    role: r.role,
    status: r.status,
    lastLoginAt: r.last_login_at ?? null,
    createdAt: r.created_at,
  };
}

// Rank for privilege comparisons
const RANK: Record<Role, number> = { customer: 1, admin: 2, super_admin: 3 };

// ---------- List ----------
router.get('/', requirePermission('users.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const role = String(req.query.role ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const where: string[] = [];
    const params: any[] = [];
    if (search) { params.push(`%${search}%`); where.push(`(username ILIKE $${params.length} OR display_name ILIKE $${params.length})`); }
    if (role) { params.push(role); where.push(`role = $${params.length}`); }
    if (status) { params.push(status); where.push(`status = $${params.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await query<any>(`SELECT * FROM users ${whereSql} ORDER BY created_at DESC`, params);
    res.json({ items: rows.map(pub) });
  } catch (e) { next(e); }
});

// Lightweight list for assignment pickers (customers only)
router.get('/customers', requirePermission('devices.assign'), async (_req, res, next) => {
  try {
    const { rows } = await query<any>(`SELECT id, username, display_name FROM users WHERE role = 'customer' AND status <> 'disabled' ORDER BY username`);
    res.json({ items: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name })) });
  } catch (e) { next(e); }
});

// ---------- Create ----------
const createSchema = z.object({
  username: z.string().min(3).max(100).regex(/^[a-zA-Z0-9._-]+$/, 'Username: letters, digits, . _ - only'),
  displayName: z.string().max(200).optional().default(''),
  email: z.string().email().max(200).optional().or(z.literal('')),
  password: z.string().min(8).max(200),
  role: z.enum(['super_admin', 'admin', 'customer']),
});

router.post('/', requirePermission('users.create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest(parsed.error.issues[0]?.message ?? 'Invalid user');
    const d = parsed.data;
    // Cannot create a user with a role higher than your own
    if (RANK[d.role] > RANK[req.user!.role]) throw err.forbidden('Cannot create a user above your own role');
    const dup = await query('SELECT 1 FROM users WHERE username = $1', [d.username]);
    if (dup.rowCount > 0) throw err.conflict('Username already taken', 'duplicate_username');
    const hash = await bcrypt.hash(d.password, 12);
    const { rows } = await query<any>(
      `INSERT INTO users(username, display_name, email, password_hash, role)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [d.username, d.displayName, d.email || null, hash, d.role]
    );
    await auditReq(req, { category: 'audit', action: 'user.create', resourceType: 'user', resourceId: rows[0].id, metadata: { username: d.username, role: d.role } });
    res.status(201).json(pub(rows[0]));
  } catch (e) { next(e); }
});

async function loadTarget(id: string) {
  const { rows } = await query<any>('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0];
}

// ---------- Update ----------
const updateSchema = z.object({
  displayName: z.string().max(200).optional(),
  email: z.string().email().max(200).optional().or(z.literal('')),
  role: z.enum(['super_admin', 'admin', 'customer']).optional(),
  password: z.string().min(8).max(200).optional(),
});

router.put('/:id', requirePermission('users.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid update');
    const target = await loadTarget(req.params.id);
    if (!target) throw err.notFound('User not found');
    // Cannot act on a user ranked above you (unless it's yourself)
    if (target.id !== req.user!.id && RANK[target.role as Role] > RANK[req.user!.role]) throw err.forbidden('Cannot modify a higher-ranked user');
    const d = parsed.data;

    // Account-takeover guard: resetting another user's password, or changing their
    // role, requires STRICTLY outranking them. This blocks a peer (same-rank) admin
    // from hijacking another admin — or a super admin from silently seizing a peer.
    if (target.id !== req.user!.id && (d.password !== undefined || d.role !== undefined)
        && RANK[target.role as Role] >= RANK[req.user!.role]) {
      throw err.forbidden('Cannot reset the password or change the role of a peer or higher-ranked user');
    }

    if (d.role && RANK[d.role] > RANK[req.user!.role]) throw err.forbidden('Cannot assign a role above your own');
    // Prevent demoting the last super admin
    if (d.role && target.role === 'super_admin' && d.role !== 'super_admin') {
      const { rows } = await query<{ count: string }>(`SELECT count(*)::text AS count FROM users WHERE role = 'super_admin' AND status <> 'disabled'`);
      if (parseInt(rows[0].count, 10) <= 1) throw err.conflict('Cannot demote the last Super Admin');
    }

    const sets: string[] = [];
    const params: any[] = [];
    const push = (c: string, v: any) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (d.displayName !== undefined) push('display_name', d.displayName);
    if (d.email !== undefined) push('email', d.email || null);
    if (d.role !== undefined) push('role', d.role);
    if (d.password !== undefined) push('password_hash', await bcrypt.hash(d.password, 12));
    if (sets.length === 0) return res.json(pub(target));
    params.push(target.id);
    const { rows } = await query<any>(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`, params);
    if (d.password !== undefined) {
      // Revoke the target's sessions when password is reset by an admin
      await query('UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [target.id]);
    }
    await auditReq(req, { category: 'audit', action: 'user.update', resourceType: 'user', resourceId: target.id, metadata: { fields: Object.keys(d) } });
    res.json(pub(rows[0]));
  } catch (e) { next(e); }
});

// ---------- Lock / unlock / disable ----------
const statusSchema = z.object({ status: z.enum(['active', 'locked', 'disabled']) });
router.post('/:id/status', requirePermission('users.disable'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid status');
    const target = await loadTarget(req.params.id);
    if (!target) throw err.notFound('User not found');
    if (target.id === req.user!.id) throw err.badRequest('You cannot change your own status');
    if (RANK[target.role as Role] > RANK[req.user!.role]) throw err.forbidden('Cannot modify a higher-ranked user');
    if (target.role === 'super_admin' && parsed.data.status !== 'active') {
      const { rows } = await query<{ count: string }>(`SELECT count(*)::text AS count FROM users WHERE role = 'super_admin' AND status = 'active'`);
      if (parseInt(rows[0].count, 10) <= 1) throw err.conflict('Cannot disable the last active Super Admin');
    }
    await query('UPDATE users SET status = $1, updated_at = now() WHERE id = $2', [parsed.data.status, target.id]);
    if (parsed.data.status !== 'active') {
      await query('UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [target.id]);
    }
    await auditReq(req, { category: 'security', action: 'user.status', resourceType: 'user', resourceId: target.id, metadata: { status: parsed.data.status } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Reset sessions ----------
router.post('/:id/reset-sessions', requirePermission('users.reset_session'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const target = await loadTarget(req.params.id);
    if (!target) throw err.notFound('User not found');
    if (RANK[target.role as Role] > RANK[req.user!.role] && target.id !== req.user!.id) throw err.forbidden('Cannot modify a higher-ranked user');
    await query('UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [target.id]);
    await auditReq(req, { category: 'security', action: 'user.reset_sessions', resourceType: 'user', resourceId: target.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
