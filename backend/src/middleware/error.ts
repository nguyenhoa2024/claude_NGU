import { Request, Response, NextFunction } from 'express';
import { ApiError, newRequestId } from '../utils/http';
import { log } from '../utils/logger';

/** Attach a request id to every request for traceability. */
export function requestId(req: Request, res: Response, next: NextFunction) {
  req.requestId = newRequestId();
  res.setHeader('X-Request-Id', req.requestId);
  next();
}

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'not_found', message: 'Resource not found' } });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(e: any, req: Request, res: Response, _next: NextFunction) {
  const isApi = e instanceof ApiError;
  const status = isApi ? e.status : 500;
  const code = isApi ? e.code : 'internal_error';
  const message = isApi ? e.message : 'Internal server error';
  if (!isApi || status >= 500) {
    log.error('request error', { requestId: req.requestId, path: req.path, method: req.method, error: e?.message, stack: req.app.get('env') === 'production' ? undefined : e?.stack });
  }
  res.status(status).json({ error: { code, message, requestId: req.requestId } });
}
