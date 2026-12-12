# Hướng dẫn build hệ "điều khiển thiết bị qua web" của riêng mình

> **Viết cho:** chủ dự án (bạn) — để **học logic build** và tự xây một hệ **gốc** gồm
> daemon trên thiết bị + stream/điều khiển mượt + cấp phép bằng Activator của mình.
>
> **Ranh giới (đọc trước):** tài liệu này dạy **kiến trúc & nguyên lý** từ kiến thức công
> khai và first-principles, để bạn viết **code của riêng mình**. Nó **không** sao chép mã
> nguồn / giao thức riêng / tài nguyên của XXTouch, và **không** hướng dẫn bỏ qua
> license/ký số/bảo vệ của bất kỳ sản phẩm bên thứ ba nào. Mọi thứ ở đây áp dụng cho
> **thiết bị bạn sở hữu và đã được ủy quyền**.
>
> **Lưu ý trung thực về môi trường:** máy chủ dự án không có toolchain iOS và không có
> thiết bị jailbreak đã xác minh, nên **mình không build/chạy/kiểm thử được code thiết bị ở
> đây**. Đây là tài liệu thiết kế + code mẫu để **bạn build và xác minh trên đúng thiết bị
> đích**. Nhiều API ở Phần B là **private API của iOS, phụ thuộc phiên bản iOS và loại
> jailbreak** — phải xác minh trên máy thật (xem "Ma trận năng lực").

---

## 0. Tổng quan kiến trúc

```
┌─────────────┐    WebSocket/HTTPS     ┌──────────────────┐   WS/HTTP (LAN)   ┌────────────────────┐
│  Dashboard  │ ◄────────────────────► │  Backend (đã có)  │ ◄───────────────► │  Daemon trên iPhone │
│   (web)     │   khung hình + lệnh    │ Express + RBAC +  │  khung hình thô   │  (gói .deb của mình)│
└─────────────┘                        │ Activator/License │  + lệnh chạm      │  HID inject + capture│
                                       └──────────────────┘                   └────────────────────┘
       Phần C: nối dây                 đã xây xong ở các phase trước            Phần A (đóng gói) + B (năng lực)
```

Bốn lớp:
1. **Gói `.deb`** — cách đóng gói để cài daemon lên iPhone jailbreak (Phần A).
2. **Daemon thiết bị** — tiến trình nền chạy quyền root, chụp màn hình + tiêm chạm, mở
   server LAN. Đây là lớp quyết định **độ mượt** (Phần B).
3. **Giao thức client/server của mình** — versioned, có TLS, xác thực bằng entitlement token
   từ Activator (Phần C).
4. **Dashboard** — đổi từ "poll ảnh PNG" sang **stream + điều khiển realtime** (Phần C).

**Vì sao XXTouch mượt mà bản polling hiện tại giật** (bài toán cốt lõi cần giải):

| | Cách mượt (đích) | Bản hiện tại |
|---|---|---|
| Hình ảnh | 1 kết nối **giữ mở**, đẩy khung **độ phân giải thấp, nén JPEG/H.264 liên tục** | tải nguyên 1 PNG ~1 MB mỗi ~0.9 s |
| Điều khiển | tiêm **HID trực tiếp** qua kết nối sẵn (trễ ~ms) | spawn **1 script Lua mỗi cú chạm** (trễ cao) |

---

## Phần A — Đóng gói `.deb` bằng Theos

`.deb` (Debian package) là định dạng cài phần mềm cho iOS jailbreak (Cydia/Sileo/Zebra).
Về bản chất nó là một `ar` archive chứa:
- `control.tar.*` — metadata gói (tên, version, dependencies, script cài/gỡ).
- `data.tar.*` — cây file sẽ được giải vào thiết bị.

### A.1 Toolchain

```bash
# Trên máy Linux/macOS build. Cần clang/llvm, ldid, dpkg-deb, fakeroot.
bash -c "$(curl -fsSL https://raw.githubusercontent.com/theos/theos/master/bin/install-theos)"
export THEOS=~/theos
```

Theos lo phần cross-compile sang arm64 và tạo `.deb` giúp bạn.

### A.2 Rootless vs rootful (phải chọn đúng theo jailbreak đích)

| Jailbreak | Kiểu | Tiền tố cài | `Architecture` |
|---|---|---|---|
| palera1n / Dopamine (iOS 15–16) | **rootless** | `/var/jb/...` | `iphoneos-arm64` |
| checkra1n / unc0ver (cũ) | **rootful** | `/...` | `iphoneos-arm` |

Chọn sai tiền tố → daemon cài vào sai chỗ, không chạy. Đặt trong Makefile:
```make
THEOS_PACKAGE_SCHEME = rootless   # bỏ dòng này nếu build rootful
```

### A.3 Cấu trúc dự án

```
mycontrold/
├── Makefile
├── control                         # metadata gói
├── entitlements.plist              # quyền ký cho daemon
├── layout/
│   └── Library/LaunchDaemons/
│       └── com.you.mycontrold.plist   # chạy daemon khi boot
├── main.mm                         # điểm vào + HTTP/WS server
├── Screen.mm                       # chụp màn hình
└── Touch.mm                        # tiêm chạm/phím
```

> Với rootless, Theos tự dời `layout/` sang `/var/jb` khi đóng gói.

### A.4 `control`

```
Package: com.you.mycontrold
Name: My Control Daemon
Version: 0.1.0
Architecture: iphoneos-arm64
Description: Original device-control daemon (own protocol, own activator)
Maintainer: you
Author: you
Section: System
Depends: firmware (>= 14.0)
```

### A.5 `Makefile` (template `tool` = tạo một Mach-O executable)

```make
export ARCHS = arm64 arm64e
export TARGET = iphone:clang:latest:14.0
THEOS_PACKAGE_SCHEME = rootless

include $(THEOS)/makefiles/common.mk

TOOL_NAME = mycontrold
mycontrold_FILES = main.mm Screen.mm Touch.mm
mycontrold_CFLAGS = -fobjc-arc
mycontrold_FRAMEWORKS = UIKit CoreGraphics QuartzCore ImageIO
mycontrold_PRIVATE_FRAMEWORKS = IOKit IOSurface
mycontrold_CODESIGN_FLAGS = -Sentitlements.plist
mycontrold_INSTALL_PATH = /usr/libexec

include $(THEOS)/makefiles/tool.mk
include $(THEOS)/makefiles/aggregate.mk

after-install::
	install.exec "launchctl load /var/jb/Library/LaunchDaemons/com.you.mycontrold.plist || true"
```

### A.6 LaunchDaemon plist — chạy nền tự động

`layout/Library/LaunchDaemons/com.you.mycontrold.plist`:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>            <string>com.you.mycontrold</string>
  <key>ProgramArguments</key> <array><string>/var/jb/usr/libexec/mycontrold</string></array>
  <key>RunAtLoad</key>        <true/>
  <key>KeepAlive</key>        <true/>
  <key>UserName</key>         <string>root</string>
  <key>StandardErrorPath</key><string>/var/mobile/mycontrold.log</string>
</dict></plist>
```
(Rootful: bỏ tiền tố `/var/jb`.)

### A.7 Entitlements + ký

Daemon cần quyền hệ thống để chụp màn hình và tiêm HID. `entitlements.plist` **mẫu** —
**phải xác minh đúng cho iOS/jailbreak đích**, vì tên entitlement thay đổi theo phiên bản:
```xml
<dict>
  <key>platform-application</key><true/>
  <key>com.apple.private.security.no-container</key><true/>
  <!-- Tiêm HID (xác minh trên máy đích) -->
  <key>com.apple.private.hid.client.event-dispatch</key><true/>
  <key>com.apple.hid.manager.user-access-device</key><true/>
</dict>
```
Theos ký bằng `ldid -S entitlements.plist` tự động qua `CODESIGN_FLAGS`.

### A.8 Build & cài

```bash
make package                      # ra .deb trong packages/
# copy sang máy đã jailbreak rồi:
dpkg -i com.you.mycontrold_0.1.0_iphoneos-arm64.deb
launchctl load /var/jb/Library/LaunchDaemons/com.you.mycontrold.plist
```

---

## Phần B — Daemon thiết bị: stream + điều khiển (lớp làm nên độ mượt)

Daemon là một tiến trình C/Objective-C chạy root, làm 3 việc: **(1) server LAN**,
**(2) chụp màn hình liên tục**, **(3) tiêm chạm/phím**.

> ⚠️ Toàn bộ phần này dùng **private API của iOS**. Chúng khác nhau giữa các phiên bản iOS và
> jailbreak. Mục tiêu ở đây là cho bạn **hiểu kiến trúc + điểm vào đúng** để tự dựng và
> **xác minh trên máy thật**, không phải copy–paste chạy ngay.

### B.1 Server trong daemon

Dùng thư viện **mã nguồn mở, giấy phép cho phép** — không cần đụng tới code bên thứ ba:
- **HTTP**: [GCDWebServer](https://github.com/swisspol/GCDWebServer) (MIT) — phục vụ ảnh, REST điều khiển.
- **WebSocket** (để stream mượt + lệnh realtime): [PSWebSocket](https://github.com/zwopple/PSWebSocket) hoặc
  dùng thẳng **Network.framework** (`nw_listener_t`) để tự làm giao thức nhị phân của mình.

Nguyên tắc mượt: **một kết nối WS giữ mở**; server đẩy khung hình liên tục, client gửi lệnh
chạm trên cùng kết nối. Tránh mô hình "1 request / 1 ảnh".

### B.2 Chụp màn hình

Kỹ thuật kinh điển của screen-recorder trên jailbreak: render toàn màn hình vào một
**IOSurface** rồi đọc pixel.

```objc
// Screen.mm — ý tưởng, cần header private (CARenderServer) & xác minh trên máy đích.
extern "C" CGError CARenderServerRenderDisplay(uint32_t, CFStringRef, IOSurfaceRef, int, int);

IOSurfaceRef CreateScreenSurface(size_t w, size_t h) {
  NSDictionary *props = @{
    (id)kIOSurfaceWidth: @(w), (id)kIOSurfaceHeight: @(h),
    (id)kIOSurfaceBytesPerElement: @4,
    (id)kIOSurfacePixelFormat: @((uint32_t)'BGRA'),
  };
  return IOSurfaceCreate((__bridge CFDictionaryRef)props);
}

// Mỗi khung:
CARenderServerRenderDisplay(0, CFSTR("LCD"), surface, 0, 0);   // vẽ màn hình vào surface
IOSurfaceLock(surface, kIOSurfaceLockReadOnly, NULL);
void *base = IOSurfaceGetBaseAddress(surface);                 // -> pixel BGRA
// ... encode (xem B.3) ...
IOSurfaceUnlock(surface, kIOSurfaceLockReadOnly, NULL);
```

### B.3 Encode để mượt (điểm mấu chốt)

Đừng gửi PNG full-res. Hai lựa chọn theo thứ tự ưu tiên:

1. **H.264 qua VideoToolbox** (`VTCompressionSession`) — mượt nhất, băng thông thấp nhất.
   Tạo session BGRA→H.264, nạp từng `CVPixelBuffer` (bọc từ IOSurface), nhận NAL unit, đẩy
   qua WS; dashboard giải mã bằng WebCodecs/MSE.
2. **MJPEG** — đơn giản hơn, "đủ mượt": encode mỗi khung bằng ImageIO
   (`CGImageDestinationCreateWithData`, type `kUTTypeJPEG`, quality ~0.5), **giảm độ phân giải**
   (ví dụ chiều rộng 375–480 px) và **giới hạn ~15–20 fps**. Dashboard chỉ cần `<img>`/`<canvas>`.

Mẹo giảm trễ & tải:
- Hạ độ phân giải phía thiết bị trước khi encode (scale IOSurface/CGContext).
- Khung chênh lệch nhỏ → bỏ (so sánh hash nhanh) để không gửi khung trùng.
- Adaptive: client báo nó render kịp bao nhiêu fps, server điều tiết.

### B.4 Tiêm chạm/phím (HID)

Cách chuẩn trên jailbreak: tạo sự kiện **digitizer** của IOKit HID và dispatch.

```objc
// Touch.mm — ý tưởng; cần header IOKit HID private + entitlement event-dispatch.
extern "C" {
  IOHIDEventSystemClientRef IOHIDEventSystemClientCreate(CFAllocatorRef);
  void IOHIDEventSystemClientDispatchEvent(IOHIDEventSystemClientRef, IOHIDEventRef);
  IOHIDEventRef IOHIDEventCreateDigitizerFingerEvent(CFAllocatorRef, uint64_t timestamp,
      uint32_t index, uint32_t identity, uint32_t eventMask,
      IOHIDFloat x, IOHIDFloat y, IOHIDFloat z,
      IOHIDFloat tipPressure, IOHIDFloat twist, boolean_t range, boolean_t touch, uint32_t options);
}

static IOHIDEventSystemClientRef gClient; // tạo 1 lần lúc khởi động

void SendTouch(float nx, float ny, bool down) {   // nx,ny ∈ [0,1] toạ độ chuẩn hoá
  uint64_t ts = mach_absolute_time();
  IOHIDEventRef e = IOHIDEventCreateDigitizerFingerEvent(kCFAllocatorDefault, ts,
      1, 2, (down?kIOHIDDigitizerEventTouch:0)|kIOHIDDigitizerEventPosition,
      nx, ny, 0, down?1:0, 0, down, down, 0);
  IOHIDEventSetIntegerValue(e, kIOHIDEventFieldDigitizerIsDisplayIntegrated, 1);
  IOHIDEventSystemClientDispatchEvent(gClient, e);
  CFRelease(e);
}
```
- **Tap** = down + up (cùng toạ độ, cách nhau vài ms).
- **Swipe** = down → nhiều sự kiện position nội suy (16 ms/bước) → up. Chính là thuật toán
  swipe mình đang làm bằng Lua, nhưng qua HID thì **trễ ms thay vì spawn script**.
- **Phím cứng** (Home/Lock/Volume): dùng `IOHIDEventCreateKeyboardEvent` với usage page/usage
  tương ứng, hoặc API consumer page cho volume.

> Dùng toạ độ **chuẩn hoá [0,1]** để không phụ thuộc độ phân giải từng máy — dashboard gửi tỉ lệ,
> daemon nhân với kích thước màn hình.

### B.5 Ma trận năng lực (bắt buộc — theo đúng quy tắc không-đoán của spec)

Trước khi bật tính năng nào, điền bảng này và **có bằng chứng test trên máy đích**:

| Năng lực | API/Framework | iOS/JB đã xác minh | Entitlement cần | Giới hạn | Bằng chứng |
|---|---|---|---|---|---|
| Chụp màn hình | `CARenderServerRenderDisplay` + IOSurface | (điền) | (điền) | DRM/HDCP có thể ra khung đen | (ảnh/log) |
| Encode H.264 | VideoToolbox | | công khai | | |
| Tiêm chạm | IOHIDEvent digitizer | | `event-dispatch` | | |
| Phím cứng | IOHIDEvent keyboard/consumer | | | | |

Tính năng chưa xác minh → **tắt và báo rõ**, không giả lập (đúng tinh thần đã làm cho TIPA/Activator).

---

## Phần C — Nối daemon vào Activator + Dashboard (đã có sẵn)

Mục tiêu: dùng lại **RBAC + Activator/License + audit** đã xây, chỉ thay lớp vận chuyển
hình ảnh/điều khiển.

### C.1 Cấp phép daemon bằng Activator của mình

Khi daemon khởi động (và định kỳ):
1. Lấy một **device binding id** ổn định của máy (ví dụ một id bạn tự sinh & lưu, hoặc một
   định danh được phép — **khai báo rõ** trong ma trận, không dùng định danh bị hạn chế).
2. Gọi `POST /api/activator/activate` (endpoint đã có) với `licenseKey + deviceBindingId +
   nonce + timestamp` → nhận **entitlement token ký RSA-2048/PS256**.
3. Daemon **verify chữ ký** bằng public key (`GET /api/activator/pubkey`), đọc `feat` để biết
   được bật tính năng nào, `exp` để biết hạn. Mất mạng → dùng **license offline đã ký** (đã có
   luồng phát hành) với giới hạn thu hồi đã ghi rõ.
4. Không nhúng secret cố định trong daemon; chỉ nhúng **public key** để verify.

### C.2 Luồng vận chuyển: backend làm relay

Giữ xác thực/RBAC tập trung ở backend (không cho trình duyệt nối thẳng vào daemon):

```
Browser ──WS(/api/live-screen/:id/stream)──► Backend ──WS(LAN)──► Daemon(:PORT)
        ◄──────── khung H.264/JPEG ─────────         ◄──── khung ────
        ──────── {type:"tap", x,y} ─────────►         ──── HID ─────►
```

- Backend mở WS tới daemon theo `devices.ip_lan` + cổng của daemon (thêm cột cấu hình cổng, như
  đã làm với `api_port`).
- Backend kiểm tra **lease điều khiển** (đã có `/api/live-screen/:id/lease`) trước khi chuyển tiếp
  lệnh chạm — giữ nguyên mô hình 1 người điều khiển/máy.
- Mọi lệnh ghi **audit** (đã có `auditReq`).

### C.3 Đổi dashboard từ polling sang stream

Ở `frontend/src/pages/LiveScreen.tsx`, thay hook `useSnapshot` (đang `fetch` PNG mỗi 0.9 s) bằng
một WebSocket:

```ts
// ý tưởng — thay cho useSnapshot
const ws = new WebSocket(`${location.origin.replace('http','ws')}/api/live-screen/${id}/stream`);
ws.binaryType = 'arraybuffer';
ws.onmessage = (ev) => {
  if (typeof ev.data !== 'string') drawFrame(ev.data);   // JPEG -> <img>/createImageBitmap; H.264 -> WebCodecs
};
// điều khiển: gửi toạ độ CHUẨN HOÁ [0,1] trên cùng kết nối
const send = (m: object) => ws.readyState === 1 && ws.send(JSON.stringify(m));
onPointerUp = (p) => send({ type: dist<12?'tap':'swipe', x: p.x/W, y: p.y/H, /* ... */ });
```

- JPEG: `createImageBitmap(blob)` rồi vẽ canvas — đơn giản, mượt ~15–20 fps.
- H.264: dùng **WebCodecs** (`VideoDecoder`) để giải, mượt nhất, băng thông thấp.
- Giữ endpoint `/snapshot` cũ làm **fallback** khi WS chưa sẵn sàng.

### C.4 Giao thức của mình (versioned, an toàn)

- Khung điều khiển JSON: `{v:1, type:"tap"|"swipe"|"key"|"text", ...}` toạ độ chuẩn hoá.
- Khung hình: nhị phân (`[1 byte type][payload]`), có timestamp để tính trễ & bỏ khung cũ.
- TLS trong LAN (cân nhắc chứng chỉ nội bộ + tin cậy trên thiết bị — tài liệu hoá trust).
- Rate limit + kích thước tối đa + lỗi không rò rỉ bí mật (đã là chuẩn của backend).

---

## Lộ trình đề xuất (từng bước, có bằng chứng mỗi bước)

1. **A**: build `.deb` "hello daemon" chỉ mở HTTP trả `{"ok":true}` → cài, thấy nó tự chạy sau boot. ✔ mốc 1
2. **B-capture**: thêm `/snapshot` trả JPEG từ `CARenderServerRenderDisplay` → so với ảnh thật. ✔ mốc 2
3. **B-stream**: đổi sang WS đẩy MJPEG ~15 fps, hạ res → đo độ mượt. ✔ mốc 3
4. **B-touch**: thêm HID tap/swipe, test toạ độ chuẩn hoá. ✔ mốc 4
5. **C-activator**: daemon activate + verify entitlement trước khi bật tính năng. ✔ mốc 5
6. **C-relay + dashboard**: backend relay WS, LiveScreen dùng stream. ✔ mốc 6
7. **Nâng cấp H.264/WebCodecs** nếu cần mượt hơn nữa.

## Phụ lục — checklist xác minh & nguồn tham khảo

- Điền **ma trận năng lực** (B.5) với bằng chứng trước khi bật từng tính năng.
- Theos docs: <https://theos.dev> · GCDWebServer (MIT) · Apple VideoToolbox / WebCodecs (công khai).
- IOKit HID & CARenderServer: private — tra header dump đúng phiên bản iOS đích, **test trên máy thật**.
- Giữ nguyên nguyên tắc: không copy code/giao thức/tài nguyên bên thứ ba; không bypass bảo vệ của ai;
  chỉ làm trên thiết bị được ủy quyền; tính năng chưa xác minh thì tắt, không giả lập.
