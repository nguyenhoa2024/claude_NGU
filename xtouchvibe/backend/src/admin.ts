import { timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config';

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const supplied = req.header('x-xtv-admin-token') ?? '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(config.ADMIN_API_TOKEN);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'ADMIN_UNAUTHORIZED' });
    return;
  }
  next();
}
