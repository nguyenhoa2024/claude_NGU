import { Router, Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { z } from 'zod';
import { query } from '../../db/pool';
import { err } from '../../utils/http';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { auditReq } from '../audit/audit.service';
import { inspectTipa } from './tipa.inspect';

// Hard cap on a single package upload. Enforced while streaming so a client can
// never buffer unbounded bytes into memory.
const MAX_UPLOAD_BYTES = 400 * 1024 * 1024;

const router = Router();
router.use(requireAuth);

const STORE = process.env.PACKAGE_STORE || path.resolve(process.cwd(), 'packages_store');
const TMP = path.join(STORE, 'tmp');
fs.mkdirSync(TMP, { recursive: true });

function publicPkg(r: any) {
  return {
    id: r.id,
    name: r.name,
    bundleId: r.bundle_id,
    version: r.version,
    build: r.build,
    minOs: r.min_os,
    platforms: r.platforms ? String(r.platforms).split(',').filter(Boolean) : [],
    sizeBytes: Number(r.size_bytes),
    sha256: r.sha256,
    checksumOk: true, // stored file is content-addressed by its own sha256
    originalFilename: r.original_filename,
    metadata: r.metadata ?? {},
    uploadedBy: r.uploaded_by ?? null,
    uploaderName: r.uploader_name ?? undefined,
    archived: r.archived,
    createdAt: r.created_at,
  };
}

// ---------- List ----------
router.get('/', requirePermission('packages.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize ?? '20'), 10) || 20));
    const search = String(req.query.search ?? '').trim();
    const includeArchived = String(req.query.archived ?? '') === 'true';

    const where: string[] = [];
    const params: any[] = [];
    if (!includeArchived) where.push('p.archived = false');
    if (search) {
      params.push(`%${search}%`);
      where.push(`(p.name ILIKE $${params.length} OR p.bundle_id ILIKE $${params.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRes = await query<{ count: string }>(`SELECT count(*)::text AS count FROM packages p ${whereSql}`, params);
    const total = parseInt(countRes.rows[0].count, 10);

    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await query<any>(
      `SELECT p.*, u.username AS uploader_name
         FROM packages p LEFT JOIN users u ON u.id = p.uploaded_by
         ${whereSql} ORDER BY p.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({ items: rows.map(publicPkg), total, page, pageSize });
  } catch (e) { next(e); }
});

// ---------- Detail ----------
router.get('/:id', requirePermission('packages.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>(
      `SELECT p.*, u.username AS uploader_name FROM packages p LEFT JOIN users u ON u.id = p.uploaded_by WHERE p.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) throw err.notFound('Package not found');
    res.json(publicPkg(rows[0]));
  } catch (e) { next(e); }
});

// ---------- Upload (raw body streamed to disk; no multipart dependency) ----------
// Client sends the file bytes as the request body with:
//   Content-Type: application/octet-stream
//   ?filename=<original name>&sha256=<optional expected checksum>
// The body is streamed straight to a temp file while the SHA-256 and size are
// computed incrementally — nothing is buffered whole in memory, and the size cap
// is enforced mid-stream.
router.post(
  '/',
  requirePermission('packages.upload'),
  async (req: Request, res: Response, next: NextFunction) => {
    let tmpPath = '';
    try {
      const filename = String(req.query.filename ?? 'package.tipa').slice(0, 256);
      const expectedSha = String(req.query.sha256 ?? '').trim().toLowerCase();

      tmpPath = path.join(TMP, `up_${crypto.randomUUID()}`);
      const { sha256, size } = await new Promise<{ sha256: string; size: number }>((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const ws = fs.createWriteStream(tmpPath);
        let total = 0;
        let failed = false;
        const bail = (e: unknown) => { if (!failed) { failed = true; ws.destroy(); req.destroy(); reject(e); } };
        req.on('data', (c: Buffer) => {
          total += c.length;
          if (total > MAX_UPLOAD_BYTES) { bail(err.badRequest('Upload exceeds the 400 MB limit', 'too_large')); return; }
          hash.update(c);
        });
        req.on('error', bail);
        ws.on('error', bail);
        ws.on('finish', () => { if (!failed) resolve({ sha256: hash.digest('hex'), size: total }); });
        req.pipe(ws);
      });

      if (size === 0) throw err.badRequest('Empty upload');
      if (expectedSha && expectedSha !== sha256) {
        throw err.unprocessable('Checksum mismatch — upload corrupted', 'checksum_mismatch');
      }

      const meta = inspectTipa(tmpPath);
      if (!meta.ok) {
        // invalid_file / not_a_zip / no_info_plist / bad_plist / inspector_failed
        throw err.unprocessable('Not a valid .tipa package', meta.error || 'invalid_file');
      }
      if (!meta.bundleId) throw err.unprocessable('Package has no bundle identifier', 'no_bundle_id');

      const dup = await query('SELECT 1 FROM packages WHERE sha256 = $1', [sha256]);
      if (dup.rowCount > 0) throw err.conflict('This exact package is already in the library', 'duplicate_package');

      const finalPath = path.join(STORE, `${sha256}.tipa`);
      fs.renameSync(tmpPath, finalPath);
      tmpPath = '';

      const { rows } = await query<any>(
        `INSERT INTO packages(name, bundle_id, version, build, min_os, platforms, size_bytes, sha256, original_filename, storage_path, metadata, uploaded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          meta.name || meta.bundleId,
          meta.bundleId,
          meta.version || '',
          meta.build || '',
          meta.minOs || '',
          meta.platforms || '',
          size,
          sha256,
          filename,
          finalPath,
          JSON.stringify({ executable: meta.executable || '' }),
          req.user!.id,
        ]
      );
      await auditReq(req, { category: 'audit', action: 'package.upload', resourceType: 'package', resourceId: rows[0].id, metadata: { bundleId: meta.bundleId, version: meta.version, sha256 } });
      res.status(201).json(publicPkg(rows[0]));
    } catch (e) {
      if (tmpPath && fs.existsSync(tmpPath)) { try { fs.unlinkSync(tmpPath); } catch { /* ignore */ } }
      next(e);
    }
  }
);

// ---------- Archive / unarchive ----------
const archiveSchema = z.object({ archived: z.boolean() });
router.post('/:id/archive', requirePermission('packages.delete'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = archiveSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid payload');
    const { rows } = await query<any>('UPDATE packages SET archived = $1 WHERE id = $2 RETURNING *', [parsed.data.archived, req.params.id]);
    if (!rows[0]) throw err.notFound('Package not found');
    await auditReq(req, { category: 'audit', action: 'package.archive', resourceType: 'package', resourceId: rows[0].id, metadata: { archived: parsed.data.archived } });
    res.json(publicPkg(rows[0]));
  } catch (e) { next(e); }
});

// ---------- Delete (removes DB row + file on disk) ----------
router.delete('/:id', requirePermission('packages.delete'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>('SELECT * FROM packages WHERE id = $1', [req.params.id]);
    const pkg = rows[0];
    if (!pkg) throw err.notFound('Package not found');
    await query('DELETE FROM packages WHERE id = $1', [pkg.id]);
    if (pkg.storage_path && fs.existsSync(pkg.storage_path)) { try { fs.unlinkSync(pkg.storage_path); } catch { /* ignore */ } }
    await auditReq(req, { category: 'audit', action: 'package.delete', resourceType: 'package', resourceId: pkg.id, metadata: { bundleId: pkg.bundle_id, sha256: pkg.sha256 } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Download the stored artifact (audited) ----------
router.get('/:id/download', requirePermission('packages.view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<any>('SELECT * FROM packages WHERE id = $1', [req.params.id]);
    const pkg = rows[0];
    if (!pkg) throw err.notFound('Package not found');
    if (!pkg.storage_path || !fs.existsSync(pkg.storage_path)) throw err.notFound('Artifact missing on disk');
    await auditReq(req, { category: 'audit', action: 'package.download', resourceType: 'package', resourceId: pkg.id, metadata: { sha256: pkg.sha256 } });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${(pkg.original_filename || 'package.tipa').replace(/[^\w.\-]/g, '_')}"`);
    fs.createReadStream(pkg.storage_path).pipe(res);
  } catch (e) { next(e); }
});

export default router;
