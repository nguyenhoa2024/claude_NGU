import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { query } from '../db/pool';
import { err } from '../utils/http';
import { Role, Permission, hasPermission } from '../modules/auth/permissions';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  status: string;
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}

export const SESSION_COOKIE = 'im_session';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Resolve the session from the signed cookie, attach req.user. Does not reject. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = (req.signedCookies && req.signedCookies[SESSION_COOKIE]) || null;
    if (!token) return next();
    const tokenHash = hashToken(token);
    const { rows } = await query<any>(
      `SELECT s.id AS session_id, s.expires_at, s.revoked_at,
              u.id, u.username, u.display_name, u.role, u.status
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1`,
      [tokenHash]
    );
    const row = rows[0];
    if (!row) return next();
    if (row.revoked_at || new Date(row.expires_at) < new Date()) return next();
    if (row.status !== 'active') return next();
    req.user = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role,
      status: row.status,
      sessionId: row.session_id,
    };
    next();
  } catch (e) {
    next(e);
  }
}

/** Require an authenticated, active user. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(err.unauthorized());
  next();
}

/** Require a specific permission (checked against the user's role). */
export function requirePermission(perm: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(err.unauthorized());
    if (!hasPermission(req.user.role, perm)) return next(err.forbidden(`Missing permission: ${perm}`));
    next();
  };
}

/** Require staff (admin or super_admin). */
export function requireStaff(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(err.unauthorized());
  if (req.user.role === 'customer') return next(err.forbidden('Admin area only'));
  next();
}
