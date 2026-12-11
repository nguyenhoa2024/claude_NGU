/**
 * Parsing & validation for 9-field bulk account import.
 * Format (exactly 9 fields, '|'-separated, in this order):
 *   UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chú|Trạng Thái
 *
 * Security: error messages must never contain PASS, COOKIE, TOKEN or PASSMAIL values.
 */

export const ACCOUNT_STATUSES = ['active', 'inactive', 'error'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Field order / count is a hard contract. */
export const FIELD_COUNT = 9;

const LIMITS = {
  uid: 256,
  password: 4096,
  cookie: 16384,
  token: 16384,
  mail: 320,
  passmail: 4096,
  geo: 128,
  note: 2000,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Map a free-text status value onto the fixed enum. Empty -> 'active'. Unknown -> null (reject). */
export function normalizeStatus(input: string): AccountStatus | null {
  const s = input.trim().toLowerCase();
  if (s === '') return 'active';
  if (['active', 'hoạt động', 'hoat dong', 'enabled', 'enable', 'on', '1', 'true', 'ok'].includes(s)) return 'active';
  if (['inactive', 'ngừng', 'ngung', 'pending', 'paused', 'disabled', 'disable', 'off', '0', 'false'].includes(s)) return 'inactive';
  if (['error', 'lỗi', 'loi', 'failed', 'fail', 'err'].includes(s)) return 'error';
  return null;
}

export interface ParsedLine {
  lineNo: number;
  uid: string;
  password: string;
  cookie: string;
  token: string;
  mail: string;
  passmail: string;
  geo: string;
  note: string;
  status: AccountStatus;
  valid: boolean;
  error?: string; // safe reason, never contains secret values
}

export interface ParseResult {
  lines: ParsedLine[];
  total: number;
  valid: number;
  invalid: number;
  duplicatesInInput: number;
}

export function parseBulk(text: string): ParseResult {
  const rows = text.split(/\r?\n/);
  const lines: ParsedLine[] = [];
  const seen = new Set<string>();
  let dupInInput = 0;

  rows.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed === '') return; // skip blank / whitespace-only lines

    const parts = raw.split('|');
    // Only trim leading/trailing whitespace per field; keep meaningful inner spaces.
    const f = parts.map((p) => p.trim());
    const [uid = '', password = '', cookie = '', token = '', mail = '', passmail = '', geo = '', note = '', statusRaw = ''] = f;

    let valid = true;
    let error: string | undefined;

    const fail = (msg: string) => { if (valid) { valid = false; error = msg; } };

    if (parts.length < FIELD_COUNT) {
      fail(`Thiếu trường (cần đúng ${FIELD_COUNT}: UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chú|Trạng Thái)`);
    } else if (parts.length > FIELD_COUNT) {
      fail(`Thừa trường hoặc có ký tự "|" bên trong giá trị (cần đúng ${FIELD_COUNT} trường)`);
    }

    if (valid && uid === '') fail('Thiếu UID');
    if (valid && uid.length > LIMITS.uid) fail('UID quá dài');
    if (valid && password.length > LIMITS.password) fail('PASS quá dài');
    if (valid && cookie.length > LIMITS.cookie) fail('COOKIE quá dài');
    if (valid && token.length > LIMITS.token) fail('TOKEN quá dài');
    if (valid && mail.length > LIMITS.mail) fail('MAIL quá dài');
    if (valid && passmail.length > LIMITS.passmail) fail('PASSMAIL quá dài');
    if (valid && geo.length > LIMITS.geo) fail('GEO quá dài');
    if (valid && note.length > LIMITS.note) fail('Ghi Chú quá dài');
    if (valid && mail !== '' && !EMAIL_RE.test(mail)) fail('MAIL sai định dạng');

    let status: AccountStatus = 'active';
    if (valid) {
      const ns = normalizeStatus(statusRaw);
      if (ns === null) fail('Trạng Thái không hợp lệ');
      else status = ns;
    }

    if (valid) {
      if (seen.has(uid)) dupInInput++;
      seen.add(uid);
    }

    lines.push({ lineNo: idx + 1, uid, password, cookie, token, mail, passmail, geo, note, status, valid, error });
  });

  const valid = lines.filter((l) => l.valid).length;
  return {
    lines,
    total: lines.length,
    valid,
    invalid: lines.length - valid,
    duplicatesInInput: dupInInput,
  };
}
