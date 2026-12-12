# device-daemon — Mốc 1–3

Daemon LAN gốc trên iPhone jailbreak. Hiện đã tới **Mốc 3**:
- **Mốc 1:** chuỗi build `.deb` → cài → LaunchDaemon tự chạy → gọi `GET /` qua LAN.
- **Mốc 2:** `GET /snapshot` → ảnh màn hình JPEG (capture qua `CARenderServerRenderDisplay` + IOSurface).
- **Mốc 3:** `GET /stream` → luồng MJPEG (`multipart/x-mixed-replace`, ~15 fps, bề rộng tối đa 480px)
  để xem màn hình mượt. Backend relay qua `GET /api/devices/:id/stream`; UI Live Screen ưu tiên luồng này,
  tự rơi về polling `/snapshot` nếu luồng lỗi.

Mốc 4 (tiêm chạm) xem [`../docs/TIPA-BUILD-GUIDE.md`](../docs/TIPA-BUILD-GUIDE.md).

> ⚠️ **Lưu ý trung thực:** phần này build & chạy **trên thiết bị iOS jailbreak của bạn**, không
> build được trên server dự án (không có toolchain iOS). Dưới đây là code + các bước để **bạn
> build và xác minh** trên máy có Theos.

## Thành phần
| File | Vai trò |
|---|---|
| `main.m` | HTTP server socket thuần, cổng **46960**; route `GET /` (health) + `GET /snapshot` (JPEG) + `GET /stream` (MJPEG) |
| `Screen.m` | **Mốc 2:** chụp màn hình (`CARenderServerRenderDisplay` + IOSurface → JPEG via ImageIO) |
| `Makefile` | Theos `tool` → biên dịch `main.m` + `Screen.m`, ký bằng `entitlements.plist`, đóng `.deb` |
| `control` | Metadata gói (`com.lan.devicecontrold`) |
| `entitlements.plist` | Quyền tối thiểu để chạy như system daemon |
| `layout/.../com.lan.devicecontrold.plist` | LaunchDaemon: RunAtLoad + KeepAlive |

## Yêu cầu
- Một máy (Linux/macOS) đã cài **Theos**: `export THEOS=~/theos`.
- Một iPhone **đã jailbreak** mà bạn sở hữu/được ủy quyền, SSH/`dpkg` được.
- Xác định **rootless hay rootful** (xem bảng trong TIPA-BUILD-GUIDE mục A.2) và chỉnh đúng:
  - **Rootless** (palera1n/Dopamine): giữ nguyên (mặc định đã cấu hình).
  - **Rootful** (checkra1n/unc0ver): trong `Makefile` xóa dòng `THEOS_PACKAGE_SCHEME = rootless`;
    trong `control` đổi `Architecture: iphoneos-arm`; trong plist đổi path `/var/jb/...` → `/...`.

## Build
```bash
export THEOS=~/theos
cd device-daemon
make package          # ra ./packages/com.lan.devicecontrold_0.1.0_iphoneos-arm64.deb
```

## Cài lên thiết bị
```bash
scp packages/com.lan.devicecontrold_0.1.0_*.deb mobile@<DEVICE_IP>:/tmp/
ssh root@<DEVICE_IP> 'dpkg -i /tmp/com.lan.devicecontrold_0.1.0_*.deb'
```
(LaunchDaemon sẽ tự nạp; nếu không, `launchctl load /var/jb/Library/LaunchDaemons/com.lan.devicecontrold.plist`.)

## ✅ Tiêu chí hoàn thành Mốc 1
1. Từ máy cùng LAN: `curl http://<DEVICE_IP>:46960/` → `{"ok":true,...,"endpoints":["/","/snapshot","/stream"],...}`.
2. **Reboot thiết bị** → chờ ~30s → gọi lại vẫn ra JSON (chứng minh RunAtLoad).
3. Log tại `/var/mobile/devicecontrold.log`.

## ✅ Tiêu chí hoàn thành Mốc 2 (snapshot)
1. `curl -o screen.jpg http://<DEVICE_IP>:46960/snapshot` → file JPEG mở ra **đúng** màn hình hiện tại.
2. Nếu ra **503 `capture_failed`**: xem log; thường do (a) `CARenderServerRenderDisplay` cần xác minh/entitlement
   trên iOS đích, hoặc (b) `UIScreen.mainScreen.nativeBounds` trả 0 trong ngữ cảnh daemon → đặt cứng kích thước
   trong `Screen.m` (`dc_native_size`, ví dụ 750×1334 cho iPhone 6s).
3. Nếu khung **đen**: nội dung đang xem có bảo vệ DRM/HDCP — giới hạn nền tảng, không phải lỗi.

## ✅ Tiêu chí hoàn thành Mốc 3 (stream MJPEG)
1. Trình duyệt cùng LAN mở `http://<DEVICE_IP>:46960/stream` → thấy màn hình chuyển động ~15 fps.
2. `curl -N http://<DEVICE_IP>:46960/stream | head -c 200` → thấy `Content-Type: multipart/x-mixed-replace; boundary=frame`
   rồi các khung `--frame` + `Content-Type: image/jpeg` + `Content-Length` nối tiếp.
3. Trong app: vào Live Screen → chọn thiết bị → màn hình hiện qua luồng (không giật như polling).
   Rút daemon/ngắt mạng → UI tự rơi về snapshot (và cuối cùng là "Luồng chưa khả dụng") — không treo.
4. Giới hạn fps/bề rộng ở `main.m` (`STREAM_FRAME_US`, `STREAM_MAX_WIDTH`) để tránh nóng máy/ngốn pin.

> ⚠️ **Ma trận năng lực (bắt buộc điền trước khi coi là "chạy"):**
>
> | Năng lực | API | iOS/JB đã test | Entitlement | Kết quả (ảnh/log) |
> |---|---|---|---|---|
> | Capture | `CARenderServerRenderDisplay` + IOSurface | _(điền)_ | _(điền)_ | _(điền)_ |
>
> Mình (Claude) **không build/chạy được phần iOS ở server dự án**; routing HTTP đã host-compile + smoke-test,
> còn capture phải bạn xác minh trên máy thật.

## Bảo mật
- KHÔNG port-forward cổng 46960 ra Internet. Chỉ dùng trong LAN được phép (giống 46952 của XXTouch).
- Mốc sau sẽ thêm xác thực (entitlement token từ Activator của dự án) trước khi bật capture/điều khiển.
- Mọi năng lực private-API ở Mốc 2–4 phải điền **ma trận năng lực** (TIPA-BUILD-GUIDE B.5) kèm bằng chứng
  trên đúng iOS/jailbreak đích; chưa xác minh thì tắt, không giả lập.
