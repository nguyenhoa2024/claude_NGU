-- Patch: Account Manager nine-field model.
-- Additive & backward-compatible: existing rows keep working (new cols nullable / defaulted).
-- MAIL and GEO are non-secret (copyable, stored in clear). PASSMAIL is sensitive -> encrypted at rest.

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS mail         TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS passmail_enc TEXT;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS geo          TEXT NOT NULL DEFAULT '';

-- Rollback (manual, if ever needed):
--   ALTER TABLE accounts DROP COLUMN IF EXISTS mail;
--   ALTER TABLE accounts DROP COLUMN IF EXISTS passmail_enc;
--   ALTER TABLE accounts DROP COLUMN IF EXISTS geo;
