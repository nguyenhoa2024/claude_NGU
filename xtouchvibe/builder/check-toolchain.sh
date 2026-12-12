#!/usr/bin/env bash
set -euo pipefail
THEOS="${THEOS:-$HOME/theos}"
command -v make >/dev/null || { echo "Missing make"; exit 1; }
command -v clang >/dev/null || { echo "Missing clang"; exit 1; }
command -v find >/dev/null || { echo "Missing find"; exit 1; }
[[ -d "$THEOS/makefiles" ]] || { echo "Theos not found at $THEOS"; exit 1; }
[[ -d "$THEOS/sdks" ]] || { echo "No iOS SDK directory found at $THEOS/sdks"; exit 1; }
sdk_count=$(find "$THEOS/sdks" -maxdepth 1 -type d -name 'iPhoneOS*.sdk' | wc -l)
(( sdk_count > 0 )) || { echo "No iPhoneOS*.sdk found; install a compatible SDK"; exit 1; }
echo "Theos: $THEOS"
find "$THEOS/sdks" -maxdepth 1 -type d -name 'iPhoneOS*.sdk' -printf '%f\n'
