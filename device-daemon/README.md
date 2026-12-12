# device-daemon — Mốc 1–5

Daemon LAN gốc trên iPhone jailbreak. Hiện đã tới **Mốc 5**:
- **Mốc 1:** chuỗi build `.deb` → cài → LaunchDaemon tự chạy → gọi `GET /` qua LAN.
- **Mốc 2:** `GET /snapshot` → ảnh màn hình JPEG (capture qua `CARenderServerRenderDisplay` + IOSurface).
- **Mốc 3:** `GET /stream` → luồng MJPEG (`multipart/x-mixed-replace`, ~15 fps, bề rộng tối đa 480px)
  để xem màn hình mượt. Backend relay qua `GET /api/devices/:id/stream`; UI Live Screen ưu tiên luồng này,
  tự rơi về polling `/snapshot` nếu luồng lỗi.
- **Mốc 4:** `POST /tap` `/swipe` `/key` `/text` → tiêm chạm/vuốt/phím/chữ qua IOKit **IOHIDEvent**
  (trễ ~ms, thay vì spawn 1 script Lua mỗi cú chạm như XXTouch). Toạ độ nhận theo **pixel gốc**, daemon
  tự chuẩn hoá về `[0,1]` cho digitizer. `/text` gõ qua HID keyboard (ASCII); ký tự không gõ được
  (vd. tiếng Việt có dấu) bị **từ chối rõ** (`unsupported_char`), không bỏ âm thầm.
- **Mốc 5:** daemon tự lấy **entitlement** (token ngắn hạn ký **PS256**) từ sever Activator rồi
  **xác minh chữ ký** bằng `SecKeyVerifySignature` (Security.framework). Chỉ khi đang entitled daemon mới
  phục vụ `/snapshot` `/stream` `/tap` `/swipe` `/key` `/text`; không thì trả **403 `not_entitled`**.
  `GET /` và `GET /status` luôn mở. Nhờ vậy thiết bị không có license hợp lệ không dùng được dù gọi
  thẳng LAN. Vòng đời token tự làm mới qua `/validate`.

Chi tiết kiến trúc & lý thuyết xem [`../docs/TIPA-BUILD-GUIDE.md`](../docs/TIPA-BUILD-GUIDE.md).

> ⚠️ **Lưu ý trung thực:** phần này build & chạy **trên thiết bị iOS jailbreak của bạn**, không
> build được trên server dự án (không có toolchain iOS). Dưới đây là code + các bước để **bạn
> build và xác minh** trên máy có Theos.

## Thành phần
| File | Vai trò |
|---|---|
| `main.m` | HTTP server socket thuần, cổng **46960**; route `GET /` `/status` `/snapshot` `/stream` + `POST /tap` `/swipe` `/key` `/text` (gated) |
| `Screen.m` | **Mốc 2:** chụp màn hình (`CARenderServerRenderDisplay` + IOSurface → JPEG via ImageIO) |
| `Touch.m` | **Mốc 4:** tiêm chạm/vuốt/phím/chữ qua `IOHIDEventCreateDigitizerFingerEvent` / `...KeyboardEvent` + dispatch |
| `Activator.m` | **Mốc 5:** client Activator — lấy pubkey + activate/validate (NSURLSession), xác minh ENT PS256 (`SecKeyVerifySignature`) |
| `Makefile` | Theos `tool` → biên dịch `main.m` + `Screen.m` + `Touch.m` + `Activator.m`, ký bằng `entitlements.plist`, đóng `.deb` |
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

## ✅ Tiêu chí hoàn thành Mốc 4 (tiêm chạm/phím)
1. `curl -X POST http://<DEVICE_IP>:46960/tap -d '{"x":200,"y":400}'` → `{"ok":true}` **và** thấy chạm
   đúng vị trí trên màn hình thật.
2. `curl -X POST http://<DEVICE_IP>:46960/swipe -d '{"x1":200,"y1":1000,"x2":200,"y2":300,"ms":250}'`
   → vuốt lên mượt (nội suy 16 bước).
3. `curl -X POST http://<DEVICE_IP>:46960/key -d '{"key":"HOMEBUTTON"}'` → về màn hình chính.
3b. `curl -X POST http://<DEVICE_IP>:46960/text -d '{"text":"hello 123"}'` (mở 1 ô nhập trước) →
    gõ ra đúng chuỗi. Ký tự non-ASCII → `400 unsupported_char`.
4. Nếu trả **503 `inject_failed`**: client HID không tạo/dispatch được — thường do **thiếu/sai entitlement**
   (xem `entitlements.plist`) hoặc **chữ ký/giá trị field IOHIDEvent khác** trên iOS đích → tra header-dump
   đúng phiên bản và chỉnh `Touch.m`. **Không** coi 503 là "đã chạy".
5. Toạ độ sai lệch: kiểm `dc_screen_size` (fallback 750×1334 cho iPhone 6s) có khớp máy đích không.

## ✅ Tiêu chí hoàn thành Mốc 5 (entitlement / Activator)
**Cấu hình** (sửa `EnvironmentVariables` trong LaunchDaemon plist rồi cài lại, hoặc đặt env):
```
DC_SERVER_URL = http://192.168.6.254:8000   # sever hiện dùng (cổng 8000)
DC_LICENSE_KEY = TIPA-XXXXX-XXXXX-XXXXX-XXXXX # admin cấp ở trang Activator
DC_DEVICE_ID  =                              # để trống -> daemon tự sinh & lưu UUID
```
1. **Chưa cấu hình license:** `curl http://<DEVICE_IP>:46960/status` → `{"entitled":false,...}`;
   `/snapshot`, `/tap`… trả **403 `not_entitled`**. `GET /` vẫn `{"ok":true}`.
2. **Đã cấp license hợp lệ:** sau ~vài giây `GET /status` → `{"entitled":true,"product":...,"secondsLeft":N>0}`;
   `/snapshot`, `/stream`, điều khiển hoạt động. Log `[activator] entitled tới exp=...`.
3. **Thu hồi license** ở trang Activator (hoặc để token hết hạn mà `/validate` fail) → trong 1 vòng làm mới
   `/status` quay về `entitled:false` và điều khiển bị 403 trở lại.
4. Chữ ký ENT dùng **PS256** — xác minh bằng `SecKeyVerifySignature` + `kSecKeyAlgorithmRSASignatureMessagePSSSHA256`
   trên PEM public key (SPKI) lấy từ `/api/activator/pubkey`. Token giả/sửa claims → chữ ký sai → **không** entitled.

> ✅ **Đã kiểm host (Node, đúng toán của daemon) với sever thật:** activate → ENT; verify PS256 PASS;
> sai thiết bị bị từ chối; sửa claims → `bad_signature`; `/validate` làm mới verify PASS. (Dữ liệu test đã xoá.)
> Phần `SecKeyVerifySignature` chạy trên iOS phải bạn xác minh lại trên máy thật (điền ma trận bên dưới).

> ⚠️ **Ma trận năng lực (bắt buộc điền trước khi coi là "chạy"):**
>
> | Năng lực | API | iOS/JB đã test | Entitlement | Kết quả (ảnh/log) |
> |---|---|---|---|---|
> | Capture | `CARenderServerRenderDisplay` + IOSurface | _(điền)_ | _(điền)_ | _(điền)_ |
> | Chạm/vuốt | `IOHIDEventCreateDigitizerFingerEvent` + dispatch | _(điền)_ | _(điền)_ | _(điền)_ |
> | Phím cứng | `IOHIDEventCreateKeyboardEvent` (consumer page) | _(điền)_ | _(điền)_ | _(điền)_ |
> | Nhập chữ | `IOHIDEventCreateKeyboardEvent` (keyboard page 0x07) | _(điền)_ | _(điền)_ | _(điền)_ |
> | Verify ENT | `SecKeyVerifySignature` (PSS-SHA256, public API) | _(điền)_ | không cần | _(điền)_ |
>
> Mình (Claude) **không build/chạy được phần iOS ở server dự án**; routing HTTP (gồm POST tap/swipe/key,
> gate entitlement) đã host-compile + smoke-test bằng stub, và toán xác minh ENT đã kiểm bằng Node với sever
> thật — còn capture + tiêm HID + `SecKeyVerifySignature` trên iOS phải bạn xác minh trên máy thật.

## Bật daemon trong app (backend)
Backend có 2 adapter điều khiển; mặc định vẫn là **XXTouch** (đã xác minh). Sau khi daemon
**đã verify HID trên máy thật** (điền ma trận năng lực), bật daemon bằng biến môi trường:
```bash
DEVICE_ADAPTER=daemon            # dùng daemon (snapshot/stream/tap/swipe/key qua cổng 46960)
# DEVICE_DAEMON_PORT=46960       # đổi nếu cần
```
Khi đó snapshot/stream/điều khiển (gồm nhập chữ `/text`) đi thẳng tới daemon thay vì chạy
script Lua của XXTouch. Nhập chữ chỉ hỗ trợ ASCII; ký tự có dấu bị từ chối rõ (không giả lập).

## Bảo mật
- KHÔNG port-forward cổng 46960 ra Internet. Chỉ dùng trong LAN được phép (giống 46952 của XXTouch).
- **Mốc 5 đã bật xác thực:** capture/điều khiển bị khoá sau entitlement ký PS256 từ Activator — thiết bị
  không có license hợp lệ trả `403 not_entitled`. Private key chỉ nằm ở sever; daemon chỉ giữ public key.
- Mọi năng lực private-API ở Mốc 2–4 phải điền **ma trận năng lực** (TIPA-BUILD-GUIDE B.5) kèm bằng chứng
  trên đúng iOS/jailbreak đích; chưa xác minh thì tắt, không giả lập.
