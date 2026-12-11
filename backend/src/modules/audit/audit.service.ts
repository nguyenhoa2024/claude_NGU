import { Request } from 'express';
import { query } from '../../db/pool';
import { log } from '../../utils/logger';

export type AuditCategory = 'activity' | 'audit' | 'security';
export type AuditResult = 'success' | 'denied' | 'error';

export interface AuditEntry {
  category?: AuditCategory;
  actorUserId?: string | null;
  actorUsername?: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string;
  result?: AuditResult;
  requestId?: string;
  ip?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Record an audit/activity event. Never store secret values in metadata —
 * callers must pass only non-sensitive descriptors (counts, ids, field names).
 */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs(category, actor_user_id, actor_username, action,
                              resource_type, resource_id, result, request_id, ip, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        entry.category ?? 'activity',
        entry.actorUserId ?? null,
        entry.actorUsername ?? null,
        entry.action,
        entry.resourceType ?? null,
        entry.resourceId ?? null,
        entry.result ?? 'success',
        entry.requestId ?? null,
        entry.ip ?? null,
        JSON.stringify(entry.metadata ?? {}),
      ]
    );
  } catch (e) {
    // Auditing must never break the request flow, but failures are logged.
    log.error('audit write failed', { action: entry.action, error: (e as Error).message });
  }
}

/** Convenience wrapper that pulls actor/ip/requestId from the request. */
export async function auditReq(req: Request, entry: Omit<AuditEntry, 'actorUserId' | 'actorUsername' | 'ip' | 'requestId'>) {
  await audit({
    ...entry,
    actorUserId: req.user?.id ?? null,
    actorUsername: req.user?.username ?? null,
    ip: req.ip,
    requestId: req.requestId,
  });
}
