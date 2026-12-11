#!/usr/bin/env bash
# Restore a dump into a TARGET database. Refuses to touch the live DB unless
# RESTORE_CONFIRM=yes is set, to avoid accidental overwrite.
#   scripts/restore.sh <file.sql.gz|.enc> [target_db]
set -euo pipefail
PGBIN="${PGBIN:-$HOME/.local/pg14/usr/lib/postgresql/14/bin}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
set -a; . "$ROOT/.env"; set +a

FILE="${1:?usage: restore.sh <file> [target_db]}"
TARGET="${2:-iphone_manager_restore_test}"

if [ "$TARGET" = "$PGDATABASE" ] && [ "${RESTORE_CONFIRM:-}" != "yes" ]; then
  echo "Refusing to restore over live DB '$PGDATABASE'. Re-run with RESTORE_CONFIRM=yes to override." >&2
  exit 1
fi

PSQL=("$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER")
echo "recreating target db: $TARGET"
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $TARGET;" -c "CREATE DATABASE $TARGET;"

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
case "$FILE" in
  *.enc) openssl enc -d -aes-256-cbc -pbkdf2 -in "$FILE" -pass env:BACKUP_PASSPHRASE | gunzip > "$TMP" ;;
  *.gz)  gunzip -c "$FILE" > "$TMP" ;;
  *)     cp "$FILE" "$TMP" ;;
esac

"${PSQL[@]}" -d "$TARGET" -v ON_ERROR_STOP=1 -f "$TMP"
echo "restore complete -> $TARGET"
"${PSQL[@]}" -d "$TARGET" -tAc "SELECT 'users='||count(*) FROM users;"
