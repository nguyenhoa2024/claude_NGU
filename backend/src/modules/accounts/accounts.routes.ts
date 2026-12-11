import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db/pool';
import { err } from '../../utils/http';
import { encryptSecret, decryptSecret } from '../../utils/crypto';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import { isStaff } from '../auth/permissions';
import { parseBulk } from './accounts.parse';

const router = Router();
router.use(requireAuth);

/** Resolve which owner's data the caller may act on.
 *  Customers are ALWAYS scoped to themselves regardless of any client-provided id. */
function ownerScope(req: Request): { all: boolean; ownerId: string } {
  if (isStaff(req.user!.role)) return { all: true, ownerId: req.user!.id };
  return { all: false, ownerId: req.user!.id };
}

function publicRow(r: any) {
  return {
    id: r.id,
    ownerUserId: r.owner_user_id,
    ownerUsername: r.owner_username ?? undefined,
    uid: r.uid,
    mail: r.mail ?? '',
    geo: r.geo ?? '',
    note: r.note,
    status: r.status,
    hasPassword: !!r.password_enc,
    hasCookie: !!r.cookie_enc,
    hasToken: !!r.token_enc,
    hasPassmail: !!r.passmail_enc,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at ?? null,
  };
}

// ---------- List ----------
router.get('/', requirePermission('accounts.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const scope = ownerScope(req);
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? '20'), 10) || 20));
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const trashed = String(req.query.trashed ?? '') === 'true';
    const ownerFilter = String(req.query.ownerId ?? '').trim();

    const where: string[] = [];
    const params: any[] = [];
    where.push(trashed ? 'a.deleted_at IS NOT NULL' : 'a.deleted_at IS NULL');
    if (!scope.all) {
      params.push(scope.ownerId);
      where.push(`a.owner_user_id = $${params.length}`);
    } else if (ownerFilter) {
      params.push(ownerFilter);
      where.push(`a.owner_user_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`a.uid ILIKE $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`a.status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRes = await query<{ count: string }>(`SELECT count(*)::text AS count FROM accounts a ${whereSql}`, params);
    const total = parseInt(countRes.rows[0].count, 10);

    params.push(pageSize);
    params.push((page - 1) * pageSize);
    const { rows } = await query<any>(
      `SELECT a.*, u.username AS owner_username
         FROM accounts a JOIN users u ON u.id = a.owner_user_id
         ${whereSql}
         ORDER BY a.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({ items: rows.map(publicRow), total, page, pageSize });
  } catch (e) {
    next(e);
  }
});

// ---------- Create single ----------
const createSchema = z.object({
  uid: z.string().min(1).max(256),
  password: z.string().max(4096).optional().default(''),
  cookie: z.string().max(16384).optional().default(''),
  token: z.string().max(16384).optional().default(''),
  mail: z.string().max(320).optional().default(''),
  passmail: z.string().max(4096).optional().default(''),
  geo: z.string().max(128).optional().default(''),
  note: z.string().max(2000).optional().default(''),
  status: z.enum(['active', 'inactive', 'error']).optional().default('active'),
});

router.post('/', requirePermission('accounts.create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest(parsed.error.issues[0]?.message ?? 'Invalid account');
    const d = parsed.data;
    const ownerId = req.user!.id; // account is owned by its creator (customer) / creating staff
    const dup = await query('SELECT 1 FROM accounts WHERE owner_user_id = $1 AND uid = $2 AND deleted_at IS NULL', [ownerId, d.uid]);
    if (dup.rowCount > 0) throw err.conflict('An account with this UID already exists', 'duplicate_uid');
    const { rows } = await query<any>(
      `INSERT INTO accounts(owner_user_id, uid, password_enc, cookie_enc, token_enc, mail, passmail_enc, geo, note, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        ownerId,
        d.uid,
        d.password ? encryptSecret(d.password) : null,
        d.cookie ? encryptSecret(d.cookie) : null,
        d.token ? encryptSecret(d.token) : null,
        d.mail,
        d.passmail ? encryptSecret(d.passmail) : null,
        d.geo,
        d.note,
        d.status,
      ]
    );
    await auditReq(req, { category: 'audit', action: 'account.create', resourceType: 'account', resourceId: rows[0].id, metadata: { uid: d.uid } });
    res.status(201).json(publicRow(rows[0]));
  } catch (e) {
    next(e);
  }
});

// ---------- Fetch owned row helper ----------
async function getOwnedAccount(req: Request, id: string, includeDeleted = false) {
  const scope = ownerScope(req);
  const params: any[] = [id];
  let sql = 'SELECT * FROM accounts WHERE id = $1';
  if (!includeDeleted) sql += ' AND deleted_at IS NULL';
  if (!scope.all) {
    params.push(scope.ownerId);
    sql += ` AND owner_user_id = $2`;
  }
  const { rows } = await query<any>(sql, params);
  return rows[0];
}

// ---------- Update ----------
const updateSchema = z.object({
  uid: z.string().min(1).max(256).optional(),
  password: z.string().max(4096).optional(),
  cookie: z.string().max(16384).optional(),
  token: z.string().max(16384).optional(),
  mail: z.string().max(320).optional(),
  passmail: z.string().max(4096).optional(),
  geo: z.string().max(128).optional(),
  note: z.string().max(2000).optional(),
  status: z.enum(['active', 'inactive', 'error']).optional(),
});

router.put('/:id', requirePermission('accounts.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid update payload');
    const existing = await getOwnedAccount(req, req.params.id);
    if (!existing) throw err.notFound('Account not found');
    const d = parsed.data;

    const sets: string[] = [];
    const params: any[] = [];
    const push = (col: string, val: any) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (d.uid !== undefined && d.uid !== existing.uid) {
      const dup = await query('SELECT 1 FROM accounts WHERE owner_user_id = $1 AND uid = $2 AND id <> $3 AND deleted_at IS NULL', [existing.owner_user_id, d.uid, existing.id]);
      if (dup.rowCount > 0) throw err.conflict('Another account with this UID already exists', 'duplicate_uid');
      push('uid', d.uid);
    }
    if (d.password !== undefined) push('password_enc', d.password ? encryptSecret(d.password) : null);
    if (d.cookie !== undefined) push('cookie_enc', d.cookie ? encryptSecret(d.cookie) : null);
    if (d.token !== undefined) push('token_enc', d.token ? encryptSecret(d.token) : null);
    if (d.mail !== undefined) push('mail', d.mail);
    if (d.passmail !== undefined) push('passmail_enc', d.passmail ? encryptSecret(d.passmail) : null);
    if (d.geo !== undefined) push('geo', d.geo);
    if (d.note !== undefined) push('note', d.note);
    if (d.status !== undefined) push('status', d.status);
    if (sets.length === 0) return res.json(publicRow(existing));

    params.push(existing.id);
    const { rows } = await query<any>(`UPDATE accounts SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`, params);
    // Audit records WHICH fields changed, never their values
    await auditReq(req, { category: 'audit', action: 'account.update', resourceType: 'account', resourceId: existing.id, metadata: { fields: Object.keys(d) } });
    res.json(publicRow(rows[0]));
  } catch (e) {
    next(e);
  }
});

// ---------- Reveal a single secret field (sensitive) ----------
router.get('/:id/secret/:field', requirePermission('account_secrets.reveal'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const field = req.params.field;
    const map: Record<string, string> = { password: 'password_enc', cookie: 'cookie_enc', token: 'token_enc', passmail: 'passmail_enc' };
    const col = map[field];
    if (!col) throw err.badRequest('Unknown secret field');
    const existing = await getOwnedAccount(req, req.params.id);
    if (!existing) throw err.notFound('Account not found');
    const value = existing[col] ? decryptSecret(existing[col]) : '';
    await auditReq(req, { category: 'audit', action: 'account.secret.reveal', resourceType: 'account', resourceId: existing.id, metadata: { field } });
    res.json({ field, value });
  } catch (e) {
    next(e);
  }
});

// ---------- Soft delete (trash) ----------
router.delete('/:id', requirePermission('accounts.delete'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await getOwnedAccount(req, req.params.id);
    if (!existing) throw err.notFound('Account not found');
    await query('UPDATE accounts SET deleted_at = now(), deleted_by = $1, updated_at = now() WHERE id = $2', [req.user!.id, existing.id]);
    await auditReq(req, { category: 'audit', action: 'account.delete', resourceType: 'account', resourceId: existing.id, metadata: { uid: existing.uid } });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Restore from trash ----------
router.post('/:id/restore', requirePermission('accounts.restore'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await getOwnedAccount(req, req.params.id, true);
    if (!existing || !existing.deleted_at) throw err.notFound('Trashed account not found');
    // Guard against UID collision with a live row
    const dup = await query('SELECT 1 FROM accounts WHERE owner_user_id = $1 AND uid = $2 AND deleted_at IS NULL', [existing.owner_user_id, existing.uid]);
    if (dup.rowCount > 0) throw err.conflict('A live account with this UID already exists', 'duplicate_uid');
    await query('UPDATE accounts SET deleted_at = NULL, deleted_by = NULL, updated_at = now() WHERE id = $1', [existing.id]);
    await auditReq(req, { category: 'audit', action: 'account.restore', resourceType: 'account', resourceId: existing.id });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Permanent delete (super admin only) ----------
router.delete('/:id/permanent', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.user!.role !== 'super_admin') throw err.forbidden('Only Super Admin can permanently delete');
    const existing = await getOwnedAccount(req, req.params.id, true);
    if (!existing) throw err.notFound('Account not found');
    await query('DELETE FROM accounts WHERE id = $1', [existing.id]);
    await auditReq(req, { category: 'audit', action: 'account.permanent_delete', resourceType: 'account', resourceId: existing.id, metadata: { uid: existing.uid } });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Bulk import: preview ----------
const bulkSchema = z.object({ text: z.string().max(5_000_000), duplicatePolicy: z.enum(['skip', 'update']).optional().default('skip') });

router.post('/import/preview', requirePermission('import_export.import'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid import payload');
    const result = parseBulk(parsed.data.text);
    const ownerId = req.user!.id;
    // Count how many valid UIDs already exist (live) for this owner
    const uids = Array.from(new Set(result.lines.filter((l) => l.valid).map((l) => l.uid)));
    let existing = 0;
    if (uids.length > 0) {
      const { rows } = await query<{ count: string }>(
        'SELECT count(*)::text AS count FROM accounts WHERE owner_user_id = $1 AND uid = ANY($2) AND deleted_at IS NULL',
        [ownerId, uids]
      );
      existing = parseInt(rows[0].count, 10);
    }
    res.json({
      total: result.total,
      valid: result.valid,
      invalid: result.invalid,
      duplicatesInInput: result.duplicatesInInput,
      existingInDb: existing,
      errors: result.lines.filter((l) => !l.valid).map((l) => ({ lineNo: l.lineNo, error: l.error })).slice(0, 200),
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Bulk import: commit ----------
router.post('/import/commit', requirePermission('import_export.import'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid import payload');
    const { duplicatePolicy } = parsed.data;
    const result = parseBulk(parsed.data.text);
    const ownerId = req.user!.id;

    const perLine: { lineNo: number; uid: string; outcome: string }[] = [];
    let inserted = 0, updated = 0, skipped = 0, failed = 0;

    await withTransaction(async (client) => {
      for (const line of result.lines) {
        if (!line.valid) { failed++; perLine.push({ lineNo: line.lineNo, uid: line.uid, outcome: 'invalid' }); continue; }
        const found = await client.query('SELECT id FROM accounts WHERE owner_user_id = $1 AND uid = $2 AND deleted_at IS NULL', [ownerId, line.uid]);
        if (found.rowCount && found.rowCount > 0) {
          if (duplicatePolicy === 'update') {
            await client.query(
              `UPDATE accounts SET password_enc=$1, cookie_enc=$2, token_enc=$3, mail=$4, passmail_enc=$5, geo=$6, note=$7, status=$8, updated_at=now() WHERE id=$9`,
              [
                line.password ? encryptSecret(line.password) : null,
                line.cookie ? encryptSecret(line.cookie) : null,
                line.token ? encryptSecret(line.token) : null,
                line.mail,
                line.passmail ? encryptSecret(line.passmail) : null,
                line.geo,
                line.note,
                line.status,
                found.rows[0].id,
              ]
            );
            updated++; perLine.push({ lineNo: line.lineNo, uid: line.uid, outcome: 'updated' });
          } else {
            skipped++; perLine.push({ lineNo: line.lineNo, uid: line.uid, outcome: 'skipped_duplicate' });
          }
          continue;
        }
        await client.query(
          `INSERT INTO accounts(owner_user_id, uid, password_enc, cookie_enc, token_enc, mail, passmail_enc, geo, note, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            ownerId,
            line.uid,
            line.password ? encryptSecret(line.password) : null,
            line.cookie ? encryptSecret(line.cookie) : null,
            line.token ? encryptSecret(line.token) : null,
            line.mail,
            line.passmail ? encryptSecret(line.passmail) : null,
            line.geo,
            line.note,
            line.status,
          ]
        );
        inserted++; perLine.push({ lineNo: line.lineNo, uid: line.uid, outcome: 'inserted' });
      }
    });

    await auditReq(req, { category: 'audit', action: 'account.import', resourceType: 'account', metadata: { inserted, updated, skipped, failed, policy: duplicatePolicy } });
    res.json({ inserted, updated, skipped, failed, perLine: perLine.slice(0, 1000) });
  } catch (e) {
    next(e);
  }
});

// ---------- Export (masked by default; full export requires account_secrets.export) ----------
router.get('/export', requirePermission('import_export.export'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const includeSecrets = String(req.query.includeSecrets ?? '') === 'true';
    const scope = ownerScope(req);
    const params: any[] = [];
    let sql = 'SELECT * FROM accounts WHERE deleted_at IS NULL';
    if (!scope.all) { params.push(scope.ownerId); sql += ` AND owner_user_id = $${params.length}`; }
    sql += ' ORDER BY created_at DESC';
    const { rows } = await query<any>(sql, params);

    if (includeSecrets) {
      // Full-secret export is a privileged, audited action.
      const { hasPermission } = await import('../auth/permissions');
      if (!hasPermission(req.user!.role, 'account_secrets.export')) throw err.forbidden('Missing permission: account_secrets.export');
      await auditReq(req, { category: 'audit', action: 'account.export.full', resourceType: 'account', metadata: { count: rows.length } });
      const lines = rows.map((r) => [
        r.uid,
        r.password_enc ? decryptSecret(r.password_enc) : '',
        r.cookie_enc ? decryptSecret(r.cookie_enc) : '',
        r.token_enc ? decryptSecret(r.token_enc) : '',
        r.mail ?? '',
        r.passmail_enc ? decryptSecret(r.passmail_enc) : '',
        r.geo ?? '',
        r.note ?? '',
        r.status,
      ].join('|'));
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="accounts_full.txt"');
      return res.send(lines.join('\n'));
    }
    await auditReq(req, { category: 'audit', action: 'account.export.masked', resourceType: 'account', metadata: { count: rows.length } });
    const lines = rows.map((r) => [
      r.uid,
      r.password_enc ? '***' : '',
      r.cookie_enc ? '***' : '',
      r.token_enc ? '***' : '',
      r.mail ?? '',
      r.passmail_enc ? '***' : '',
      r.geo ?? '',
      r.note ?? '',
      r.status,
    ].join('|'));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="accounts_masked.txt"');
    res.send(lines.join('\n'));
  } catch (e) {
    next(e);
  }
});

export default router;
