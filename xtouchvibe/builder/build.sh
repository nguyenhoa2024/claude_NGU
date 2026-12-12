#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
"$ROOT/builder/check-toolchain.sh"
VERSION="$(python3 -c 'import plistlib; print(plistlib.load(open("Resources/Info.plist","rb"))["CFBundleShortVersionString"])' 2>/dev/null || true)"
VERSION="${VERSION:-0.1.0}"
cd "$ROOT/ios"
THEOS="${THEOS:-$HOME/theos}" make clean package PACKAGE_FORMAT=ipa FINALPACKAGE=1
mkdir -p "$ROOT/builder/output"
IPA="$(find packages -maxdepth 1 -type f -name '*.ipa' -printf '%T@ %p\n' | sort -nr | head -n1 | cut -d' ' -f2-)"
[[ -n "$IPA" && -f "$IPA" ]] || { echo "Theos did not produce an IPA"; exit 1; }
"$ROOT/builder/package-tipa.sh" "$IPA" "$ROOT/builder/output/XTouchVibe-$VERSION.tipa"
