import crypto from 'crypto';
import { env } from '../config/env';

/**
 * Authenticated encryption for Account secrets (password / cookie / token) at rest.
 * Format stored in DB (text): v<keyVersion>:<iv_b64>:<tag_b64>:<ciphertext_b64>
 * Algorithm: AES-256-GCM. Key comes from ENCRYPTION_KEY (kept outside source control).
 */
const ALGO = 'aes-256-gcm';

export function encryptSecret(plaintext: string): string {
  if (plaintext == null) plaintext = '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, env.encryptionKey, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v${env.encryptionKeyVersion}:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return '';
  const parts = stored.split(':');
  if (parts.length !== 4) throw new Error('Malformed ciphertext');
  const [, ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv(ALGO, env.encryptionKey, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString('utf8');
}

/** Mask a secret for display: keep nothing, show a fixed dot string. */
export function maskSecret(hasValue: boolean): string {
  return hasValue ? '••••••••' : '';
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}
