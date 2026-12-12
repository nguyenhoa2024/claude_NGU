#!/usr/bin/env bash
set -euo pipefail
INPUT="${1:?Usage: package-tipa.sh input.ipa output.tipa}"
OUTPUT="${2:?Usage: package-tipa.sh input.ipa output.tipa}"
command -v unzip >/dev/null
command -v zip >/dev/null
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q "$INPUT" -d "$TMP"
APP="$(find "$TMP/Payload" -maxdepth 1 -type d -name '*.app' -print -quit 2>/dev/null || true)"
[[ -n "$APP" && -f "$APP/Info.plist" ]] || { echo "Invalid IPA: Payload/*.app/Info.plist not found"; exit 1; }
mkdir -p "$(dirname "$OUTPUT")"
(cd "$TMP" && zip -qr "$OUTPUT" Payload)
unzip -tq "$OUTPUT" >/dev/null
sha256sum "$OUTPUT"
echo "TIPA created: $OUTPUT"
