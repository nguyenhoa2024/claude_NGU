#!/usr/bin/env bash
# Backup the iPhone Manager database.
# NOTE: account secrets are stored ENCRYPTED (AES-256-GCM); the dump contains
# ciphertext only. The ENCRYPTION_KEY lives in .env and is NEVER in the dump.
# Set BACKUP_PASSPHRASE to additionally encrypt the dump file with openssl.
set -euo pipefail
PGBIN="${PGBIN:-$HOME/.local/pg14/usr/lib/postgresql/14/bin}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
set -a; . "$ROOT/.env"; set +a
OUT_DIR="${1:-$ROOT/backups}"
mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
TS="$(date +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/iphone_manager-$TS.sql.gz"

"$PGBIN/pg_dump" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" --no-owner \
  | gzip -9 > "$FILE"
chmod 600 "$FILE"

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$FILE" -out "$FILE.enc" -pass env:BACKUP_PASSPHRASE
  rm -f "$FILE"
  chmod 600 "$FILE.enc"
  echo "encrypted backup: $FILE.enc"
else
  echo "backup: $FILE"
  echo "WARNING: dump not file-encrypted (secrets inside are still AES-encrypted). Set BACKUP_PASSPHRASE to encrypt the file."
fi

# Retention: keep the most recent 30 files.
ls -1t "$OUT_DIR"/iphone_manager-*.sql.gz* 2>/dev/null | tail -n +31 | xargs -r rm -f
