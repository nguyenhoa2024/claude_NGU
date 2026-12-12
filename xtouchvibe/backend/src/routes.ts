import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db';
import { config } from './config';
import { requireAdmin } from './admin';

const router = Router();
const activateSchema = z.object({
  licenseKey: z.string().min(12).max(128),
  deviceBindingId: z.string().min(16).max(128),
  deviceName: z.string().max(120).default(''),
  clientVersion: z.string().max(40).default('')
});
const hashKey = (key: string) => createHash('sha256').update(key.trim().toUpperCase()).digest('hex');

router.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'xtouchvibe-api', database: 'ready' });
  } catch {
    res.status(503).json({ ok: false, service: 'xtouchvibe-api', database: 'unavailable' });
  }
});

router.post('/license/activate', async (req, res, next) => {
  const parsed = activateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() });
  const input = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const licenseResult = await client.query(
      'SELECT * FROM xtv_licenses WHERE key_hash = $1 FOR UPDATE',
      [hashKey(input.licenseKey)]
    );
    const license = licenseResult.rows[0];
    if (!license || license.status !== 'active' || (license.expires_at && new Date(license.expires_at) <= new Date())) {
      await client.query(
        "INSERT INTO xtv_audit_events(event_type, device_binding_id, outcome, detail_code, request_ip) VALUES ('activate','', 'denied','LICENSE_INVALID', $1)",
        [req.ip]
      );
      await client.query('COMMIT');
      return res.status(403).json({ error: 'LICENSE_INVALID' });
    }
    const deviceResult = await client.query(
      `INSERT INTO xtv_devices(binding_id, device_name, client_version)
       VALUES ($1,$2,$3)
       ON CONFLICT(binding_id) DO UPDATE SET device_name=EXCLUDED.device_name,
       client_version=EXCLUDED.client_version, last_seen_at=now()
       RETURNING id`,
      [input.deviceBindingId, input.deviceName, input.clientVersion]
    );
    const deviceId = deviceResult.rows[0].id;
    const existing = await client.query(
      "SELECT id FROM xtv_activations WHERE license_id=$1 AND device_id=$2 AND status='active'",
      [license.id, deviceId]
    );
    if (!existing.rowCount) {
      const count = await client.query(
        "SELECT count(*)::int AS count FROM xtv_activations WHERE license_id=$1 AND status='active'",
        [license.id]
      );
      if (count.rows[0].count >= license.max_activations) {
        await client.query(
          "INSERT INTO xtv_audit_events(event_type,license_id,device_binding_id,outcome,detail_code,request_ip) VALUES ('activate',$1,$2,'denied','ACTIVATION_LIMIT',$3)",
          [license.id, input.deviceBindingId, req.ip]
        );
        await client.query('COMMIT');
        return res.status(409).json({ error: 'ACTIVATION_LIMIT' });
      }
      await client.query(
        "INSERT INTO xtv_activations(license_id,device_id) VALUES ($1,$2)",
        [license.id, deviceId]
      );
    } else {
      await client.query(
        "UPDATE xtv_activations SET last_validated_at=now() WHERE license_id=$1 AND device_id=$2 AND status='active'",
        [license.id, deviceId]
      );
    }
    await client.query(
      "INSERT INTO xtv_audit_events(event_type,license_id,device_binding_id,outcome,request_ip) VALUES ('activate',$1,$2,'success',$3)",
      [license.id, input.deviceBindingId, req.ip]
    );
    await client.query('COMMIT');
    const token = jwt.sign(
      { sub: license.id, device: input.deviceBindingId, type: 'xtv_license' },
      config.JWT_SECRET,
      { expiresIn: config.JWT_TTL as jwt.SignOptions['expiresIn'], issuer: 'xtouchvibe' }
    );
    return res.json({
      accessToken: token,
      tokenType: 'Bearer',
      license: { plan: license.plan, expiresAt: license.expires_at, maxActivations: license.max_activations }
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    next(error);
  } finally {
    client.release();
  }
});

router.post('/license/validate', async (req, res) => {
  const header = req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'TOKEN_REQUIRED' });
  try {
    const claims = jwt.verify(token, config.JWT_SECRET, { issuer: 'xtouchvibe' }) as jwt.JwtPayload;
    if (claims.type !== 'xtv_license' || typeof claims.sub !== 'string' || typeof claims.device !== 'string') {
      return res.status(401).json({ error: 'TOKEN_INVALID' });
    }
    const result = await pool.query(
      `SELECT l.status, l.expires_at, a.status AS activation_status
       FROM xtv_licenses l
       JOIN xtv_activations a ON a.license_id=l.id
       JOIN xtv_devices d ON d.id=a.device_id
       WHERE l.id=$1 AND d.binding_id=$2`,
      [claims.sub, claims.device]
    );
    const row = result.rows[0];
    if (!row || row.status !== 'active' || row.activation_status !== 'active' ||
        (row.expires_at && new Date(row.expires_at) <= new Date())) {
      return res.status(403).json({ valid: false, error: 'LICENSE_INACTIVE' });
    }
    await pool.query(
      `UPDATE xtv_activations a SET last_validated_at=now()
       FROM xtv_devices d WHERE a.device_id=d.id AND a.license_id=$1 AND d.binding_id=$2 AND a.status='active'`,
      [claims.sub, claims.device]
    );
    return res.json({ valid: true, checkedAt: new Date().toISOString() });
  } catch {
    return res.status(401).json({ error: 'TOKEN_INVALID' });
  }
});

router.get('/updates/check', async (req, res) => {
  const channel = req.query.channel === 'beta' ? 'beta' : 'stable';
  const current = typeof req.query.version === 'string' ? req.query.version : '0.0.0';
  const result = await pool.query(
    `SELECT id, version, build_number, channel, download_url, sha256, minimum_ios, notes
     FROM xtv_releases WHERE published=true AND channel=$1
     ORDER BY created_at DESC LIMIT 1`,
    [channel]
  );
  const release = result.rows[0];
  if (!release || release.version === current) return res.json({ updateAvailable: false });
  return res.json({ updateAvailable: true, release });
});

router.post('/admin/licenses', requireAdmin, async (req, res, next) => {
  const schema = z.object({
    plan: z.string().min(1).max(40).default('standard'),
    maxActivations: z.number().int().min(1).max(1000).default(1),
    expiresAt: z.string().datetime().nullable().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() });
  const licenseKey = 'XTV-' + randomBytes(18).toString('hex').toUpperCase();
  try {
    const result = await pool.query(
      'INSERT INTO xtv_licenses(key_hash,plan,max_activations,expires_at) VALUES($1,$2,$3,$4) RETURNING id,plan,status,max_activations,expires_at,created_at',
      [hashKey(licenseKey), parsed.data.plan, parsed.data.maxActivations, parsed.data.expiresAt ?? null]
    );
    return res.status(201).json({ licenseKey, license: result.rows[0], warning: 'Save this key now; it cannot be retrieved later.' });
  } catch (error) { next(error); }
});

router.get('/admin/licenses', requireAdmin, async (_req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id,plan,status,max_activations,expires_at,created_at FROM xtv_licenses ORDER BY created_at DESC LIMIT 500'
    );
    return res.json({ items: result.rows });
  } catch (error) { next(error); }
});

router.get('/admin/devices', requireAdmin, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT d.binding_id,d.device_name,d.client_version,d.first_seen_at,d.last_seen_at,
       l.id AS license_id,l.plan,a.status AS activation_status
       FROM xtv_devices d JOIN xtv_activations a ON a.device_id=d.id
       JOIN xtv_licenses l ON l.id=a.license_id ORDER BY d.last_seen_at DESC LIMIT 1000`
    );
    return res.json({ items: result.rows });
  } catch (error) { next(error); }
});

router.post('/admin/releases', requireAdmin, async (req, res, next) => {
  const schema = z.object({
    version: z.string().min(1).max(40),
    buildNumber: z.number().int().min(1),
    channel: z.enum(['stable','beta']).default('stable'),
    downloadUrl: z.string().url(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    minimumIos: z.string().max(20).default('14.0'),
    notes: z.string().max(2000).default(''),
    published: z.boolean().default(false)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() });
  try {
    const v = parsed.data;
    const result = await pool.query(
      `INSERT INTO xtv_releases(version,build_number,channel,download_url,sha256,minimum_ios,notes,published)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [v.version,v.buildNumber,v.channel,v.downloadUrl,v.sha256.toLowerCase(),v.minimumIos,v.notes,v.published]
    );
    return res.status(201).json({ release: result.rows[0] });
  } catch (error) { next(error); }
});

export default router;
