/**
 * Activator / License Management — TIPA Phase C (online activation) + Phase D
 * (offline signed licenses), server-side, LAN-first.
 *
 * PUBLIC endpoints (no session; rate-limited) are what a future iOS TIPA client
 * calls over the authorized LAN:
 *   GET  /api/activator/pubkey     — public verification key(s) for offline check
 *   POST /api/activator/activate   — bind a device & get a short-lived entitlement
 *   POST /api/activator/validate   — periodic revalidation (server is authoritative)
 *
 * ADMIN endpoints (session + RBAC + audit) manage the license lifecycle.
 *
 * Security notes:
 *  - The server is always authoritative for online features. A signed token only
 *    asserts what the server decided at issue time, for a short window.
 *  - No permanent server secret is ever sent to the client — only the PUBLIC key.
 *  - Offline licenses cannot receive immediate revocation while disconnected;
 *    this is a documented limitation, surfaced to the admin on issue.
 */
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTransaction } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import {
  signToken, verifyToken, listPublicKeys, rotateKey, ensureActiveKey, generateLicenseKey,
} from './activator.crypto';

const router = Router();

// Clock-skew window for replay protection on public requests (seconds).
const SKEW_SECONDS = 300;
// Short-lived entitlement lifetime (seconds). Client must revalidate before expiry.
const ENTITLEMENT_TTL = Math.max(300, parseInt(process.env.ACTIVATOR_ENTITLEMENT_TTL ?? '86400', 10) || 86400);

// ------------------------------------------------------------------ helpers
function effectiveStatus(lic: any): 'active' | 'suspended' | 'revoked' | 'expired' {
  if (lic.status === 'revoked') return 'revoked';
  if (lic.status === 'suspended') return 'suspended';
  if (lic.expires_at && new Date(lic.expires_at).getTime() < Date.now()) return 'expired';
  return 'active';
}

async function activeBindings(licenseId: string): Promise<number> {
  const { rows } = await query<{ c: string }>(
    `SELECT count(*)::text AS c FROM license_activations WHERE license_id=$1 AND status='active'`,
    [licenseId]
  );
  return parseInt(rows[0].c, 10);
}

function publicLicense(l: any, bindings?: number) {
  return {
    id: l.id,
    licenseKey: l.license_key,
    product: l.product,
    plan: l.plan,
    features: Array.isArray(l.features) ? l.features : [],
    status: l.status,
    effectiveStatus: effectiveStatus(l),
    ownerUserId: l.owner_user_id ?? null,
    ownerName: l.owner_name ?? undefined,
    maxActivations: l.max_activations,
    activeBindings: bindings ?? (l.active_bindings != null ? Number(l.active_bindings) : undefined),
    policyVersion: l.policy_version,
    issuedAt: l.issued_at,
    expiresAt: l.expires_at ?? null,
    note: l.note,
    revokedAt: l.revoked_at ?? null,
    revokeReason: l.revoke_reason || '',
    createdAt: l.created_at,
    updatedAt: l.updated_at,
  };
}

async function recordEvent(req: Request, e: {
  licenseId?: string | null; deviceBindingId?: string; event: string; result: 'success' | 'denied';
  reason?: string; clientVersion?: string;
}) {
  try {
    await query(
      `INSERT INTO activation_events(license_id, device_binding_id, event, result, reason, client_version, ip, request_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [e.licenseId ?? null, e.deviceBindingId ?? '', e.event, e.result, e.reason ?? '', e.clientVersion ?? '', req.ip, req.requestId]
    );
  } catch { /* event logging must not break the flow */ }
}

function buildEntitlement(lic: any, deviceBindingId: string) {
  const now = Math.floor(Date.now() / 1000);
  return {
    product: lic.product,
    lid: lic.id,
    dev: deviceBindingId,
    feat: Array.isArray(lic.features) ? lic.features : [],
    pol: lic.policy_version,
    iat: now,
    exp: now + ENTITLEMENT_TTL,
  };
}

// ============================================================ PUBLIC (client)
const activateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'rate_limited', message: 'Too many activation requests. Try again later.' } },
});

// Public verification key(s) — safe to distribute; never exposes private material.
router.get('/pubkey', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureActiveKey(); // guarantees at least one key exists
    res.json({ keys: await listPublicKeys() });
  } catch (e) { next(e); }
});

const activateSchema = z.object({
  licenseKey: z.string().min(4).max(128),
  deviceBindingId: z.string().min(4).max(256),
  deviceName: z.string().max(128).optional(),
  clientVersion: z.string().max(64).optional(),
  nonce: z.string().min(8).max(128),
  timestamp: z.number().int(),
});

router.post('/activate', activateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = activateSchema.safeParse(req.body);
    if (!parsed.success) {
      await recordEvent(req, { event: 'activate', result: 'denied', reason: 'malformed' });
      throw err.badRequest('Malformed activation request', 'malformed');
    }
    const { licenseKey, deviceBindingId, deviceName, clientVersion, nonce, timestamp } = parsed.data;

    // Replay / clock-skew protection.
    const skew = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
    if (skew > SKEW_SECONDS) {
      await recordEvent(req, { event: 'activate', result: 'denied', reason: 'stale_timestamp', clientVersion });
      throw err.unprocessable('Request timestamp outside allowed window', 'stale_timestamp');
    }

    // The limit check and the binding write MUST be atomic: without a lock, two
    // concurrent activations of the same license each see "under limit" and both
    // insert, exceeding max_activations. Lock the license row FOR UPDATE so the
    // whole decide-then-write runs serialized per license. Denial reasons are
    // returned (not thrown) so the event log is written after the tx settles.
    type ActivateOutcome =
      | { ok: true; lic: any }
      | { ok: false; reason: string; message: string; licenseId?: string };

    const outcome: ActivateOutcome = await withTransaction(async (client) => {
      const locked = await client.query<any>(`SELECT * FROM licenses WHERE license_key=$1 FOR UPDATE`, [licenseKey]);
      const lic = locked.rows[0];
      // Generic code — do not reveal whether the key exists.
      if (!lic) return { ok: false, reason: 'invalid_license', message: 'License not valid for activation' };

      const eff = effectiveStatus(lic);
      if (eff !== 'active') return { ok: false, reason: eff, message: `License is ${eff}`, licenseId: lic.id };

      const countActive = async (): Promise<number> => {
        const r = await client.query<{ c: string }>(
          `SELECT count(*)::text AS c FROM license_activations WHERE license_id=$1 AND status='active'`,
          [lic.id]
        );
        return parseInt(r.rows[0].c, 10);
      };

      const existing = await client.query<any>(
        `SELECT * FROM license_activations WHERE license_id=$1 AND device_binding_id=$2`,
        [lic.id, deviceBindingId]
      );
      const act = existing.rows[0];

      if (act) {
        if (act.status === 'active' && act.last_nonce && act.last_nonce === nonce) {
          return { ok: false, reason: 'replay', message: 'Replayed request', licenseId: lic.id };
        }
        // Re-binding a previously unbound device must re-check the limit — otherwise
        // a device unbound to free a slot could re-activate and exceed max_activations.
        if (act.status !== 'active' && (await countActive()) >= lic.max_activations) {
          return { ok: false, reason: 'over_limit', message: 'Activation limit reached for this license', licenseId: lic.id };
        }
        await client.query(
          `UPDATE license_activations
              SET status='active', activation_count=activation_count+1, last_nonce=$1,
                  last_validated_at=now(), device_name=COALESCE(NULLIF($2,''), device_name),
                  client_version=COALESCE(NULLIF($3,''), client_version), unbound_at=NULL
            WHERE id=$4`,
          [nonce, deviceName ?? '', clientVersion ?? '', act.id]
        );
      } else {
        // New device binding — enforce activation limit.
        if ((await countActive()) >= lic.max_activations) {
          return { ok: false, reason: 'over_limit', message: 'Activation limit reached for this license', licenseId: lic.id };
        }
        await client.query(
          `INSERT INTO license_activations(license_id, device_binding_id, device_name, client_version, last_nonce)
           VALUES ($1,$2,$3,$4,$5)`,
          [lic.id, deviceBindingId, deviceName ?? '', clientVersion ?? '', nonce]
        );
      }
      return { ok: true, lic };
    });

    if (!outcome.ok) {
      await recordEvent(req, { licenseId: outcome.licenseId, deviceBindingId, event: 'activate', result: 'denied', reason: outcome.reason, clientVersion });
      throw err.unprocessable(outcome.message, outcome.reason);
    }
    const lic = outcome.lic;

    const claims = buildEntitlement(lic, deviceBindingId);
    const entitlement = await signToken('ENT', claims);
    await recordEvent(req, { licenseId: lic.id, deviceBindingId, event: 'activate', result: 'success', clientVersion });
    res.json({
      entitlement,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
      revalidateInSeconds: ENTITLEMENT_TTL,
      license: { product: lic.product, features: claims.feat, policyVersion: lic.policy_version, expiresAt: lic.expires_at ?? null },
    });
  } catch (e) { next(e); }
});

const validateSchema = z.object({
  entitlement: z.string().max(8192).optional(),
  licenseKey: z.string().max(128).optional(),
  deviceBindingId: z.string().max(256).optional(),
  nonce: z.string().min(8).max(128),
  timestamp: z.number().int(),
}).refine((d) => d.entitlement || (d.licenseKey && d.deviceBindingId), {
  message: 'Provide entitlement or licenseKey+deviceBindingId',
});

router.post('/validate', activateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = validateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Malformed validation request', 'malformed');
    const { entitlement, nonce, timestamp } = parsed.data;
    let { licenseKey, deviceBindingId } = parsed.data;

    const skew = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
    if (skew > SKEW_SECONDS) throw err.unprocessable('Request timestamp outside allowed window', 'stale_timestamp');

    let licenseId: string | undefined;
    if (entitlement) {
      const v = await verifyToken(entitlement);
      if (!v.ok) throw err.unprocessable('Entitlement not valid', v.error || 'invalid_entitlement');
      licenseId = v.claims!.lid;
      deviceBindingId = v.claims!.dev;
    }

    const lookup = licenseId
      ? await query<any>(`SELECT * FROM licenses WHERE id=$1`, [licenseId])
      : await query<any>(`SELECT * FROM licenses WHERE license_key=$1`, [licenseKey]);
    const lic = lookup.rows[0];
    if (!lic) {
      await recordEvent(req, { event: 'validate', result: 'denied', reason: 'invalid_license' });
      throw err.unprocessable('License not valid', 'invalid_license');
    }

    const eff = effectiveStatus(lic);
    if (eff !== 'active') {
      await recordEvent(req, { licenseId: lic.id, deviceBindingId: deviceBindingId ?? '', event: 'validate', result: 'denied', reason: eff });
      throw err.unprocessable(`License is ${eff}`, eff);
    }

    const act = await query<any>(
      `SELECT * FROM license_activations WHERE license_id=$1 AND device_binding_id=$2`,
      [lic.id, deviceBindingId]
    );
    if (!act.rows[0] || act.rows[0].status !== 'active') {
      await recordEvent(req, { licenseId: lic.id, deviceBindingId: deviceBindingId ?? '', event: 'validate', result: 'denied', reason: 'not_bound' });
      throw err.unprocessable('Device is not bound to this license', 'not_bound');
    }
    if (act.rows[0].last_nonce === nonce) throw err.unprocessable('Replayed request', 'replay');

    await query(`UPDATE license_activations SET last_validated_at=now(), last_nonce=$1 WHERE id=$2`, [nonce, act.rows[0].id]);
    const claims = buildEntitlement(lic, deviceBindingId!);
    const fresh = await signToken('ENT', claims);
    await recordEvent(req, { licenseId: lic.id, deviceBindingId: deviceBindingId ?? '', event: 'validate', result: 'success' });
    res.json({ entitlement: fresh, expiresAt: new Date(claims.exp * 1000).toISOString(), revalidateInSeconds: ENTITLEMENT_TTL });
  } catch (e) { next(e); }
});

// ============================================================ ADMIN (session)
router.use(requireAuth);

// ---- Signing keys ----
router.get('/keys', requirePermission('licenses.view'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureActiveKey();
    res.json({ keys: await listPublicKeys() });
  } catch (e) { next(e); }
});

router.post('/keys/rotate', requirePermission('licenses.manage_keys'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const kid = await rotateKey(req.user!.id);
    await auditReq(req, { category: 'security', action: 'activator.key.rotate', resourceType: 'activator_key', resourceId: kid });
    res.status(201).json({ kid, keys: await listPublicKeys() });
  } catch (e) { next(e); }
});

// ---- License list ----
router.get('/licenses', requirePermission('licenses.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? '20'), 10) || 20));
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim();

    const where: string[] = [];
    const params: any[] = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(l.license_key ILIKE $${params.length} OR l.plan ILIKE $${params.length} OR l.note ILIKE $${params.length})`);
    }
    if (status && ['active', 'suspended', 'revoked'].includes(status)) {
      params.push(status);
      where.push(`l.status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRes = await query<{ count: string }>(`SELECT count(*)::text AS count FROM licenses l ${whereSql}`, params);
    const total = parseInt(countRes.rows[0].count, 10);

    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await query<any>(
      `SELECT l.*, u.username AS owner_name,
              (SELECT count(*) FROM license_activations a WHERE a.license_id=l.id AND a.status='active') AS active_bindings
         FROM licenses l LEFT JOIN users u ON u.id = l.owner_user_id
         ${whereSql} ORDER BY l.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({ items: rows.map((r) => publicLicense(r)), total, page, pageSize });
  } catch (e) { next(e); }
});

// ---- Export CSV (before :id) ----
router.get('/licenses/export', requirePermission('licenses.export'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>(
      `SELECT l.*, u.username AS owner_name,
              (SELECT count(*) FROM license_activations a WHERE a.license_id=l.id AND a.status='active') AS active_bindings
         FROM licenses l LEFT JOIN users u ON u.id = l.owner_user_id ORDER BY l.created_at DESC`
    );
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['license_key', 'product', 'plan', 'status', 'effective_status', 'owner', 'max_activations', 'active_bindings', 'features', 'issued_at', 'expires_at', 'note'];
    const lines = [header.join(',')];
    for (const l of rows) {
      lines.push([
        esc(l.license_key), esc(l.product), esc(l.plan), esc(l.status), esc(effectiveStatus(l)),
        esc(l.owner_name ?? ''), esc(l.max_activations), esc(l.active_bindings),
        esc((Array.isArray(l.features) ? l.features : []).join('|')),
        esc(l.issued_at), esc(l.expires_at ?? ''), esc(l.note),
      ].join(','));
    }
    await auditReq(req, { category: 'audit', action: 'license.export', resourceType: 'license', metadata: { count: rows.length } });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="licenses.csv"');
    res.send(lines.join('\r\n'));
  } catch (e) { next(e); }
});

// ---- Create license ----
const createSchema = z.object({
  product: z.string().min(1).max(64).default('tipa-client'),
  plan: z.string().max(64).optional(),
  features: z.array(z.string().max(64)).max(64).optional(),
  ownerUserId: z.string().uuid().nullable().optional(),
  maxActivations: z.number().int().min(1).max(10000).optional(),
  policyVersion: z.number().int().min(1).max(100000).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  note: z.string().max(1000).optional(),
});

router.post('/licenses', requirePermission('licenses.create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid license payload', 'invalid_payload');
    const d = parsed.data;

    if (d.ownerUserId) {
      const owner = await query(`SELECT 1 FROM users WHERE id=$1`, [d.ownerUserId]);
      if (owner.rowCount === 0) throw err.badRequest('Owner user not found', 'owner_not_found');
    }

    // Retry on the (astronomically unlikely) key collision.
    let licenseKey = generateLicenseKey();
    for (let i = 0; i < 3; i++) {
      const dup = await query(`SELECT 1 FROM licenses WHERE license_key=$1`, [licenseKey]);
      if (dup.rowCount === 0) break;
      licenseKey = generateLicenseKey();
    }

    const { rows } = await query<any>(
      `INSERT INTO licenses(license_key, product, plan, features, owner_user_id, max_activations, policy_version, expires_at, note, created_by)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        licenseKey, d.product ?? 'tipa-client', d.plan ?? '', JSON.stringify(d.features ?? []),
        d.ownerUserId ?? null, d.maxActivations ?? 1, d.policyVersion ?? 1,
        d.expiresAt ?? null, d.note ?? '', req.user!.id,
      ]
    );
    await auditReq(req, { category: 'audit', action: 'license.create', resourceType: 'license', resourceId: rows[0].id, metadata: { product: rows[0].product, maxActivations: rows[0].max_activations } });
    res.status(201).json(publicLicense(rows[0], 0));
  } catch (e) { next(e); }
});

// ---- License detail (with bindings + recent events) ----
router.get('/licenses/:id', requirePermission('licenses.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>(
      `SELECT l.*, u.username AS owner_name FROM licenses l LEFT JOIN users u ON u.id=l.owner_user_id WHERE l.id=$1`,
      [req.params.id]
    );
    if (!rows[0]) throw err.notFound('License not found');
    const bindings = await query<any>(
      `SELECT id, device_binding_id, device_name, client_version, status, activation_count, first_activated_at, last_validated_at, unbound_at
         FROM license_activations WHERE license_id=$1 ORDER BY first_activated_at DESC`,
      [req.params.id]
    );
    const events = await query<any>(
      `SELECT device_binding_id, event, result, reason, client_version, ip, created_at
         FROM activation_events WHERE license_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [req.params.id]
    );
    const active = bindings.rows.filter((b) => b.status === 'active').length;
    res.json({
      license: publicLicense(rows[0], active),
      activations: bindings.rows.map((b) => ({
        id: b.id, deviceBindingId: b.device_binding_id, deviceName: b.device_name, clientVersion: b.client_version,
        status: b.status, activationCount: b.activation_count, firstActivatedAt: b.first_activated_at,
        lastValidatedAt: b.last_validated_at, unboundAt: b.unbound_at ?? null,
      })),
      events: events.rows.map((e) => ({
        deviceBindingId: e.device_binding_id, event: e.event, result: e.result, reason: e.reason,
        clientVersion: e.client_version, ip: e.ip, createdAt: e.created_at,
      })),
    });
  } catch (e) { next(e); }
});

// ---- Update license (plan/features/limits/expiry/owner/note) ----
const updateSchema = z.object({
  plan: z.string().max(64).optional(),
  features: z.array(z.string().max(64)).max(64).optional(),
  ownerUserId: z.string().uuid().nullable().optional(),
  maxActivations: z.number().int().min(1).max(10000).optional(),
  policyVersion: z.number().int().min(1).max(100000).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  note: z.string().max(1000).optional(),
});

router.patch('/licenses/:id', requirePermission('licenses.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid license payload', 'invalid_payload');
    const d = parsed.data;
    if (d.ownerUserId) {
      const owner = await query(`SELECT 1 FROM users WHERE id=$1`, [d.ownerUserId]);
      if (owner.rowCount === 0) throw err.badRequest('Owner user not found', 'owner_not_found');
    }
    const sets: string[] = [];
    const params: any[] = [];
    const set = (col: string, val: any) => { params.push(val); sets.push(`${col}=$${params.length}`); };
    if (d.plan !== undefined) set('plan', d.plan);
    if (d.features !== undefined) { params.push(JSON.stringify(d.features)); sets.push(`features=$${params.length}::jsonb`); }
    if (d.ownerUserId !== undefined) set('owner_user_id', d.ownerUserId);
    if (d.maxActivations !== undefined) set('max_activations', d.maxActivations);
    if (d.policyVersion !== undefined) set('policy_version', d.policyVersion);
    if (d.expiresAt !== undefined) set('expires_at', d.expiresAt);
    if (d.note !== undefined) set('note', d.note);
    if (!sets.length) throw err.badRequest('Nothing to update', 'empty_update');
    sets.push('updated_at=now()');
    params.push(req.params.id);
    const { rows } = await query<any>(`UPDATE licenses SET ${sets.join(', ')} WHERE id=$${params.length} RETURNING *`, params);
    if (!rows[0]) throw err.notFound('License not found');
    await auditReq(req, { category: 'audit', action: 'license.update', resourceType: 'license', resourceId: rows[0].id, metadata: { fields: Object.keys(d) } });
    res.json(publicLicense(rows[0], await activeBindings(rows[0].id)));
  } catch (e) { next(e); }
});

// ---- Lifecycle: suspend / restore / revoke / renew ----
async function setStatus(req: Request, res: Response, next: NextFunction, status: 'active' | 'suspended' | 'revoked', action: string, reason = '') {
  try {
    const extra = status === 'revoked'
      ? `, revoked_at=now(), revoke_reason=$2`
      : status === 'active'
        ? `, revoked_at=NULL, revoke_reason=''`
        : '';
    const params: any[] = status === 'revoked' ? [status, reason, req.params.id] : [status, req.params.id];
    const idPos = status === 'revoked' ? 3 : 2;
    const { rows } = await query<any>(
      `UPDATE licenses SET status=$1, updated_at=now()${extra} WHERE id=$${idPos} RETURNING *`, params
    );
    if (!rows[0]) throw err.notFound('License not found');
    await auditReq(req, { category: 'audit', action, resourceType: 'license', resourceId: rows[0].id, metadata: reason ? { reason } : {} });
    res.json(publicLicense(rows[0], await activeBindings(rows[0].id)));
  } catch (e) { next(e); }
}

router.post('/licenses/:id/suspend', requirePermission('licenses.update'), (req, res, next) => setStatus(req, res, next, 'suspended', 'license.suspend'));
router.post('/licenses/:id/restore', requirePermission('licenses.update'), (req, res, next) => setStatus(req, res, next, 'active', 'license.restore'));
router.post('/licenses/:id/revoke', requirePermission('licenses.revoke'), (req, res, next) => {
  const reason = String((req.body && req.body.reason) || '').slice(0, 500);
  return setStatus(req, res, next, 'revoked', 'license.revoke', reason);
});

const renewSchema = z.object({ expiresAt: z.string().datetime().nullable() });
router.post('/licenses/:id/renew', requirePermission('licenses.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = renewSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid renew payload', 'invalid_payload');
    const { rows } = await query<any>(
      `UPDATE licenses SET expires_at=$1, status=CASE WHEN status='revoked' THEN status ELSE 'active' END, updated_at=now() WHERE id=$2 RETURNING *`,
      [parsed.data.expiresAt, req.params.id]
    );
    if (!rows[0]) throw err.notFound('License not found');
    await auditReq(req, { category: 'audit', action: 'license.renew', resourceType: 'license', resourceId: rows[0].id, metadata: { expiresAt: parsed.data.expiresAt } });
    res.json(publicLicense(rows[0], await activeBindings(rows[0].id)));
  } catch (e) { next(e); }
});

// ---- Unbind / transfer a device ----
router.post('/licenses/:id/activations/:actId/unbind', requirePermission('licenses.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>(
      `UPDATE license_activations SET status='unbound', unbound_at=now()
        WHERE id=$1 AND license_id=$2 AND status='active' RETURNING *`,
      [req.params.actId, req.params.id]
    );
    if (!rows[0]) throw err.notFound('Active binding not found');
    await recordEvent(req, { licenseId: req.params.id, deviceBindingId: rows[0].device_binding_id, event: 'unbind', result: 'success' });
    await auditReq(req, { category: 'audit', action: 'license.unbind', resourceType: 'license', resourceId: req.params.id, metadata: { activationId: rows[0].id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- Offline signed license (Phase D) ----
const offlineSchema = z.object({
  deviceBindingId: z.string().min(4).max(256),
  expiresAt: z.string().datetime().nullable().optional(),
});

router.post('/licenses/:id/offline', requirePermission('licenses.issue_offline'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = offlineSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid offline payload', 'invalid_payload');
    const { deviceBindingId, expiresAt } = parsed.data;

    // Lock the license row so the limit check and binding insert are atomic
    // (same integrity guarantee as /activate, against concurrent issuance).
    const lic = await withTransaction(async (client) => {
      const locked = await client.query<any>(`SELECT * FROM licenses WHERE id=$1 FOR UPDATE`, [req.params.id]);
      const l = locked.rows[0];
      if (!l) throw err.notFound('License not found');
      const eff = effectiveStatus(l);
      if (eff === 'revoked' || eff === 'suspended') throw err.unprocessable(`License is ${eff}`, eff);

      // Record/ensure the binding (enforce activation limit for new devices).
      const existing = await client.query<any>(`SELECT 1 FROM license_activations WHERE license_id=$1 AND device_binding_id=$2`, [l.id, deviceBindingId]);
      if (!existing.rows[0]) {
        const c = await client.query<{ c: string }>(`SELECT count(*)::text AS c FROM license_activations WHERE license_id=$1 AND status='active'`, [l.id]);
        if (parseInt(c.rows[0].c, 10) >= l.max_activations) throw err.unprocessable('Activation limit reached for this license', 'over_limit');
        await client.query(
          `INSERT INTO license_activations(license_id, device_binding_id, device_name, client_version)
           VALUES ($1,$2,'offline','offline')`,
          [l.id, deviceBindingId]
        );
      }
      return l;
    });

    const now = Math.floor(Date.now() / 1000);
    const licExp = lic.expires_at ? Math.floor(new Date(lic.expires_at).getTime() / 1000) : null;
    const reqExp = expiresAt ? Math.floor(new Date(expiresAt).getTime() / 1000) : null;
    // Offline license expiry = the earliest of (requested, license expiry) if set.
    const exp = [reqExp, licExp].filter((x): x is number => x != null).sort((a, b) => a - b)[0] ?? null;
    const claims: Record<string, unknown> = {
      product: lic.product, lid: lic.id, dev: deviceBindingId,
      feat: Array.isArray(lic.features) ? lic.features : [], pol: lic.policy_version,
      iat: now, exp, iss: 'activator', offline: true,
    };
    const token = await signToken('LIC', claims);
    const active = await ensureActiveKey();
    await recordEvent(req, { licenseId: lic.id, deviceBindingId, event: 'offline_issue', result: 'success' });
    await auditReq(req, { category: 'audit', action: 'license.offline_issue', resourceType: 'license', resourceId: lic.id, metadata: { deviceBindingId, exp } });

    const artifact = {
      format: 'tipa-offline-license',
      formatVersion: 1,
      alg: 'PS256',
      kid: active.kid,
      token,
      // Documented limitation surfaced inside the artifact itself:
      notice: 'Offline license. Revocation cannot reach this device while it is offline. Validity ends at the embedded expiry (if any).',
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="license-${lic.license_key}.tipalic.json"`);
    res.send(JSON.stringify(artifact, null, 2));
  } catch (e) { next(e); }
});

// ---- Verify an offline license / entitlement (admin tool) ----
const verifySchema = z.object({ token: z.string().min(16).max(16384) });
router.post('/verify', requirePermission('licenses.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid payload', 'invalid_payload');
    // Accept either a raw token or a pasted artifact JSON.
    let token = parsed.data.token.trim();
    if (token.startsWith('{')) {
      try { token = String(JSON.parse(token).token || ''); } catch { /* keep raw */ }
    }
    const v = await verifyToken(token);
    if (!v.ok) { res.json({ ok: false, error: v.error }); return; }
    const claims = v.claims!;
    const now = Math.floor(Date.now() / 1000);
    const expired = claims.exp != null && claims.exp < now;
    // Cross-check live server state (authoritative, when online).
    let liveStatus: string | null = null;
    if (claims.lid) {
      const { rows } = await query<any>(`SELECT * FROM licenses WHERE id=$1`, [claims.lid]);
      liveStatus = rows[0] ? effectiveStatus(rows[0]) : 'not_found';
    }
    res.json({
      ok: true, signatureValid: true, type: v.header!.typ, kid: v.header!.kid,
      expired, claims, liveStatus,
      verdict: !expired && (liveStatus === null || liveStatus === 'active') ? 'valid' : 'invalid',
    });
  } catch (e) { next(e); }
});

// ---- Activation events (history + failures) ----
router.get('/events', requirePermission('licenses.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? '30'), 10) || 30));
    const result = String(req.query.result ?? '').trim();
    const where: string[] = [];
    const params: any[] = [];
    if (result && ['success', 'denied'].includes(result)) { params.push(result); where.push(`result=$${params.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countRes = await query<{ count: string }>(`SELECT count(*)::text AS count FROM activation_events ${whereSql}`, params);
    const total = parseInt(countRes.rows[0].count, 10);
    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await query<any>(
      `SELECT license_id, device_binding_id, event, result, reason, client_version, ip, created_at
         FROM activation_events ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({
      items: rows.map((e) => ({
        licenseId: e.license_id, deviceBindingId: e.device_binding_id, event: e.event, result: e.result,
        reason: e.reason, clientVersion: e.client_version, ip: e.ip, createdAt: e.created_at,
      })),
      total, page, pageSize,
    });
  } catch (e) { next(e); }
});

export default router;
