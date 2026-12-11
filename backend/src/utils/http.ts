import { randomToken } from './crypto';

/** Standard API error with HTTP status. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const err = {
  badRequest: (msg = 'Bad request', code = 'bad_request') => new ApiError(400, code, msg),
  unauthorized: (msg = 'Not authenticated', code = 'unauthorized') => new ApiError(401, code, msg),
  forbidden: (msg = 'Forbidden', code = 'forbidden') => new ApiError(403, code, msg),
  notFound: (msg = 'Not found', code = 'not_found') => new ApiError(404, code, msg),
  conflict: (msg = 'Conflict', code = 'conflict') => new ApiError(409, code, msg),
  unprocessable: (msg = 'Unprocessable', code = 'unprocessable') => new ApiError(422, code, msg),
  tooMany: (msg = 'Too many requests', code = 'rate_limited') => new ApiError(429, code, msg),
};

export function newRequestId(): string {
  return randomToken(8);
}
