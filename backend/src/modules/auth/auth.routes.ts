import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../db/pool';
import { env } from '../../config/env';
import { err } from '../../utils/http';
import { randomToken } from '../../utils/crypto';
import { SESSION_COOKIE, hashToken, requireAuth } from '../../middleware/auth';
import { permissionsForRole } from './permissions';
import { audit } from '../audit/audit.service';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'rate_limited', message: 'Too many login attempts. Try again later.' } },
});

const loginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

function setSessionCookie(res: Response, token: string, ttlHours: number) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isTls, // auto-enabled when the server runs over HTTPS
    signed: true,
    maxAge: ttlHours * 3600 * 1000,
    path: '/',
  });
}

/** Effective session lifetime: the admin-configured Settings value if present and
 *  sane (1..168h), else the env default. Keeps the Settings control honest rather
 *  than inert. */
async function effectiveSessionTtlHours(): Promise<number> {
  try {
    const { rows } = await query<any>(`SELECT value FROM app_settings WHERE key = 'sessionTimeoutHours'`);
    if (rows[0] != null) {
      const raw = rows[0].value;
      const v = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
      if (Number.isFinite(v) && v >= 1 && v <= 168) return v;
    }
  } catch { /* fall back to env default */ }
  return env.sessionTtlHours;
}

router.post('/login', loginLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Invalid credentials payload');
    const { username, password } = parsed.data;

    const { rows } = await query<any>(
      `SELECT id, username, display_name, password_hash, role, status, failed_logins, locked_until
         FROM users WHERE username = $1`,
      [username]
    );
    const user = rows[0];

    // Generic failure to avoid user enumeration
    const genericFail = () => {
      throw err.unauthorized('Invalid username or password');
    };

    if (!user) {
      await audit({ category: 'security', action: 'login.failed', actorUsername: username, result: 'denied', ip: req.ip, metadata: { reason: 'no_user' } });
      return genericFail();
    }
    if (user.status === 'disabled') {
      await audit({ category: 'security', action: 'login.denied', actorUserId: user.id, actorUsername: username, result: 'denied', ip: req.ip, metadata: { reason: 'disabled' } });
      throw err.forbidden('Account is disabled');
    }
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      await audit({ category: 'security', action: 'login.denied', actorUserId: user.id, actorUsername: username, result: 'denied', ip: req.ip, metadata: { reason: 'locked' } });
      throw err.forbidden('Account is temporarily locked. Try again later.');
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      const failed = (user.failed_logins ?? 0) + 1;
      const lock = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null;
      await query(
        `UPDATE users SET failed_logins = $1, locked_until = $2::timestamptz,
                status = CASE WHEN $2::timestamptz IS NOT NULL THEN 'locked'::user_status ELSE status END,
                updated_at = now()
           WHERE id = $3`,
        [failed, lock, user.id]
      );
      await audit({ category: 'security', action: 'login.failed', actorUserId: user.id, actorUsername: username, result: 'denied', ip: req.ip, metadata: { failed, locked: !!lock } });
      return genericFail();
    }

    // Success: reset counters, unlock if it was auto-locked
    await query(
      `UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = now(),
              status = CASE WHEN status = 'locked' THEN 'active'::user_status ELSE status END,
              updated_at = now()
         WHERE id = $1`,
      [user.id]
    );

    const token = randomToken(32);
    const ttlHours = await effectiveSessionTtlHours();
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    await query(
      `INSERT INTO user_sessions(user_id, token_hash, ip, user_agent, expires_at)
       VALUES ($1,$2,$3,$4,$5)`,
      [user.id, hashToken(token), req.ip, (req.headers['user-agent'] || '').slice(0, 300), expiresAt]
    );
    setSessionCookie(res, token, ttlHours);
    await audit({ category: 'security', action: 'login.success', actorUserId: user.id, actorUsername: username, result: 'success', ip: req.ip });

    res.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
        permissions: permissionsForRole(user.role),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.signedCookies?.[SESSION_COOKIE];
    if (token) {
      await query('UPDATE user_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hashToken(token)]);
      if (req.user) await audit({ category: 'security', action: 'logout', actorUserId: req.user.id, actorUsername: req.user.username, ip: req.ip });
    }
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const u = req.user!;
  res.json({
    user: {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      permissions: permissionsForRole(u.role),
    },
  });
});

const changePwSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});

router.post('/change-password', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = changePwSchema.safeParse(req.body);
    if (!parsed.success) throw err.badRequest('Password must be at least 8 characters');
    const { currentPassword, newPassword } = parsed.data;
    const { rows } = await query<any>('SELECT password_hash FROM users WHERE id = $1', [req.user!.id]);
    const ok = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!ok) throw err.badRequest('Current password is incorrect', 'wrong_password');
    const hash = await bcrypt.hash(newPassword, 12);
    await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, req.user!.id]);
    // Revoke all other sessions on password change
    await query('UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL', [req.user!.id, req.user!.sessionId]);
    await audit({ category: 'security', action: 'password.change', actorUserId: req.user!.id, actorUsername: req.user!.username, ip: req.ip });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
