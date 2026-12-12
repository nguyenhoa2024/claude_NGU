TARGET := iphone:clang:latest:14.0
ARCHS := arm64 arm64e
PACKAGE_FORMAT := ipa
APPLICATION_NAME := XTouchVibe
XTouchVibe_FILES := Sources/main.m Sources/AppDelegate.m
XTouchVibe_FRAMEWORKS := UIKit Foundation
XTouchVibe_CFLAGS := -fobjc-arc
XTouchVibe_RESOURCE_DIRS := Resources
XTouchVibe_INFOPLIST := Resources/Info.plist
include $(THEOS)/makefiles/common.mk
include $(THEOS_MAKE_PATH)/application.mk
