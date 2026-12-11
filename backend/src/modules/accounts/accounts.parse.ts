/** Parsing & validation for bulk account import (format: UID|PASS|COOKIE|TOKEN per line). */

export interface ParsedLine {
  lineNo: number;
  raw: string;
  uid: string;
  password: string;
  cookie: string;
  token: string;
  valid: boolean;
  error?: string;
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
    if (trimmed === '') return; // skip empty lines
    const parts = trimmed.split('|');
    const [uid = '', password = '', cookie = '', token = ''] = parts.map((p) => p.trim());
    let valid = true;
    let error: string | undefined;

    if (parts.length < 1 || uid === '') {
      valid = false;
      error = 'Missing UID';
    } else if (parts.length > 4) {
      valid = false;
      error = 'Too many fields (expected UID|PASS|COOKIE|TOKEN)';
    } else if (uid.length > 256) {
      valid = false;
      error = 'UID too long';
    }

    if (valid) {
      if (seen.has(uid)) {
        dupInInput++;
      }
      seen.add(uid);
    }

    lines.push({ lineNo: idx + 1, raw: trimmed, uid, password, cookie, token, valid, error });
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
