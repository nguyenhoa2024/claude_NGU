# iPhone Control & Account Manager — Production Build Prompt V2

> **Mục tiêu:** Xây dựng cổng Web Admin/Customer để quản lý iPhone qua XXTouch/XXTLanControl và quản lý Account theo từng User. Giai đoạn đầu chỉ chạy trong LAN trên Ubuntu, cổng TCP **8000**. Chưa public Internet.

## 1. Quy tắc làm việc bắt buộc

1. Bắt đầu bằng **PHASE 1 – AUDIT**, chưa code hoặc thay đổi hệ thống trước khi báo cáo audit.
2. Kiểm tra repository, Git status/history, cấu trúc source, Ubuntu, CPU/RAM/disk, Node.js/npm, Python, Docker, systemd/PM2 và toàn bộ port đang lắng nghe.
3. Kiểm tra tài liệu/source XXTouch và XXTLanControl đang có; xác minh API, giao thức, xác thực, port và khả năng nhúng UI. Không đoán API/port hoặc tuyên bố tính năng chưa xác minh.
4. Không xóa, reset, ghi đè, di chuyển hoặc sửa dịch vụ/dữ liệu/port hiện hữu nếu chưa được chủ dự án chấp thuận. Không chạy lệnh phá hủy như `rm -rf`, `git reset --hard`, `docker system prune` trên môi trường hiện có.
5. Trước mỗi thay đổi có rủi ro: tạo backup, ghi rõ file/đường dẫn bị tác động và cách rollback.
6. Không commit secrets, dữ liệu Account thật, Cookie, Token, mật khẩu, private key hoặc file môi trường.
7. Không tạo mock/fake API rồi báo là đã tích hợp thật. Mọi chức năng phải ghi rõ trạng thái: implemented, tested, blocked hoặc not implemented.
8. Làm theo từng Phase; cuối mỗi Phase phải chạy kiểm thử, báo cáo kết quả và chờ xác nhận trước thay đổi có rủi ro lớn.

## 2. Kiến trúc mục tiêu

- Frontend: React + TypeScript + Vite + Tailwind CSS + shadcn/ui.
- Backend: Node.js + Express + TypeScript (ưu tiên TypeScript thống nhất) + Socket.IO.
- Database: PostgreSQL; migration có version.
- Redis chỉ dùng khi có nhu cầu thực tế về session, queue hoặc trạng thái realtime.
- Device Worker: Python service riêng, giao tiếp qua adapter có interface rõ ràng.
- XXTouch/XXTLanControl: tái sử dụng cơ chế chính thức đã xác minh; không reverse-engineer trái phép, không bypass xác thực hoặc cơ chế bảo vệ.
- Streaming: ưu tiên phương thức chính thức của XXTLanControl (ví dụ WebRTC nếu phiên bản đang dùng hỗ trợ); không tự giả định tương thích.
- Deployment: Ubuntu; systemd hoặc PM2 cho Node service; Docker chỉ khi phù hợp với môi trường hiện tại.
- Website cùng origin: `http://<UBUNTU_LAN_IP>:8000`; API prefix `/api`; Socket.IO cùng origin.
- Tách Web/API khỏi Device Worker để restart Web không làm mất toàn bộ phiên thiết bị.

## 3. Phạm vi giao diện và chức năng

### Admin
- Dashboard: tổng số User, Account, thiết bị; Online/Offline; hoạt động gần đây.
- Device Management: Device ID, tên, model, iOS version, IP LAN, trạng thái XXTouch, trạng thái kết nối, nhóm, người được cấp quyền.
- Live Screen: Grid View và Single View.
- Account Management: xem/quản lý dữ liệu theo quyền Admin.
- User Management: tạo, sửa, khóa/mở khóa, đặt lại phiên đăng nhập.
- Roles & Permissions: quản lý quyền chi tiết.
- Import/Export, Trash Bin, Activity Logs, Audit Logs, Settings, API Documentation.

### Customer
- Dashboard cá nhân.
- Danh sách Account thuộc sở hữu của User.
- Thêm/sửa/xóa Account của mình; nhập nhiều dòng; tìm kiếm, lọc, phân trang.
- Import/Export chỉ khi được cấp quyền.
- Hồ sơ cá nhân và đổi mật khẩu.
- Không được vào Admin Panel, xem User khác, cấu hình server hoặc điều khiển thiết bị chưa được cấp quyền.

### Account schema đề xuất
- id, owner_user_id, uid, password_encrypted, cookie_encrypted, token_encrypted, note, status, created_at, updated_at, deleted_at.
- Định dạng import: `UID|PASS|COOKIE|TOKEN`, mỗi dòng một Account.
- Xác thực dữ liệu, báo rõ dòng lỗi, xử lý duplicate theo chính sách được cấu hình.
- Che dữ liệu nhạy cảm mặc định; thao tác xem/export dữ liệu đầy đủ cần quyền phù hợp và phải được audit.

### Device và Live Screen
- Device ID ổn định, không phụ thuộc riêng IP.
- Grid: nhiều thiết bị, giữ đúng tỷ lệ màn hình, không bóp méo, cuộn trang, không render lại toàn bộ grid khi một thiết bị đổi trạng thái.
- Single: màn hình lớn, thao tác tap/swipe/text/screenshot nếu API XXTouch hỗ trợ.
- Có trạng thái loading, offline, reconnecting, error.
- Có device lease/lock để tránh hai người điều khiển đồng thời ngoài ý muốn.
- Mất kết nối phải dừng stream, giải phóng socket/process/buffer và thu hồi lease đúng cách.

## 4. Tích hợp XXTouch/XXTLanControl

Trước khi triển khai phải lập bảng tương thích:
- Phiên bản XXTouch, iOS, model iPhone và phương thức kết nối.
- Cách discovery thiết bị.
- Cách xác thực.
- API/giao thức điều khiển.
- Cách lấy trạng thái.
- Cách stream màn hình và codec/transport.
- Port TCP/UDP thực tế.
- Cơ chế reconnect và giới hạn đồng thời.
- Điều kiện cần trên iPhone (pairing, quyền hệ thống, cấu hình LAN).

Tạo module adapter độc lập, ví dụ:
- `backend/src/xxtouch/adapter.ts`
- `backend/src/xxtouch/device-manager.ts`
- `backend/src/xxtouch/session-manager.ts`
- `backend/src/xxtouch/stream-proxy.ts`
- `backend/src/xxtouch/types.ts`

Chỉ implement các operation đã được tài liệu hoặc thử nghiệm xác minh. Nếu không có API chính thức để nhúng, giai đoạn đầu mở XXTLanControl qua liên kết riêng hoặc tab riêng; không tự động scrape giao diện, giả mạo phiên hoặc bỏ qua login. Không expose giao diện quản trị XXTLanControl trực tiếp cho Customer.

## 5. Security requirements

### Authentication & sessions
- Hash password bằng Argon2id (hoặc bcrypt với cấu hình phù hợp).
- Session/token có hạn dùng, rotation và revoke.
- Cookie HttpOnly, Secure khi HTTPS được bật, SameSite phù hợp.
- CSRF protection nếu dùng cookie session.
- Rate limit đăng nhập và endpoint nhạy cảm; chống brute-force.
- Logout phải revoke session phía server.
- Hỗ trợ 2FA cho Admin nếu phù hợp.

### Authorization
- RBAC: Super Admin, Admin, Customer; quyền thiết bị là quyền riêng, có thể cấp theo User/nhóm.
- Kiểm tra quyền ở backend cho **mọi** API, WebSocket, stream và thao tác export.
- Mọi truy vấn Account của Customer phải ràng buộc owner_user_id từ session đã xác thực; không tin owner_user_id do client gửi.
- Chống IDOR, privilege escalation, mass assignment và truy cập chéo tenant.
- Không chỉ ẩn menu ở frontend để thay thế kiểm tra quyền.

### Data protection
- Mã hóa Password/Cookie/Token khi lưu bằng authenticated encryption (ví dụ AES-256-GCM hoặc thư viện được kiểm chứng).
- Encryption key lấy từ secret manager/environment được bảo vệ, không lưu chung database hoặc Git.
- Có key versioning và kế hoạch rotation.
- Không log request body chứa secrets; redact dữ liệu nhạy cảm ở log/error/telemetry.
- Backup chứa dữ liệu nhạy cảm phải được mã hóa; kiểm thử restore.
- Không đưa Account thật vào fixture, screenshot, test log hoặc Git.

### Web/API security
- Helmet/security headers, strict CORS allowlist, WebSocket Origin validation.
- Validate schema cho mọi input; parameterized queries/ORM an toàn.
- Giới hạn body size, upload size và loại file; kiểm tra nội dung file.
- Chống XSS, CSRF, SQL injection, SSRF, path traversal và open redirect.
- Secrets scanning và dependency audit trong CI.
- Không để PostgreSQL, Redis, Device API hoặc debug endpoint lộ ra LAN nếu không cần.
- Chỉ cho phép subnet LAN được cấu hình; mặc định deny các nguồn khác.
- Không dùng mật khẩu mặc định hoặc thông tin xác thực hardcode.
- Kiểm thử bảo mật chỉ trên hệ thống/thiết bị được ủy quyền; không bypass cơ chế xác thực, license hoặc bảo vệ của bên thứ ba.

## 6. RAM, CPU và memory leak

### Node.js
- Theo dõi RSS, heapUsed, heapTotal, external, arrayBuffers, event-loop delay.
- Phát hiện listener leak, socket leak, timer leak, promise/request treo, buffer giữ tham chiếu và cache không giới hạn.
- Mọi timer/listener/socket phải có lifecycle cleanup rõ ràng.
- Dùng timeout và AbortController cho tác vụ có thể hủy.
- Giới hạn cache bằng TTL + max size; không giữ frame/video trong RAM lâu hơn cần thiết.
- Dùng stream/backpressure thay vì gom toàn bộ dữ liệu lớn vào memory.
- Có graceful shutdown, readiness/liveness health checks.

### Streaming và Device Worker
- Một session không tạo nhiều stream trùng.
- Khi đóng tab, logout, mất quyền hoặc thiết bị offline: đóng stream/socket/process, giải phóng buffer và lease.
- Giới hạn số stream/thiết bị đồng thời và bitrate/resolution.
- Python worker phải quản lý subprocess, thread, socket, file descriptor; có timeout, cancellation, cleanup và backoff.
- Không restart liên tục để che giấu memory leak.

### Performance budgets
- Thiết lập baseline khi chưa có thiết bị, khi có 1 thiết bị và khi tải mục tiêu.
- Đo RAM/CPU sau thời gian chạy soak test; xác định ngưỡng cảnh báo theo tài nguyên máy thực tế.
- Memory không được tăng tuyến tính vô hạn sau mỗi lần connect/disconnect.
- Có báo cáo trước/sau test; không tự đặt con số phần cứng khi chưa biết cấu hình máy.

## 7. Chống lag và ổn định

- Frontend: route lazy loading, code splitting, virtualized table, pagination, debounce search, memoization có chọn lọc.
- Tránh render toàn bộ grid khi một device status thay đổi.
- Backend: index phù hợp, query pagination, connection pool giới hạn, request timeout, queue cho tác vụ nặng.
- WebSocket: heartbeat, auth, reconnect có exponential backoff + jitter, giới hạn reconnect và cleanup.
- Stream: backpressure, adaptive bitrate/resolution nếu transport hỗ trợ.
- Một thiết bị lỗi không được làm treo toàn bộ trang hoặc các thiết bị khác.
- Có error boundary, loading/empty/error state và thông báo lỗi có request ID.
- Không retry vô hạn; có circuit breaker khi dịch vụ phụ thuộc liên tục lỗi.

## 8. Logo, branding và UI quality

- Tạo logo SVG gốc cho dự án, favicon và app icon.
- Có logo light/dark; không dùng logo XXTouch làm logo sản phẩm.
- Design system thống nhất: typography, spacing, colors, radius, shadow, button, input, table, modal, dropdown, sidebar, toast.
- Phong cách SaaS hiện đại, sạch, chuyên nghiệp; ưu tiên nền sáng, chữ dễ đọc, không lạm dụng glass effect/animation.
- Admin và Customer dùng chung design system nhưng menu/quyền khác nhau.
- Responsive Desktop/Tablet/Mobile.
- Không tràn bảng, lệch sidebar, chồng modal, nút giả, loading vô hạn hoặc menu chưa triển khai mà hiển thị như đã hoạt động.
- Có trạng thái empty, loading, error, success và skeleton hợp lý.

## 9. Logging, monitoring và audit

Tách:
- Application logs.
- Error logs.
- Security logs.
- Device logs.
- User activity logs.
- Audit logs.
- Performance metrics.

Yêu cầu:
- Structured logging, request ID, timestamp và mức độ lỗi.
- Redact secrets; không ghi Cookie/Token/password.
- Log rotation và retention có giới hạn.
- Audit các hành động tạo/sửa/xóa/export Account, xem dữ liệu nhạy cảm, cấp quyền thiết bị và thao tác điều khiển.
- Theo dõi CPU, RAM, event loop, database pool, socket count, active stream, worker count.
- Có health endpoint không tiết lộ thông tin nội bộ.

## 10. Database, backup và recovery

- Migration có version, chạy có kiểm soát.
- Index cho owner_user_id, uid và các trường lọc phổ biến.
- Transaction cho thao tác bulk.
- Soft delete/trash có thời hạn lưu được cấu hình.
- Backup database và config định kỳ.
- Backup mã hóa, quyền file tối thiểu.
- Thực hiện restore test vào môi trường riêng.
- Có rollback ứng dụng và migration strategy; không chạy migration phá hủy nếu chưa có backup và xác nhận.

## 11. Testing và CI

Bắt buộc có:
- TypeScript check, ESLint, formatter.
- Unit tests cho service và permission.
- Integration tests cho API/database.
- E2E tests cho Admin/Customer.
- Tenant isolation/IDOR tests.
- Auth/session/CSRF/rate-limit tests.
- Import validation và encryption tests.
- WebSocket auth/origin/reconnect tests.
- Device adapter tests với mock có ghi nhãn rõ ràng; test iPhone thật riêng.
- Memory soak test connect/disconnect lặp lại.
- Streaming load test và nhiều thiết bị.
- Backup/restore test.
- Dependency audit và secret scan.

Không xóa test, hạ tiêu chuẩn hoặc bỏ qua lỗi để CI xanh. Phân loại severity; lỗi Critical/High phải được xử lý hoặc có biện pháp chặn release được phê duyệt.

## 12. LAN deployment

- Web app: TCP port 8000.
- URL: `http://<UBUNTU_LAN_IP>:8000`.
- Chỉ bind/allow subnet LAN được chủ hệ thống xác nhận.
- Không public Internet, không tự cấu hình port forwarding, tunnel hoặc domain.
- Không suy đoán port XXTouch/XXTLanControl; đọc cấu hình thực tế và chỉ mở các port cần thiết.
- PostgreSQL/Redis/worker chỉ bind localhost hoặc private interface phù hợp.
- Frontend và API cùng origin; Socket.IO cùng origin.
- Có `.env.example` không chứa secrets.
- Có systemd/PM2 service, log rotation và restart policy hợp lý.
- Sau reboot phải health-check, không chỉ kiểm tra process tồn tại.
- Có hướng dẫn cài đặt, cập nhật, backup, restore và rollback.

## 13. Cấu trúc source đề xuất

```text
iphone-manager/
├── frontend/
│   └── src/{admin,customer,components,layouts,services,hooks,styles,assets}/
├── backend/
│   └── src/{auth,users,permissions,accounts,devices,xxtouch,websocket,middleware,monitoring,logs,routes}/
├── device-worker/
│   └── {adapters,services,processes}/
├── database/{migrations,seeds}/
├── scripts/
├── tests/
├── docs/
├── config/
├── .env.example
├── docker-compose.yml
└── README.md
```

Điều chỉnh cấu trúc theo repository thực tế sau audit; không tạo folder rỗng hoặc boilerplate không dùng.

## 14. Các Phase triển khai

### PHASE 1 — AUDIT ONLY
- Kiểm tra repo, source, Git, môi trường Ubuntu, port, tài nguyên.
- Kiểm tra XXTouch/XXTLanControl và tài liệu.
- Báo cáo kiến trúc, rủi ro, dependency và kế hoạch.
- Không sửa/xóa hệ thống hiện có.

### PHASE 2 — FOUNDATION
- Frontend/backend skeleton, design system, logo, login, RBAC, database migration.
- Chạy LAN port 8000.
- Test auth và phân quyền.

### PHASE 3 — ACCOUNT MANAGEMENT
- CRUD, bulk import, search/filter, pagination, export, trash.
- Encryption, audit logs, tenant isolation tests.

### PHASE 4 — DEVICE MANAGEMENT
- Adapter XXTouch/XXTLanControl.
- Discovery, device status, assignment, session/lease.
- Test với iPhone thật.

### PHASE 5 — LIVE SCREEN
- Grid View, Single View, streaming, control, reconnect, cleanup.
- Kiểm thử nhiều thiết bị và quyền truy cập.

### PHASE 6 — HARDENING
- Security tests, memory profiling, soak/load tests, bug fixes, backup/restore, CI.

### PHASE 7 — LAN RELEASE
- Build production, chạy port 8000, kiểm tra từ máy khác trong LAN, reboot test.
- Chỉ public Internet khi có yêu cầu riêng.

## 15. Definition of Done

Không đánh dấu hoàn thành nếu chưa có bằng chứng kiểm thử tương ứng:

- [ ] Website truy cập được qua LAN port 8000.
- [ ] Admin và Customer có giao diện/quyền riêng.
- [ ] Customer không đọc/sửa/xóa dữ liệu User khác.
- [ ] Account CRUD, bulk import và export theo quyền hoạt động.
- [ ] Password/Cookie/Token được mã hóa khi lưu.
- [ ] Audit log hoạt động và không chứa secrets.
- [ ] Logo, favicon, responsive UI hoàn chỉnh.
- [ ] iPhone thật được phát hiện qua adapter đã xác minh.
- [ ] Grid View và Single View hoạt động với thiết bị thật.
- [ ] Điều khiển chỉ hoạt động với thiết bị được cấp quyền.
- [ ] Stream/socket/process được cleanup khi kết thúc session.
- [ ] Reconnect không tạo vòng lặp vô hạn.
- [ ] Không có memory leak nghiêm trọng trong soak test.
- [ ] Không còn lỗi Critical/High chưa được xử lý hoặc chấp thuận.
- [ ] Backup/restore đã được kiểm thử.
- [ ] CI checks đạt.
- [ ] Không public Internet.

## 16. Báo cáo bắt buộc sau mỗi Phase

Ghi vào `docs/PHASE-REPORT.md`:
1. Phase và ngày thực hiện.
2. Môi trường và phiên bản.
3. File đã tạo/chỉnh sửa.
4. Thay đổi database/config/port.
5. Chức năng implemented.
6. Test đã chạy và kết quả thực tế.
7. RAM/CPU trước và sau test.
8. Lỗi phát hiện, severity và cách xử lý.
9. Hạng mục blocked/not tested.
10. Backup/rollback reference.
11. Việc cần xác nhận trước Phase tiếp theo.

**Ưu tiên:** Security > Data Integrity > Stability > Performance > UI.

**Bắt đầu ngay bằng PHASE 1 – AUDIT ONLY.** Trình bày báo cáo và chờ xác nhận trước khi triển khai thay đổi có rủi ro.