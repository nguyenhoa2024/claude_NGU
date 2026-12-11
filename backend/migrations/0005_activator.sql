-- iPhone Manager — Activator / License Management (TIPA Phase C + D, server-side)
-- LAN-first, owner-managed. All secrets (signing private key) stored encrypted
-- (AES-256-GCM via ENCRYPTION_KEY). License keys are product identifiers, not
-- user passwords; stored as-is so an admin can re-display/export them.
-- Rollback: DROP TABLE activation_events, license_activations, licenses, activator_keys;
--           DROP TYPE license_status; (in that order, after removing dependents).

-- ---------- Signing keys (asymmetric, RSA-2048 / RSASSA-PSS) ----------
-- Exactly one key is 'active' at a time (enforced by a partial unique index).
-- Older keys are 'retired' but kept so previously issued artifacts still verify
-- by their key id (kid). The PRIVATE key is encrypted at rest; never in git.
CREATE TABLE IF NOT EXISTS activator_keys (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kid              TEXT NOT NULL UNIQUE,            -- short key id, embedded in tokens
  algo             TEXT NOT NULL DEFAULT 'PS256',   -- RSASSA-PSS, SHA-256
  public_key_pem   TEXT NOT NULL,                   -- SPKI PEM, safe to export to clients
  private_key_enc  TEXT NOT NULL,                   -- AES-256-GCM ciphertext of PKCS8 PEM
  status           TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'retired'
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  retired_at       TIMESTAMPTZ,
  created_by       UUID REFERENCES users(id) ON DELETE SET NULL
);
-- At most one active signing key.
CREATE UNIQUE INDEX IF NOT EXISTS uq_activator_keys_active
  ON activator_keys ((status)) WHERE status = 'active';

-- ---------- Licenses ----------
DO $$ BEGIN
  CREATE TYPE license_status AS ENUM ('active', 'suspended', 'revoked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS licenses (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_key      TEXT NOT NULL UNIQUE,            -- the credential the client holds
  product          TEXT NOT NULL DEFAULT 'tipa-client',
  plan             TEXT NOT NULL DEFAULT '',
  features         JSONB NOT NULL DEFAULT '[]'::jsonb,  -- array of feature strings
  status           license_status NOT NULL DEFAULT 'active',
  owner_user_id    UUID REFERENCES users(id) ON DELETE SET NULL,  -- tenant owner (customer)
  max_activations  INT NOT NULL DEFAULT 1,
  policy_version   INT NOT NULL DEFAULT 1,
  issued_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at       TIMESTAMPTZ,                     -- NULL = perpetual
  note             TEXT NOT NULL DEFAULT '',
  revoked_at       TIMESTAMPTZ,
  revoke_reason    TEXT NOT NULL DEFAULT '',
  created_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses(status);
CREATE INDEX IF NOT EXISTS idx_licenses_owner ON licenses(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_licenses_product ON licenses(product);

-- ---------- Device bindings / activations ----------
-- device_binding_id is an opaque identifier supplied by the client. The server
-- does NOT guess iOS identifiers; it stores whatever stable id the client sends.
CREATE TABLE IF NOT EXISTS license_activations (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id         UUID NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  device_binding_id  TEXT NOT NULL,
  device_name        TEXT NOT NULL DEFAULT '',
  client_version     TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'unbound'
  activation_count   INT NOT NULL DEFAULT 1,
  last_nonce         TEXT NOT NULL DEFAULT '',
  first_activated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_validated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  unbound_at         TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_activation_license_device
  ON license_activations(license_id, device_binding_id);
CREATE INDEX IF NOT EXISTS idx_activation_license ON license_activations(license_id);

-- ---------- Activation event log (history + failures) ----------
-- Complements audit_logs with activation-specific, queryable history per license.
CREATE TABLE IF NOT EXISTS activation_events (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id         UUID REFERENCES licenses(id) ON DELETE SET NULL,
  device_binding_id  TEXT NOT NULL DEFAULT '',
  event              TEXT NOT NULL,                  -- activate|validate|offline_issue|rebind|unbind
  result             TEXT NOT NULL,                  -- success|denied
  reason             TEXT NOT NULL DEFAULT '',       -- machine code, never a secret
  client_version     TEXT NOT NULL DEFAULT '',
  ip                 TEXT,
  request_id         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_actevents_license ON activation_events(license_id);
CREATE INDEX IF NOT EXISTS idx_actevents_created ON activation_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_actevents_result ON activation_events(result);
