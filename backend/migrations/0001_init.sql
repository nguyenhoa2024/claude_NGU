-- iPhone Manager — initial schema
-- All timestamps are timestamptz (UTC). Secrets are stored encrypted (AES-256-GCM) only.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Users & roles ----------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('super_admin', 'admin', 'customer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_status AS ENUM ('active', 'locked', 'disabled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username        TEXT NOT NULL UNIQUE,
  display_name    TEXT NOT NULL DEFAULT '',
  email           TEXT,
  password_hash   TEXT NOT NULL,
  role            user_role NOT NULL DEFAULT 'customer',
  status          user_status NOT NULL DEFAULT 'active',
  failed_logins   INT NOT NULL DEFAULT 0,
  locked_until    TIMESTAMPTZ,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- ---------- Sessions ----------
CREATE TABLE IF NOT EXISTS user_sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  ip           TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions(expires_at);

-- ---------- Accounts (the managed data) ----------
DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active', 'inactive', 'error');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS accounts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uid             TEXT NOT NULL,
  password_enc    TEXT,
  cookie_enc      TEXT,
  token_enc       TEXT,
  note            TEXT NOT NULL DEFAULT '',
  status          account_status NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  deleted_by      UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_accounts_owner ON accounts(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_accounts_uid ON accounts(uid);
CREATE INDEX IF NOT EXISTS idx_accounts_deleted ON accounts(deleted_at);
-- Unique UID per owner among non-deleted rows
CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_owner_uid_live
  ON accounts(owner_user_id, uid) WHERE deleted_at IS NULL;

-- ---------- Device groups & devices ----------
CREATE TABLE IF NOT EXISTS device_groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$ BEGIN
  CREATE TYPE device_status AS ENUM ('online','offline','connecting','busy','error','unauthorized','unknown');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS devices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_uid      TEXT NOT NULL UNIQUE,            -- stable id, not tied to IP
  name            TEXT NOT NULL DEFAULT '',
  model           TEXT,
  ios_version     TEXT,
  ip_lan          TEXT,
  status          device_status NOT NULL DEFAULT 'unknown',
  group_id        UUID REFERENCES device_groups(id) ON DELETE SET NULL,
  last_seen_at    TIMESTAMPTZ,
  note            TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
CREATE INDEX IF NOT EXISTS idx_devices_group ON devices(group_id);

CREATE TABLE IF NOT EXISTS device_assignments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id    UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (device_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_assign_user ON device_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_assign_device ON device_assignments(device_id);

-- Exclusive control lease for Live Screen
CREATE TABLE IF NOT EXISTS device_leases (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id     UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  holder_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acquired_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  released_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_device_lease_active
  ON device_leases(device_id) WHERE released_at IS NULL;

-- ---------- Audit / activity logs ----------
CREATE TABLE IF NOT EXISTS audit_logs (
  id             BIGSERIAL PRIMARY KEY,
  category       TEXT NOT NULL DEFAULT 'activity', -- activity | audit | security
  actor_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_username TEXT,
  action         TEXT NOT NULL,
  resource_type  TEXT,
  resource_id    TEXT,
  result         TEXT NOT NULL DEFAULT 'success',  -- success | denied | error
  request_id     TEXT,
  ip             TEXT,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_category ON audit_logs(category);

-- ---------- App settings ----------
CREATE TABLE IF NOT EXISTS app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  UUID REFERENCES users(id) ON DELETE SET NULL
);
