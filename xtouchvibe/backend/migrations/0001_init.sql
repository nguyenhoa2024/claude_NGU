CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS xtv_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash CHAR(64) NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'standard',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  max_activations INTEGER NOT NULL DEFAULT 1 CHECK (max_activations BETWEEN 1 AND 1000),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS xtv_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  binding_id TEXT NOT NULL UNIQUE,
  device_name TEXT NOT NULL DEFAULT '',
  client_version TEXT NOT NULL DEFAULT '',
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS xtv_activations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id UUID NOT NULL REFERENCES xtv_licenses(id) ON DELETE CASCADE,
  device_id UUID NOT NULL REFERENCES xtv_devices(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','unbound')),
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_validated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unbound_at TIMESTAMPTZ,
  UNIQUE (license_id, device_id)
);
CREATE INDEX IF NOT EXISTS xtv_activations_license_status ON xtv_activations(license_id, status);

CREATE TABLE IF NOT EXISTS xtv_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL,
  build_number INTEGER NOT NULL CHECK (build_number >= 1),
  channel TEXT NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','beta')),
  download_url TEXT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  minimum_ios TEXT NOT NULL DEFAULT '14.0',
  notes TEXT NOT NULL DEFAULT '',
  published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(channel, version, build_number)
);

CREATE TABLE IF NOT EXISTS xtv_audit_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  license_id UUID REFERENCES xtv_licenses(id) ON DELETE SET NULL,
  device_binding_id TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL,
  detail_code TEXT NOT NULL DEFAULT '',
  request_ip INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS xtv_audit_created_at ON xtv_audit_events(created_at DESC);
