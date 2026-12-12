# device-daemon — Mốc 1 "hello daemon"

Bộ khung Theos nhỏ nhất để kiểm chứng toàn chuỗi: **build `.deb` → cài lên máy jailbreak →
LaunchDaemon tự chạy sau boot → gọi được qua LAN**. Chưa có capture/stream/touch — những
cái đó là Mốc 2–4 (xem [`../docs/TIPA-BUILD-GUIDE.md`](../docs/TIPA-BUILD-GUIDE.md)).

> ⚠️ **Lưu ý trung thực:** phần này build & chạy **trên thiết bị iOS jailbreak của bạn**, không
> build được trên server dự án (không có toolchain iOS). Dưới đây là code + các bước để **bạn
> build và xác minh** trên máy có Theos.

## Thành phần
| File | Vai trò |
|---|---|
| `main.m` | HTTP server socket thuần, trả `{"ok":true}` ở cổng **46960** (không phụ thuộc lib ngoài) |
| `Makefile` | Theos `tool` → biên dịch `main.m`, ký bằng `entitlements.plist`, đóng `.deb` |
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
1. Từ server LAN (hoặc máy bất kỳ cùng mạng), gọi:
   ```bash
   curl http://<DEVICE_IP>:46960/
   # → {"ok":true,"service":"devicecontrold","stage":"milestone-1","version":"0.1.0"}
   ```
2. **Reboot thiết bị** → chờ ~30s → gọi lại `curl` vẫn ra JSON trên (chứng minh RunAtLoad hoạt động).
3. Log chạy tại `/var/mobile/devicecontrold.log` trên máy.

Đạt cả 3 → qua Mốc 1. Sang Mốc 2: thêm endpoint `/snapshot`.

## Bảo mật
- KHÔNG port-forward cổng 46960 ra Internet. Chỉ dùng trong LAN được phép (giống 46952 của XXTouch).
- Mốc sau sẽ thêm xác thực (entitlement token từ Activator của dự án) trước khi bật capture/điều khiển.
- Mọi năng lực private-API ở Mốc 2–4 phải điền **ma trận năng lực** (TIPA-BUILD-GUIDE B.5) kèm bằng chứng
  trên đúng iOS/jailbreak đích; chưa xác minh thì tắt, không giả lập.
