#!/usr/bin/env bash
# Generate a self-signed TLS certificate for LAN HTTPS.
# Usage: scripts/gen-cert.sh [LAN_IP]   (defaults to the first private IPv4)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/certs"; mkdir -p "$OUT"; chmod 700 "$OUT"
IP="${1:-$(hostname -I | tr ' ' '\n' | grep -E '^(10\.|192\.168\.|172\.)' | head -1)}"
IP="${IP:-127.0.0.1}"
echo "Generating self-signed cert for IP $IP"
openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
  -keyout "$OUT/server.key" -out "$OUT/server.crt" \
  -subj "/CN=$IP" \
  -addext "subjectAltName=IP:$IP,IP:127.0.0.1,DNS:localhost"
chmod 600 "$OUT/server.key" "$OUT/server.crt"
echo "Wrote $OUT/server.crt and server.key"
echo "Add to .env:"
echo "  TLS_CERT_FILE=$OUT/server.crt"
echo "  TLS_KEY_FILE=$OUT/server.key"
echo "Then restart. Browsers will warn once for the self-signed cert on a LAN IP."
