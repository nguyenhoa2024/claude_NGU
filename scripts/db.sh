#!/usr/bin/env bash
# Manage the project's dedicated PostgreSQL 14 cluster (isolated, LAN/localhost only).
set -euo pipefail
PGBIN="${PGBIN:-$HOME/.local/pg14/usr/lib/postgresql/14/bin}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGDATA="$ROOT/.pgdata"

case "${1:-status}" in
  start)
    if "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
      echo "postgres already running"
    else
      "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/server.log" -w start
    fi
    ;;
  stop)
    "$PGBIN/pg_ctl" -D "$PGDATA" -m fast stop ;;
  status)
    "$PGBIN/pg_ctl" -D "$PGDATA" status || true ;;
  *)
    echo "usage: db.sh {start|stop|status}"; exit 1 ;;
esac
