-- TIPA Package Library (Admin-only module).
-- Stores only REAL, extracted metadata for uploaded .tipa packages. The binary
-- file itself lives on disk (content-addressed by sha256); DB keeps the facts.
-- NOTE: device installation is intentionally NOT modeled here — no verified
-- installer path exists on the available devices (see docs/PHASE-REPORT.md).

CREATE TABLE IF NOT EXISTS packages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,            -- CFBundleName / display name (real)
  bundle_id         TEXT NOT NULL,            -- CFBundleIdentifier (real)
  version           TEXT NOT NULL DEFAULT '', -- CFBundleShortVersionString
  build             TEXT NOT NULL DEFAULT '', -- CFBundleVersion
  min_os            TEXT NOT NULL DEFAULT '', -- MinimumOSVersion
  platforms         TEXT NOT NULL DEFAULT '', -- CSV of CFBundleSupportedPlatforms
  size_bytes        BIGINT NOT NULL,
  sha256            TEXT NOT NULL,            -- real checksum of the stored file
  original_filename TEXT NOT NULL DEFAULT '',
  storage_path      TEXT NOT NULL,           -- path on disk (server-only, never exposed raw)
  metadata          JSONB NOT NULL DEFAULT '{}'::jsonb, -- extra verified Info.plist facts
  uploaded_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  archived          BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_packages_bundle ON packages(bundle_id);
CREATE INDEX IF NOT EXISTS idx_packages_archived ON packages(archived);
-- Same bundle id + version + checksum is the same artifact: keep it unique.
CREATE UNIQUE INDEX IF NOT EXISTS uq_packages_sha ON packages(sha256);

-- Rollback: DROP TABLE IF EXISTS packages;
