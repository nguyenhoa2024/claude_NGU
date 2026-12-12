// Touch.m — Mốc 4: tiêm chạm/vuốt/phím qua IOKit HID (IOHIDEvent).
//
// Kỹ thuật chuẩn trên jailbreak: tạo IOHIDEvent "digitizer finger" (chạm/vuốt) và
// IOHIDEvent "keyboard" (phím cứng), rồi dispatch qua IOHIDEventSystemClient. Độ trễ
// ~ms (khác hẳn spawn 1 script Lua mỗi cú chạm như XXTouch).
//
// ⚠️ PRIVATE API + ENTITLEMENT. Các prototype dưới đây là loại cộng đồng dùng rộng
// rãi, NHƯNG chữ ký/giá trị field có thể đổi theo phiên bản iOS. Phải:
//   1) xác minh symbol/field bằng header-dump đúng iOS đích,
//   2) ký với entitlement cho phép dispatch HID (xem entitlements.plist),
//   3) điền ma trận năng lực trong README kèm bằng chứng trên máy thật.
// KHÔNG giả lập: nếu client HID không tạo được -> trả lỗi, không "coi như" thành công.

#import <CoreFoundation/CoreFoundation.h>
#include <mach/mach_time.h>
#include <unistd.h>
#include <string.h>
#include <strings.h>

typedef double IOHIDFloat;
typedef uint32_t IOOptionBits;
typedef struct __IOHIDEvent *IOHIDEventRef;
typedef struct __IOHIDEventSystemClient *IOHIDEventSystemClientRef;

// --- Private symbols (liên kết lúc build trên thiết bị qua framework) ---
extern IOHIDEventSystemClientRef IOHIDEventSystemClientCreate(CFAllocatorRef allocator);
extern void IOHIDEventSystemClientDispatchEvent(IOHIDEventSystemClientRef client, IOHIDEventRef event);
extern void IOHIDEventSetIntegerValue(IOHIDEventRef event, uint32_t field, int value);
extern void IOHIDEventSetSenderID(IOHIDEventRef event, uint64_t senderID);
extern IOHIDEventRef IOHIDEventCreateDigitizerFingerEvent(
    CFAllocatorRef allocator, uint64_t timeStamp,
    uint32_t index, uint32_t identity, uint32_t eventMask,
    IOHIDFloat x, IOHIDFloat y, IOHIDFloat z,
    IOHIDFloat tipPressure, IOHIDFloat twist,
    boolean_t range, boolean_t touch, IOOptionBits options);
extern IOHIDEventRef IOHIDEventCreateKeyboardEvent(
    CFAllocatorRef allocator, uint64_t timeStamp,
    uint32_t usagePage, uint32_t usage, boolean_t down, IOOptionBits options);

// Kích thước màn hình gốc (pixels) — export từ Screen.m để chuẩn hoá toạ độ.
void dc_screen_size(size_t *w, size_t *h);

// --- Hằng số HID (giá trị cộng đồng; XÁC MINH theo iOS đích) ---
#define kIOHIDDigitizerEventRange     (1u << 0)
#define kIOHIDDigitizerEventTouch     (1u << 1)
#define kIOHIDDigitizerEventPosition  (1u << 2)
// field = (eventType << 16) | offset. Digitizer = 11, IsDisplayIntegrated offset = 10.
#define kIOHIDEventFieldDigitizerIsDisplayIntegrated ((11u << 16) | 10u)
// SenderID hay dùng cho touch tổng hợp; đổi nếu máy đích không nhận.
#define DC_HID_SENDER_ID 0x8000000817319375ULL
// Usage page / usage cho phím cứng (HID Consumer page 0x0C).
#define kHIDPage_Consumer 0x0C
#define kHIDUsage_Csmr_Menu            0x40  // ~ Home
#define kHIDUsage_Csmr_Power           0x30  // ~ Lock/Power
#define kHIDUsage_Csmr_VolumeIncrement 0xE9
#define kHIDUsage_Csmr_VolumeDecrement 0xEA
#define kHIDUsage_Csmr_Mute            0xE2

static uint64_t dc_now_ns(void) {
    static mach_timebase_info_data_t tb;
    if (tb.denom == 0) mach_timebase_info(&tb);
    return mach_absolute_time() * tb.numer / tb.denom;
}

static IOHIDEventSystemClientRef dc_hid_client(void) {
    static IOHIDEventSystemClientRef client; // tạo 1 lần, tái dùng
    if (!client) client = IOHIDEventSystemClientCreate(kCFAllocatorDefault);
    return client;
}

// Chuẩn hoá toạ độ pixel -> [0,1] (digitizer dùng toạ độ tương đối màn hình).
static int dc_norm(double x, double y, IOHIDFloat *nx, IOHIDFloat *ny) {
    size_t w = 0, h = 0;
    dc_screen_size(&w, &h);
    if (w == 0 || h == 0) return -1;
    double fx = x / (double)w, fy = y / (double)h;
    if (fx < 0) fx = 0; if (fx > 1) fx = 1;
    if (fy < 0) fy = 0; if (fy > 1) fy = 1;
    *nx = fx; *ny = fy;
    return 0;
}

// Gửi 1 sự kiện ngón: touch=1 (chạm xuống/giữ), touch=0 (nhấc lên).
static int dc_finger(IOHIDEventSystemClientRef c, IOHIDFloat nx, IOHIDFloat ny, boolean_t touch) {
    uint32_t mask = kIOHIDDigitizerEventPosition | (touch ? kIOHIDDigitizerEventTouch : 0);
    IOHIDEventRef e = IOHIDEventCreateDigitizerFingerEvent(
        kCFAllocatorDefault, dc_now_ns(),
        1 /*index*/, 2 /*identity*/, mask,
        nx, ny, 0 /*z*/, 0 /*tipPressure*/, 0 /*twist*/,
        touch /*range*/, touch /*touch*/, 0 /*options*/);
    if (!e) return -1;
    IOHIDEventSetIntegerValue(e, kIOHIDEventFieldDigitizerIsDisplayIntegrated, 1);
    IOHIDEventSetSenderID(e, DC_HID_SENDER_ID);
    IOHIDEventSystemClientDispatchEvent(c, e);
    CFRelease(e);
    return 0;
}

// Chạm: xuống rồi nhấc.
int dc_touch_tap(double x, double y) {
    IOHIDEventSystemClientRef c = dc_hid_client();
    if (!c) return -1;
    IOHIDFloat nx, ny;
    if (dc_norm(x, y, &nx, &ny) != 0) return -1;
    if (dc_finger(c, nx, ny, 1) != 0) return -1;
    usleep(40 * 1000);
    return dc_finger(c, nx, ny, 0);
}

// Vuốt: xuống ở (x1,y1), nội suy tuyến tính tới (x2,y2) trong durationMs, rồi nhấc.
int dc_touch_swipe(double x1, double y1, double x2, double y2, int durationMs) {
    IOHIDEventSystemClientRef c = dc_hid_client();
    if (!c) return -1;
    if (durationMs < 60) durationMs = 60;
    if (durationMs > 4000) durationMs = 4000;
    const int steps = 16;
    IOHIDFloat nx, ny;
    if (dc_norm(x1, y1, &nx, &ny) != 0) return -1;
    if (dc_finger(c, nx, ny, 1) != 0) return -1;
    for (int i = 1; i <= steps; i++) {
        double t = (double)i / steps;
        double x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
        if (dc_norm(x, y, &nx, &ny) != 0) { dc_finger(c, nx, ny, 0); return -1; }
        if (dc_finger(c, nx, ny, 1) != 0) return -1;
        usleep((useconds_t)(durationMs * 1000 / steps));
    }
    return dc_finger(c, nx, ny, 0);
}

// --- Nhập chữ (HID keyboard, Mốc 4b) ---
// Bàn phím USB HID usage page 0x07. Map ASCII in được -> usage + cờ Shift.
#define kHIDPage_Keyboard  0x07
#define kHIDUsage_Kbd_LeftShift 0xE1

// Trả 0 nếu map được; -1 nếu ký tự không hỗ trợ (vd. non-ASCII/unicode).
static int ascii_to_hid(unsigned char c, uint32_t *usage, int *shift) {
    *shift = 0;
    if (c >= 'a' && c <= 'z') { *usage = 0x04 + (c - 'a'); return 0; }
    if (c >= 'A' && c <= 'Z') { *usage = 0x04 + (c - 'A'); *shift = 1; return 0; }
    if (c >= '1' && c <= '9') { *usage = 0x1E + (c - '1'); return 0; }
    if (c == '0') { *usage = 0x27; return 0; }
    switch (c) {
        case ' ':  *usage = 0x2C; return 0;
        case '\n': *usage = 0x28; return 0; // Return
        case '\t': *usage = 0x2B; return 0; // Tab
        case '-':  *usage = 0x2D; return 0;   case '_': *usage = 0x2D; *shift = 1; return 0;
        case '=':  *usage = 0x2E; return 0;   case '+': *usage = 0x2E; *shift = 1; return 0;
        case '[':  *usage = 0x2F; return 0;   case '{': *usage = 0x2F; *shift = 1; return 0;
        case ']':  *usage = 0x30; return 0;   case '}': *usage = 0x30; *shift = 1; return 0;
        case '\\': *usage = 0x31; return 0;   case '|': *usage = 0x31; *shift = 1; return 0;
        case ';':  *usage = 0x33; return 0;   case ':': *usage = 0x33; *shift = 1; return 0;
        case '\'': *usage = 0x34; return 0;   case '"': *usage = 0x34; *shift = 1; return 0;
        case '`':  *usage = 0x35; return 0;   case '~': *usage = 0x35; *shift = 1; return 0;
        case ',':  *usage = 0x36; return 0;   case '<': *usage = 0x36; *shift = 1; return 0;
        case '.':  *usage = 0x37; return 0;   case '>': *usage = 0x37; *shift = 1; return 0;
        case '/':  *usage = 0x38; return 0;   case '?': *usage = 0x38; *shift = 1; return 0;
        case '!': *usage = 0x1E; *shift = 1; return 0; // Shift+1
        case '@': *usage = 0x1F; *shift = 1; return 0;
        case '#': *usage = 0x20; *shift = 1; return 0;
        case '$': *usage = 0x21; *shift = 1; return 0;
        case '%': *usage = 0x22; *shift = 1; return 0;
        case '^': *usage = 0x23; *shift = 1; return 0;
        case '&': *usage = 0x24; *shift = 1; return 0;
        case '*': *usage = 0x25; *shift = 1; return 0;
        case '(': *usage = 0x26; *shift = 1; return 0;
        case ')': *usage = 0x27; *shift = 1; return 0;
    }
    return -1;
}

static void dc_kbd(IOHIDEventSystemClientRef c, uint32_t usage, boolean_t down) {
    IOHIDEventRef e = IOHIDEventCreateKeyboardEvent(kCFAllocatorDefault, dc_now_ns(),
                                                    kHIDPage_Keyboard, usage, down, 0);
    if (!e) return;
    IOHIDEventSetSenderID(e, DC_HID_SENDER_ID);
    IOHIDEventSystemClientDispatchEvent(c, e);
    CFRelease(e);
}

// Gõ chuỗi UTF-8 (chỉ ASCII in được). Trả 0 nếu gõ hết; -2 nếu gặp ký tự không hỗ trợ
// (vd. tiếng Việt có dấu) — KHÔNG giả lập; caller nên báo lỗi rõ.
int dc_type_text(const char *utf8) {
    if (!utf8) return -2;
    IOHIDEventSystemClientRef c = dc_hid_client();
    if (!c) return -1;
    for (const unsigned char *p = (const unsigned char *)utf8; *p; p++) {
        uint32_t usage = 0; int shift = 0;
        if (ascii_to_hid(*p, &usage, &shift) != 0) return -2;
        if (shift) dc_kbd(c, kHIDUsage_Kbd_LeftShift, 1);
        dc_kbd(c, usage, 1);
        usleep(8 * 1000);
        dc_kbd(c, usage, 0);
        if (shift) dc_kbd(c, kHIDUsage_Kbd_LeftShift, 0);
        usleep(8 * 1000);
    }
    return 0;
}

// Phím cứng: trả 0 nếu gửi được, -2 nếu phím không hỗ trợ (KHÔNG giả lập).
int dc_key(const char *name) {
    if (!name) return -2;
    uint32_t page = kHIDPage_Consumer, usage = 0;
    if (!strcasecmp(name, "HOMEBUTTON"))      usage = kHIDUsage_Csmr_Menu;
    else if (!strcasecmp(name, "LOCK") ||
             !strcasecmp(name, "POWER"))      usage = kHIDUsage_Csmr_Power;
    else if (!strcasecmp(name, "VOLUME_UP"))  usage = kHIDUsage_Csmr_VolumeIncrement;
    else if (!strcasecmp(name, "VOLUME_DOWN"))usage = kHIDUsage_Csmr_VolumeDecrement;
    else if (!strcasecmp(name, "MUTE"))       usage = kHIDUsage_Csmr_Mute;
    else return -2;

    IOHIDEventSystemClientRef c = dc_hid_client();
    if (!c) return -1;
    IOHIDEventRef down = IOHIDEventCreateKeyboardEvent(kCFAllocatorDefault, dc_now_ns(), page, usage, 1, 0);
    if (!down) return -1;
    IOHIDEventSetSenderID(down, DC_HID_SENDER_ID);
    IOHIDEventSystemClientDispatchEvent(c, down);
    CFRelease(down);
    usleep(60 * 1000);
    IOHIDEventRef up = IOHIDEventCreateKeyboardEvent(kCFAllocatorDefault, dc_now_ns(), page, usage, 0, 0);
    if (!up) return -1;
    IOHIDEventSetSenderID(up, DC_HID_SENDER_ID);
    IOHIDEventSystemClientDispatchEvent(c, up);
    CFRelease(up);
    return 0;
}
