// Screen.m — Mốc 2: chụp màn hình thiết bị thành JPEG.
//
// Kỹ thuật: render toàn bộ display vào một IOSurface bằng private API
// CARenderServerRenderDisplay (QuartzCore), rồi bọc pixel BGRA thành CGImage và
// encode JPEG qua ImageIO.
//
// ⚠️ PRIVATE API — phụ thuộc iOS/jailbreak. Chữ ký CARenderServerRenderDisplay là
// loại được cộng đồng dùng rộng rãi cho screen-recorder, NHƯNG phải xác minh trên
// đúng máy đích (điền ma trận năng lực trong README). Trên nội dung DRM/HDCP khung
// có thể ra đen — đó là giới hạn của nền tảng, không phải lỗi.

#import <CoreFoundation/CoreFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#import <IOSurface/IOSurfaceRef.h>  // C API (umbrella IOSurface.h không có trong SDK Theos)
#import <UIKit/UIKit.h>
#include <stdlib.h>
#include <string.h>

extern CGError CARenderServerRenderDisplay(uint32_t client, CFStringRef display,
                                           IOSurfaceRef surface, int x, int y);

// Kích thước pixel gốc của màn hình. Nếu UIScreen trả 0 trong môi trường daemon,
// ĐẶT lại theo máy của bạn (ví dụ iPhone 6s = 750x1334).
static void dc_native_size(size_t *w, size_t *h) {
    CGRect b = [UIScreen mainScreen].nativeBounds; // pixels, hướng dọc
    *w = (size_t)b.size.width;
    *h = (size_t)b.size.height;
    if (*w == 0 || *h == 0) { *w = 750; *h = 1334; } // fallback — chỉnh theo máy đích
}

// Export cho Touch.m (Mốc 4) để chuẩn hoá toạ độ chạm về [0,1].
void dc_screen_size(size_t *w, size_t *h) { dc_native_size(w, h); }

// Trả 0 nếu thành công; *out = buffer JPEG (malloc, caller tự free), *outlen = độ dài.
// maxWidth > 0: hạ chiều rộng xuống maxWidth (giữ tỉ lệ) — dùng cho stream mượt ở Mốc 3.
int dc_capture_jpeg(unsigned char **out, size_t *outlen, int maxWidth) {
    @autoreleasepool {
        if (!out || !outlen) return -1;
        *out = NULL; *outlen = 0;

        size_t w = 0, h = 0;
        dc_native_size(&w, &h);
        if (maxWidth > 0 && (size_t)maxWidth < w) {
            double s = (double)maxWidth / (double)w;
            w = (size_t)maxWidth;
            h = (size_t)((double)h * s);
        }
        if (w == 0 || h == 0) return -1;

        NSDictionary *props = @{
            (id)kIOSurfaceWidth: @(w),
            (id)kIOSurfaceHeight: @(h),
            (id)kIOSurfaceBytesPerElement: @4,
            (id)kIOSurfacePixelFormat: @((uint32_t)'BGRA'),
        };
        IOSurfaceRef surf = IOSurfaceCreate((__bridge CFDictionaryRef)props);
        if (!surf) return -1;

        CGError e = CARenderServerRenderDisplay(0, CFSTR("LCD"), surf, 0, 0);
        if (e != kCGErrorSuccess) { CFRelease(surf); return -1; }

        IOSurfaceLock(surf, kIOSurfaceLockReadOnly, NULL);
        void *base = IOSurfaceGetBaseAddress(surf);
        size_t bpr = IOSurfaceGetBytesPerRow(surf);
        CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
        // BGRA little-endian = kCGBitmapByteOrder32Little | premultiplied-first.
        CGContextRef ctx = CGBitmapContextCreate(base, w, h, 8, bpr, cs,
            kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little);
        CGImageRef img = ctx ? CGBitmapContextCreateImage(ctx) : NULL;

        int rc = -1;
        if (img) {
            CFMutableDataRef data = CFDataCreateMutable(NULL, 0);
            CGImageDestinationRef dest =
                CGImageDestinationCreateWithData(data, CFSTR("public.jpeg"), 1, NULL);
            if (dest) {
                NSDictionary *opts = @{ (id)kCGImageDestinationLossyCompressionQuality: @(0.6) };
                CGImageDestinationAddImage(dest, img, (__bridge CFDictionaryRef)opts);
                if (CGImageDestinationFinalize(dest)) {
                    size_t len = (size_t)CFDataGetLength(data);
                    unsigned char *buf = (unsigned char *)malloc(len);
                    if (buf) {
                        memcpy(buf, CFDataGetBytePtr(data), len);
                        *out = buf; *outlen = len; rc = 0;
                    }
                }
                CFRelease(dest);
            }
            CFRelease(data);
            CGImageRelease(img);
        }
        if (ctx) CGContextRelease(ctx);
        CGColorSpaceRelease(cs);
        IOSurfaceUnlock(surf, kIOSurfaceLockReadOnly, NULL);
        CFRelease(surf);
        return rc;
    }
}
