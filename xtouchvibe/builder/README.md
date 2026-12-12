# XTouchVibe iOS Builder (Ubuntu)

The builder uses Theos on Linux and requests the IPA package format. Theos officially documents Linux as a supported host and `ipa` as a supported package format. See https://theos.dev/docs/installation-linux, https://theos.dev/docs/packaging and https://theos.dev/docs/variables.

## Install prerequisites

Install Theos as a normal user, not root, following the official Linux guide. Ensure a compatible iOS SDK is present under `$THEOS/sdks`. The exact SDK/toolchain combination must be tested on this Ubuntu host.

## Build

```bash
export THEOS="$HOME/theos"
./builder/check-toolchain.sh
./builder/build.sh
```

The output is placed in `builder/output/XTouchVibe-<version>.tipa`.

## Important compatibility notes

- The project is an original Objective-C/UIKit application scaffold.
- Theos on Linux can produce IPA packages, but this does not guarantee every iOS SDK or private framework combination works.
- Do not rename an arbitrary archive to `.tipa`; the packaging script verifies that the IPA contains `Payload/*.app/Info.plist`.
- TrollStore compatibility is determined by the target device's TrollStore support and app requirements, not by the file extension.
- The initial deployment target is iOS 14.0. "Mixed iOS" support must be validated against the actual TrollStore-compatible device matrix.
- This scaffold does not include third-party app binaries, private signing keys, or vendor license bypass code.
