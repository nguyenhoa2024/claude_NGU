/**
 * Activator signing core — asymmetric RSA-2048 / RSASSA-PSS (PS256, SHA-256).
 *
 * The PRIVATE signing key never leaves the server and is stored encrypted at
 * rest (AES-256-GCM via ENCRYPTION_KEY, reusing the Account-secret cipher).
 * Only the PUBLIC key (SPKI PEM) is exportable, for client-side verification.
 *
 * Tokens are a compact, first-party JWS-like structure we fully control:
 *   base64url(header) "." base64url(payload) "." base64url(signature)
 *   header = { alg:'PS256', kid, typ }   typ = 'ENT' (entitlement) | 'LIC' (offline license)
 * The signing input is the ASCII string `${b64url(header)}.${b64url(payload)}`.
 * A standards-aligned RS-PSS signature over JSON claims is verifiable by iOS
 * (Security framework, kSecKeyAlgorithmRSASignatureMessagePSSSHA256).
 */
import crypto from 'crypto';
import { query, withTransaction } from '../../db/pool';
import { encryptSecret, decryptSecret } from '../../utils/crypto';

const ALGO = 'PS256';
const PSS = {
  padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
  saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
};
// Postgres advisory-lock key (arbitrary constant) to serialize key creation.
const KEYGEN_LOCK = 741285963;

export interface ActiveKey {
  kid: string;
  publicKeyPem: string;
  privateKeyPem: string;
}

// In-memory caches keyed by kid. Private keys are only cached in process memory,
// never written anywhere in cleartext.
const privCache = new Map<string, string>();
const pubCache = new Map<string, string>();

function b64url(buf: Buffer | string): string {
  return (Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8'))
    .toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s: string): Buffer {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}

function newKid(): string {
  return 'k' + crypto.randomBytes(6).toString('hex');
}

/** Generate a new RSA-2048 keypair, store it (encrypted), make it the only active key. */
export async function rotateKey(createdBy?: string | null): Promise<string> {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const kid = newKid();
  const privEnc = encryptSecret(privateKey);
  await withTransaction(async (client) => {
    await client.query(`UPDATE activator_keys SET status='retired', retired_at=now() WHERE status='active'`);
    await client.query(
      `INSERT INTO activator_keys(kid, algo, public_key_pem, private_key_enc, status, created_by)
       VALUES ($1,$2,$3,$4,'active',$5)`,
      [kid, ALGO, publicKey, privEnc, createdBy ?? null]
    );
  });
  pubCache.set(kid, publicKey);
  privCache.set(kid, privateKey);
  return kid;
}

/** Return the current active key, creating one on first use (race-safe). */
export async function ensureActiveKey(): Promise<ActiveKey> {
  const existing = await query<any>(
    `SELECT kid, public_key_pem, private_key_enc FROM activator_keys WHERE status='active' LIMIT 1`
  );
  if (existing.rows[0]) {
    const row = existing.rows[0];
    const privateKeyPem = privCache.get(row.kid) ?? decryptSecret(row.private_key_enc);
    privCache.set(row.kid, privateKeyPem);
    pubCache.set(row.kid, row.public_key_pem);
    return { kid: row.kid, publicKeyPem: row.public_key_pem, privateKeyPem };
  }
  // None yet — create one under an advisory lock so concurrent callers agree.
  await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [KEYGEN_LOCK]);
    const again = await client.query(`SELECT 1 FROM activator_keys WHERE status='active' LIMIT 1`);
    if (again.rowCount === 0) {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      await client.query(
        `INSERT INTO activator_keys(kid, algo, public_key_pem, private_key_enc, status)
         VALUES ($1,$2,$3,$4,'active')`,
        [newKid(), ALGO, publicKey, encryptSecret(privateKey)]
      );
    }
  });
  return ensureActiveKey();
}

/** Resolve a public key PEM by kid (cached), for verification of any token. */
async function publicKeyFor(kid: string): Promise<string | null> {
  if (pubCache.has(kid)) return pubCache.get(kid)!;
  const { rows } = await query<any>(`SELECT public_key_pem FROM activator_keys WHERE kid=$1`, [kid]);
  if (!rows[0]) return null;
  pubCache.set(kid, rows[0].public_key_pem);
  return rows[0].public_key_pem;
}

/** Sign a claims object into a compact token using the active key. */
export async function signToken(typ: 'ENT' | 'LIC', claims: Record<string, unknown>): Promise<string> {
  const key = await ensureActiveKey();
  const header = { alg: ALGO, kid: key.kid, typ };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  const sig = crypto.sign('sha256', Buffer.from(signingInput, 'ascii'), { key: key.privateKeyPem, ...PSS });
  return `${signingInput}.${b64url(sig)}`;
}

export interface VerifyResult {
  ok: boolean;
  error?: string;
  header?: { alg: string; kid: string; typ: string };
  claims?: Record<string, any>;
}

/** Verify a token's signature (against its kid) and structure. Does NOT check expiry/status. */
export async function verifyToken(token: string): Promise<VerifyResult> {
  if (typeof token !== 'string') return { ok: false, error: 'malformed' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, error: 'malformed' };
  const [h, p, s] = parts;
  let header: any;
  let claims: any;
  try {
    header = JSON.parse(b64urlDecode(h).toString('utf8'));
    claims = JSON.parse(b64urlDecode(p).toString('utf8'));
  } catch {
    return { ok: false, error: 'malformed' };
  }
  if (!header || header.alg !== ALGO || typeof header.kid !== 'string') return { ok: false, error: 'bad_header' };
  const pub = await publicKeyFor(header.kid);
  if (!pub) return { ok: false, error: 'unknown_key' };
  let valid = false;
  try {
    valid = crypto.verify('sha256', Buffer.from(`${h}.${p}`, 'ascii'), { key: pub, ...PSS }, b64urlDecode(s));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, error: 'bad_signature' };
  return { ok: true, header, claims };
}

/** Public keys for client distribution (active first). Never includes private material. */
export async function listPublicKeys(): Promise<Array<{ kid: string; algo: string; publicKeyPem: string; status: string; createdAt: string }>> {
  const { rows } = await query<any>(
    `SELECT kid, algo, public_key_pem, status, created_at FROM activator_keys ORDER BY (status='active') DESC, created_at DESC`
  );
  return rows.map((r) => ({ kid: r.kid, algo: r.algo, publicKeyPem: r.public_key_pem, status: r.status, createdAt: r.created_at }));
}

/**
 * Generate a formatted, high-entropy license key: TIPA-XXXXX-XXXXX-XXXXX-XXXXX
 * using Crockford base32 (no ambiguous chars). ~100 bits of entropy.
 */
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function generateLicenseKey(prefix = 'TIPA'): string {
  const bytes = crypto.randomBytes(16);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  const groups = out.slice(0, 20).match(/.{1,5}/g) ?? [];
  return `${prefix}-${groups.join('-')}`;
}

/** For tests: clear in-process caches. */
export function _clearKeyCaches(): void {
  privCache.clear();
  pubCache.clear();
}
