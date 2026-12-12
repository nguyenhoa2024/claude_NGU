# device-daemon — Mốc 1 "hello daemon"
# Build:  make package     (cần Theos: export THEOS=~/theos)
# Output: ./packages/*.deb
#
# Rootless (palera1n/Dopamine, iOS 15–16): giữ dòng THEOS_PACKAGE_SCHEME dưới đây.
# Rootful (checkra1n/unc0ver cũ): XÓA dòng đó và đổi control: Architecture = iphoneos-arm.

export ARCHS = arm64 arm64e
export TARGET = iphone:clang:latest:14.0
THEOS_PACKAGE_SCHEME = rootless

include $(THEOS)/makefiles/common.mk

TOOL_NAME = devicecontrold
devicecontrold_FILES = main.m Screen.m Touch.m Activator.m
devicecontrold_CFLAGS = -fobjc-arc
devicecontrold_CODESIGN_FLAGS = -Sentitlements.plist
devicecontrold_INSTALL_PATH = /usr/libexec
# CARenderServerRenderDisplay sống trong QuartzCore (private). ImageIO để encode JPEG.
# IOKit chứa IOHIDEvent* (tiêm chạm/phím — Mốc 4).
# Foundation (NSURLSession) + Security (SecKeyVerifySignature PS256) cho Activator — Mốc 5.
devicecontrold_FRAMEWORKS = Foundation CoreGraphics ImageIO UIKit QuartzCore Security
devicecontrold_PRIVATE_FRAMEWORKS = IOSurface IOKit

include $(THEOS)/makefiles/tool.mk
include $(THEOS)/makefiles/aggregate.mk

# Sau khi cài: nạp lại LaunchDaemon (rootless path; rootful bỏ /var/jb).
after-install::
	install.exec "launchctl bootstrap system /var/jb/Library/LaunchDaemons/com.lan.devicecontrold.plist 2>/dev/null || launchctl load /var/jb/Library/LaunchDaemons/com.lan.devicecontrold.plist 2>/dev/null || true"
