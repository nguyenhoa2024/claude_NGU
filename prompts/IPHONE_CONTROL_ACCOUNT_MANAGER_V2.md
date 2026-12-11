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

---

# PHẦN BỔ SUNG HOÀN THIỆN NGHIỆP VỤ – SOURCE OF TRUTH

Phần này bổ sung và làm rõ các yêu cầu còn thiếu. Nếu có điểm mâu thuẫn với nội dung phía trên, ưu tiên quy định cụ thể tại phần bổ sung này. Đây vẫn là tài liệu thiết kế trước khi build; không được tự ý triển khai ngay.

## A. Phạm vi sản phẩm và nguyên tắc đơn giản hóa

- Sản phẩm chỉ có hai loại giao diện: Admin và Customer.
- Vai trò mặc định: Super Admin, Admin và Customer. Không tạo thêm vai trò nếu nghiệp vụ thực tế chưa cần.
- Không xây microservices, Redis, queue, Docker, Python Worker hoặc hệ thống monitoring riêng chỉ vì chúng có trong kiến trúc tham khảo. Chỉ chọn khi audit chứng minh cần thiết.
- Ưu tiên modular monolith cho backend, một frontend và một database; Device Worker chỉ tách tiến trình khi SDK/giao thức XXTouch hoặc tải thực tế yêu cầu.
- Không xây billing, payment, subscription, team chat, CRM, analytics nâng cao hoặc multi-tenant organization nếu chủ dự án chưa yêu cầu.
- Không tạo trang/menu chỉ để lấp đầy sidebar. Mỗi mục phải có nghiệp vụ và dữ liệu thật; nếu chưa triển khai thì ẩn khỏi menu hoặc đánh dấu rõ “Chưa khả dụng”.
- Không giả định XXTouch hỗ trợ API/stream/control nào. Chỉ bật tính năng đã xác minh qua tài liệu và thử nghiệm trên thiết bị được phép.

## B. Device Management – nghiệp vụ đầy đủ

### Danh sách thiết bị
Các trường hiển thị tùy dữ liệu adapter có thể cung cấp:
- Device ID ổn định.
- Tên thiết bị do Admin đặt.
- Model, iOS version.
- IP LAN và cổng kết nối (chỉ hiển thị khi cần).
- Trạng thái: Online, Offline, Connecting, Busy, Error, Unauthorized.
- Pin, thời gian hoạt động, lần kết nối gần nhất nếu nguồn cung cấp.
- Nhóm thiết bị.
- Customer được cấp quyền sử dụng.
- Phiên điều khiển hiện tại và người đang giữ lease.

### Thao tác
- Thêm/đăng ký thiết bị qua quy trình discovery hoặc nhập thủ công được xác minh.
- Sửa tên, ghi chú, nhóm.
- Kết nối/ngắt kết nối nếu API hỗ trợ.
- Gán/bỏ gán Customer hoặc nhóm Customer.
- Xem chi tiết, lịch sử trạng thái và lỗi kết nối.
- Lọc theo trạng thái, nhóm, model, Customer.
- Tìm kiếm theo Device ID/tên.
- Chọn nhiều thiết bị để thực hiện thao tác hàng loạt chỉ khi thao tác đó an toàn và adapter hỗ trợ.
- Xác nhận trước thao tác ngắt kết nối, thu hồi quyền hoặc xóa đăng ký.

Không hiển thị pin, nhiệt độ, model hoặc trạng thái nếu thiết bị/API không cung cấp; dùng “Không có dữ liệu” thay vì giá trị tự tạo.

### Device Groups và Assignment
- Admin có thể tạo, đổi tên, xóa nhóm thiết bị.
- Thiết bị chỉ thuộc nhóm theo quy tắc đã định; không tự tạo quan hệ phức tạp nếu chưa cần.
- Có màn hình gán thiết bị cho Customer, xem danh sách thiết bị đã cấp.
- Customer chỉ nhìn thấy thiết bị được cấp quyền.
- Thay đổi assignment phải có audit log và có hiệu lực ngay với API, WebSocket và stream.
- Thu hồi quyền phải chấm dứt session/lease hiện tại theo chính sách an toàn.

### Device Detail
Có các tab: Overview, Connection, Live Screen, Activity/Events, Assignment. Chỉ hiển thị tab khi dữ liệu/chức năng tương ứng tồn tại.

## C. Live Screen – quy tắc vận hành và UX

- Grid View có bộ lọc nhóm/trạng thái, tìm thiết bị và lựa chọn mật độ lưới.
- Mỗi tile có tên, Device ID rút gọn, trạng thái, thời gian cập nhật và nút mở Single View.
- Grid không tự phát tất cả stream độ phân giải cao nếu gây quá tải. Phải có giới hạn stream đồng thời và cơ chế preview nhẹ nếu transport hỗ trợ.
- Single View có lựa chọn chất lượng/FPS chỉ khi adapter/transport hỗ trợ và phải hiển thị giá trị thực tế.
- Khu vực điều khiển có tap, swipe, text input, home/back/screenshot chỉ khi API được xác minh hỗ trợ.
- Có trạng thái Connecting, Live, Reconnecting, Offline, Permission Denied và Stream Error.
- Có thông tin người đang điều khiển và thời hạn lease nếu áp dụng.
- Một thiết bị chỉ có một controller active mặc định. Người khác có thể xem nếu được cấp quyền; takeover cần xác nhận và audit.
- Khi tab đóng, người dùng logout, mất quyền, thiết bị offline hoặc hết lease: dừng stream và giải phóng mọi tài nguyên.
- Không lưu frame/screenshot nhạy cảm lâu dài nếu chưa có yêu cầu và chính sách lưu trữ rõ ràng.
- Không đưa stream URL, token điều khiển hoặc credential thiết bị vào HTML công khai, query log hoặc local storage.

## D. Account Management – nghiệp vụ đầy đủ

### Trường dữ liệu
- UID (định danh nghiệp vụ).
- Password, Cookie, Token (mã hóa khi lưu).
- Note.
- Status.
- Owner.
- Created At / Updated At.
- Deleted At khi soft delete.

Không lưu plaintext secrets. Không đưa Password/Cookie/Token vào log, URL, analytics hoặc clipboard tự động.

### Danh sách Account
- Search theo UID; filter theo trạng thái/ngày tạo/nhãn nếu có.
- Pagination phía server.
- Chọn nhiều dòng.
- Ẩn secrets mặc định; reveal từng trường theo quyền, có cảnh báo và audit.
- Copy từng trường là thao tác nhạy cảm; phải xác thực quyền và audit.
- Không hiển thị toàn bộ Cookie/Token trong bảng.
- Customer chỉ truy vấn dữ liệu có owner_user_id từ session server.

### Thêm/Sửa
- Form riêng cho một Account và bulk input nhiều dòng.
- Format mặc định: UID|PASS|COOKIE|TOKEN.
- Có thể thêm Note bằng form riêng; không tự đổi delimiter nếu chưa có quy ước.
- Preview trước khi lưu: tổng dòng, hợp lệ, trùng, lỗi.
- Chỉ rõ số dòng và lý do lỗi.
- Chọn chính sách duplicate: bỏ qua hoặc cập nhật chỉ khi Admin cấu hình; mặc định không ghi đè dữ liệu đang có.
- Bulk operation dùng transaction hoặc cơ chế batch an toàn; báo kết quả từng dòng.
- Sửa UID/secrets phải ghi audit event nhưng không ghi giá trị secrets vào audit.

### Delete / Trash
- Soft delete trước; xác nhận trước khi xóa.
- Trash hiển thị ngày xóa và người xóa.
- Restore theo quyền.
- Permanent delete chỉ Super Admin hoặc quyền đặc biệt, có xác nhận mạnh và audit.
- Retention có cấu hình; không tự xóa dữ liệu khi chưa thiết lập chính sách.
- Customer chỉ xóa/khôi phục Account của mình nếu được cấp quyền.

### Import / Export
- Import chỉ chấp nhận định dạng và loại file đã công bố.
- Giới hạn kích thước file, số dòng, encoding; validate dữ liệu.
- Preview và xác nhận trước khi import.
- Export theo filter và quyền; secrets mặc định bị che hoặc loại bỏ.
- Export đầy đủ secrets cần quyền riêng, xác nhận lại và audit.
- File tạm phải xóa an toàn sau thời hạn ngắn; không lưu vào public directory.
- Không tạo liên kết tải công khai không hết hạn.

## E. User Management và quyền

### User Management
- Danh sách User: tên hiển thị, username/email đăng nhập, role, status, ngày tạo, lần đăng nhập gần nhất.
- Tạo, sửa thông tin cơ bản, khóa/mở khóa, đặt lại mật khẩu qua flow an toàn.
- Không cho Admin tự nâng quyền vượt quyền của mình.
- Không cho xóa Super Admin cuối cùng.
- Không hiển thị password hoặc password hash.
- Khóa User phải revoke session và chấm dứt quyền stream/control đang hoạt động.

### Permission matrix
Quyền được kiểm tra ở backend, không chỉ ở giao diện. Các nhóm permission tối thiểu:
- users: view/create/update/disable/reset-session.
- roles: view/manage.
- devices: view/register/update/delete/assign.
- live_screen: view/control/takeover.
- accounts: view/create/update/delete/restore.
- account_secrets: reveal/copy/export.
- import_export: import/export.
- logs: view_activity/view_audit.
- settings: view/update.
- system: backup/restore/monitor.

Mặc định deny. Customer chỉ có quyền trên tài nguyên của mình và thiết bị được gán. UI phải phản ánh đúng permission: ẩn/disable action không được phép, giải thích ngắn lý do; backend vẫn bắt buộc xác thực quyền.

## F. Các trang hệ thống cần thiết – không mở rộng quá mức

Admin:
1. Dashboard.
2. Devices.
3. Device Groups.
4. Device Detail.
5. Live Screen Grid.
6. Live Screen Single.
7. Accounts.
8. Users.
9. Roles & Permissions.
10. Import / Export.
11. Trash.
12. Activity & Audit Logs.
13. System Settings.
14. Profile / Login.

Customer:
1. Dashboard cá nhân.
2. My Devices (chỉ nếu được cấp thiết bị).
3. My Accounts.
4. Profile.

Các trang phụ như Notification Center, Error Center, Backup/Restore, System Monitoring chỉ làm thành trang riêng khi có nghiệp vụ thực sự; nếu không, đặt trong Settings hoặc Dashboard. Không tạo API Documentation riêng nếu API chưa được công bố; có thể giữ tài liệu trong docs.

## G. Dashboard và thông báo

Admin Dashboard:
- Tổng Users, Accounts, Devices.
- Online/Offline/Busy/Error.
- Thiết bị mới kết nối hoặc mất kết nối gần đây.
- Account mới tạo/cập nhật gần đây.
- Hoạt động quản trị gần đây.
- Tình trạng dịch vụ và tài nguyên server ở mức tổng quan nếu có nguồn đo.

Customer Dashboard:
- Tổng Account của chính mình.
- Account mới thêm gần đây.
- Thiết bị được cấp và trạng thái nếu có.
- Thông báo quyền truy cập hoặc lỗi thao tác liên quan đến tài khoản của mình.

Thông báo:
- Chỉ tạo thông báo có nguồn sự kiện thật.
- Không tạo notification giả.
- Có trạng thái đã đọc/chưa đọc và giới hạn lưu trữ.
- Không đưa secrets vào nội dung thông báo.

## H. Database và quy tắc dữ liệu

Các entity tối thiểu sau audit có thể cần:
- users
- roles / permissions (hoặc cấu trúc RBAC đơn giản tương đương)
- user_sessions
- accounts
- devices
- device_groups
- device_assignments
- device_sessions / leases
- activity_logs / audit_logs
- notifications (chỉ khi notification center được triển khai)
- app_settings

Không bắt buộc tạo bảng riêng nếu ORM/schema hiện tại giải quyết đơn giản hơn. Dùng foreign keys, unique constraints, indexes và transactions phù hợp. Mọi thay đổi schema qua migration có version. Xác định retention và soft-delete rõ ràng.

## I. UI và i18n bổ sung

- Ngày giờ, số lượng và định dạng hiển thị theo locale; timezone cấu hình rõ ràng, mặc định lấy timezone server hoặc user setting được xác định.
- VI/EN phải bao gồm validation, API error mapping, trạng thái stream, quyền bị từ chối và confirm dialog.
- Bảng secrets phải che mặc định trong cả hai ngôn ngữ.
- Bảng lớn phải có server pagination; virtualize khi cần.
- Search có debounce và hủy request cũ.
- Filter có thể reset và hiển thị filter đang áp dụng.
- Bulk action phải có số lượng được chọn và bước xác nhận.
- Có empty/loading/error/permission-denied state riêng.
- Không hiển thị menu chưa triển khai như tính năng đã có.

## J. Acceptance tests bổ sung

- Customer A không thể đọc/sửa/xóa Account của Customer B bằng cách đổi ID.
- Customer không thể gọi API Admin dù biết endpoint.
- Thu hồi assignment chấm dứt quyền điều khiển và stream.
- Hai controller cùng yêu cầu một thiết bị: chỉ một lease được cấp.
- Reconnect nhiều lần không tạo stream/socket/process trùng.
- Reveal/copy/export secrets đều được permission-check và audit.
- Bulk import không ghi đè dữ liệu khi chưa xác nhận chính sách.
- Restore từ Trash giữ đúng owner và metadata.
- Khóa User revoke session.
- Ngôn ngữ/theme được giữ sau đăng nhập và khi refresh.
- Không có trang hoặc action giả khi backend chưa hỗ trợ.

## K. Phạm vi build được khóa

Trước khi bắt đầu PHASE 2, phải có báo cáo audit và chốt:
- Phiên bản XXTouch/XXTLanControl thực tế.
- Cách kết nối và điều khiển được xác minh.
- Quy mô thiết bị mục tiêu và số stream đồng thời.
- Cấu hình Ubuntu thực tế.
- Chính sách Admin/Customer và quyền thiết bị.
- Chính sách lưu trữ Account, Trash và backup.
- Phương thức truy cập LAN và subnet được phép.

Không tự suy đoán các giá trị này. Nếu chưa biết, ghi là OPEN QUESTION và hỏi chủ dự án đúng thời điểm cần quyết định.


---

# ADDENDUM – TIPA PACKAGE MANAGEMENT & BULK INSTALLATION

This addendum extends the existing project scope. It does not replace or weaken any prior requirement. Preserve all existing Account, Device, Live Screen, RBAC, security, performance, UI, LAN-only, audit-first, and rollback requirements.

## A. Objective

Add a real package-management module that can manage TIPA files and perform controlled bulk installation to selected iPhone devices across these environments:

1. **TrollStore environment** – install TIPA only through a verified, supported TrollStore installation mechanism for the exact TrollStore/iOS combination.
2. **Jailbreak environment** – detect the actual device environment. A jailbroken device may also have TrollStore; install TIPA only when a verified TrollStore-compatible installation path is present. Do not assume jailbreak alone can install TIPA.
3. Keep installation mechanisms separate and explicit. Do not rename, repackage, or convert TIPA into DEB, IPA, or another format as a shortcut. Do not claim DEB installation is TIPA installation.

If the user later requests DEB package management, treat it as a separate package type, workflow, permission set, and compatibility matrix. Do not silently expand this TIPA feature into a general tweak/package manager.

## B. Package Library

Admin can:
- Upload TIPA files.
- View package name, version, bundle identifier, file size, upload time, checksum, and supported compatibility metadata when reliably extracted.
- Organize packages by app/product and version.
- Search, filter, sort, and archive packages.
- View package details and installation history.
- Delete/archive a package only after checking whether active jobs or retention policies reference it.

Security and integrity:
- Validate file extension and actual file structure; extension alone is not proof of file type.
- Enforce configurable upload size limits.
- Store files outside publicly served static directories.
- Generate and verify SHA-256 checksums.
- Reject corrupted, truncated, unsupported, or suspicious files.
- Do not execute package contents on the server.
- Treat package metadata as untrusted input; safely parse and escape it.
- Never expose server filesystem paths or internal storage credentials to customers.
- Do not overwrite an existing package/version silently.

## C. Device Compatibility Detection

Before installation, collect only information supported by the verified device integration:
- Device identifier and connection state.
- iOS/iPadOS version and device model, when available.
- Architecture, if exposed reliably.
- Jailbreak state/type and relevant package manager details, only if explicitly supported by a trusted device-side integration.
- TrollStore presence and version, only if verifiable.
- Available installation method and its version/capability.
- App/package compatibility metadata, where it can be reliably inspected.

Create an explicit compatibility result per device:
- COMPATIBLE
- INCOMPATIBLE
- NEEDS_REVIEW
- OFFLINE
- NOT_VERIFIED

Do not infer compatibility from device model alone. Do not guess iOS support ranges, architecture, TrollStore version requirements, entitlements, signing behavior, or installation endpoints. If metadata or device capabilities are unavailable, use NEEDS_REVIEW or NOT_VERIFIED and block unattended installation for that device.

## D. Separate Installation Adapters

Use a provider/adapter interface so the application can support different verified installation mechanisms without mixing protocols:

- TrollStore TIPA adapter.
- Jailbreak-device adapter that may invoke the TrollStore TIPA adapter only when TrollStore is confirmed available and the exact method is verified.
- Future package formats must use separate adapters and must not be added implicitly.

For every adapter, document:
- Supported device and OS versions.
- Required device-side component and version.
- Authentication and authorization.
- Transport and actual configured endpoint.
- Request/response schema.
- Error mapping.
- Timeout and retry behavior.
- Install result verification.
- Uninstall/rollback capability, if genuinely supported.

Never invent an API, port, command, URL scheme, helper, or protocol. Do not probe arbitrary device ports, bypass authentication, exploit vulnerabilities, or disable platform security controls. If no supported integration exists, mark the feature BLOCKED and ask for documentation or a test device.

## E. Bulk Installation Workflow

Admin workflow:
1. Select one verified TIPA package/version.
2. Select target devices or a saved device group.
3. Run compatibility preflight for every target.
4. Show a review screen with compatible, incompatible, offline, and unverified devices.
5. Require explicit confirmation before starting the job.
6. Create a durable installation job and per-device job records.
7. Execute with configurable concurrency and rate limits based on measured capacity.
8. Show live progress and final per-device result.
9. Allow safe retry of failed devices only after classifying the error.
10. Export or view a job report.

Do not start installation on devices marked INCOMPATIBLE, NEEDS_REVIEW, OFFLINE, or NOT_VERIFIED. Allow an explicitly authorized operator to remove those devices from the target set; never silently skip them without reporting.

Per-device states:
- QUEUED
- PREFLIGHT
- INSTALLING
- VERIFYING
- SUCCESS
- FAILED
- SKIPPED
- CANCELLED
- UNKNOWN

The UI must distinguish “request sent” from “installation confirmed”. SUCCESS requires a verified device-side result or reliable post-install check. If the connection drops during installation and the result cannot be determined, mark UNKNOWN, not SUCCESS or FAILED.

## F. Job Safety and Reliability

- Use a persistent job queue suitable for the actual architecture; do not add Redis or a worker service unless audit and workload justify it.
- Apply bounded concurrency, per-device locks, timeouts, and controlled retry with backoff.
- Prevent duplicate concurrent installation jobs for the same device/package unless the verified installer explicitly supports them.
- Support cancellation where the underlying installer genuinely supports cancellation; otherwise explain that cancellation cannot safely interrupt an in-progress device operation.
- Handle server restart and device disconnect without losing job history.
- Do not automatically retry non-idempotent installation actions unless the adapter documents safe retry semantics.
- Record package checksum, package version, target device, initiating user, timestamps, adapter version, and result.
- Redact credentials and tokens from logs.
- Never delete user apps or data as an installation cleanup strategy.
- Do not promise rollback/uninstall unless verified support exists.

## G. Permissions

- Super Admin/Admin: manage package library and initiate bulk installation according to role permissions.
- Customer: no package upload, package deletion, or installation by default. Customer access to package installation must be separately approved and permissioned; do not infer it from Account access.
- Device assignment remains mandatory: an operator may only install to devices they are authorized to manage.
- Enforce every permission on the backend, not only by hiding UI controls.
- Audit upload, archive/delete, compatibility override, job creation, cancellation, retry, and result viewing.

## H. UI Requirements

Add an Admin navigation item **Package Manager / Quản lý TIPA** with:
- Package Library.
- Upload TIPA.
- Package detail/version history.
- Device compatibility preview.
- Bulk installation wizard.
- Installation job queue and job detail.
- Per-device result table and error detail.

Add a device detail section showing detected installation environment and supported package installation capability.

Do not add a Customer package menu unless customer installation permission is explicitly approved. No fake progress bars, fake device compatibility, simulated installation success, or placeholder buttons.

## I. Acceptance Tests

At minimum:
- Valid and invalid TIPA file validation.
- Checksum generation and verification.
- Package metadata safely parsed.
- Compatibility matrix correctly blocks unknown/incompatible devices.
- TrollStore adapter only runs when the exact environment is verified.
- Jailbreak-only device without verified TIPA installer is blocked.
- Bulk preflight reports every target device.
- Per-device authorization and device assignment enforced.
- Concurrency and duplicate-job prevention.
- Disconnect during installation yields UNKNOWN when outcome is uncertain.
- Retry behavior follows adapter idempotency rules.
- Job history survives application restart.
- Secrets are absent from logs.
- No unsupported API or mock install result is used.

## J. Audit and Release Gate

TIPA management and bulk installation are not considered ready until Audit verifies:
- Actual TIPA format and metadata inspection approach.
- Exact TrollStore versions and supported iOS ranges from reliable documentation.
- Whether each target device has TrollStore, including jailbroken devices.
- A real, documented, authenticated installation interface for each supported environment.
- A test device for each environment.
- Reliable success verification and failure behavior.

If any critical item is unverified, build the package-library UI and non-invasive metadata features only if safe, but keep installation actions disabled and report BLOCKED. Do not substitute a fake adapter.


---

# PRODUCT DIRECTION OVERRIDE – OWN iOS TIPA CLIENT + OWN ACTIVATOR
**This section corrects the earlier TIPA Package Manager addendum. It is the authoritative product direction for the TIPA-related scope.**

## 1. Correct product definition

The goal is NOT merely to upload, store, and remotely install third-party TIPA files.

The goal is to develop an original iOS application distributed as a **TIPA**, with a device-management feature set inspired by the general user experience of XXTouch, while using:
- Our own application code and user interface.
- Our own documented client/server protocol.
- Our own Activator Server, operated and administered by the project owner.
- Our own online and offline license activation and validation flows.
- A backend integrated with the existing Admin/Customer Account and Device Management system where appropriate.

Do not copy XXTouch source code, proprietary protocol, private APIs, branding, assets, or bypass mechanisms. Implement equivalent product concepts only through documented, authorized interfaces and independently designed code.

The earlier Package Library / bulk TIPA installation feature is no longer the primary product objective. Retain it only as an optional future distribution/administration feature if it has a clear need; do not let it replace development of the actual iOS TIPA client.

## 2. Product components

### A. iOS TIPA Client
Build an original iOS client package suitable for the verified installation/distribution method.

The client may include, subject to verified OS and entitlement capabilities:
- Device information and health/status view.
- Device-side task and automation controls.
- Authorized device management actions.
- Secure connection to the owner's Activator Server.
- Activation status, license details, and device binding information.
- Client version, update availability, diagnostics, and support information.
- Clear connection, permission, and activation states.

Create a capability matrix before implementation. Every feature must be tied to a real, supported API, framework, entitlement, or explicitly installed device-side component. Do not promise a capability merely because a comparable tool has it.

### B. Activator Server (owner-managed)
The Activator Server is a first-party backend owned and operated by the project owner. It must not depend on an external XXTouch activation service.

Responsibilities:
- Client authentication and activation.
- License/key issuance and lifecycle management.
- Online activation and periodic validation.
- Offline activation using cryptographically signed license data.
- Device binding and authorized re-binding policy.
- Revocation, expiry, suspension, and renewal.
- Client version and compatibility policy.
- Activation audit trail and security event logging.
- Admin API and Dashboard integration.

Keep the Activator as a clearly separated backend module/service boundary. A separate deployable service is optional and must be chosen after the environment audit; do not force microservices without need.

## 3. License and activation model

Support both activation modes.

### Online activation
- Client connects to the configured owner-managed HTTPS Activator endpoint.
- Server authenticates the activation request and validates the license.
- Server applies license status, expiry, device binding limits, and policy.
- Server returns a short-lived signed activation response or entitlement token.
- Client stores only the minimum protected activation state.
- Client periodically revalidates according to a configurable policy.
- Revoked, expired, suspended, malformed, or invalid licenses must be handled explicitly.
- Use TLS and authenticated requests. Never place a permanent server secret inside the TIPA.

### Offline activation
- Admin issues a signed license file or activation payload from the owner-managed system.
- The payload contains only necessary claims, such as product, license identifier, device binding identifier, permitted features, issue time, expiry (if applicable), and policy version.
- Sign offline licenses with an asymmetric signing scheme. The private signing key stays only on the Activator/admin side, protected outside source control.
- Embed or provision only the public verification key in the client.
- Client verifies signature, product identity, validity period, device binding, and policy locally.
- Provide a controlled export/import workflow for activation request and signed response when a device has no network.
- Define offline validity and revocation limitations clearly. Offline licenses cannot receive immediate revocation updates while disconnected; do not claim otherwise.
- Support key rotation with key identifiers and a documented transition plan.
- Do not use hardcoded shared secrets or reversible obfuscation as license security.

### Device binding and abuse controls
- Define which stable, privacy-respecting device identifiers are actually available and permitted on each supported iOS/jailbreak environment.
- Do not rely on private APIs or restricted identifiers without documented authorization.
- Minimize collected identifiers and disclose their use.
- Support configurable activation count, device transfer/rebind, and admin revocation.
- Protect against replay using nonces, timestamps, request IDs, and server-side idempotency where applicable.
- Do not promise impossible anti-tamper guarantees. Client-side checks can be modified on a compromised device; treat server-side authorization as authoritative for online features.

## 4. Activator administration

Add Admin capabilities:
- Create license/key.
- Set product/plan or feature entitlements.
- Set expiry and activation limits.
- Bind, unbind, or transfer devices under policy.
- Suspend, revoke, restore, or renew a license.
- View activation history and last validation.
- Generate offline signed license artifacts.
- View client version and activation failures.
- Search/filter/export license records subject to permissions.

Customer capabilities, if enabled:
- View own license status and expiry.
- View bound device information.
- Submit an activation request or import an offline license.
- Request a device transfer according to policy.

All operations require backend RBAC, audit events, and tenant/owner isolation.

## 5. Client/server protocol and security

Design a versioned, documented first-party protocol:
- Explicit API versioning.
- TLS for online communication.
- Request authentication and replay protection.
- Signed activation responses.
- Strict schema validation and size limits.
- Rate limiting and abuse monitoring.
- Idempotent activation operations.
- Safe error codes that do not leak secrets.
- No permanent private key or master secret in the TIPA.
- No secrets in logs, crash reports, or Git.
- Secure storage using platform-supported protected storage where available.
- Server-side authorization for every privileged operation.

Do not use, imitate, or reverse-engineer private XXTouch endpoints. Do not bypass Apple security controls, code-signing, entitlements, activation locks, MDM, or account protections. Only implement functionality supported by documented and authorized platform/device interfaces.

## 6. Device functionality and compatibility

The phrase “full device functionality” means the full set of features that can be legitimately and technically supported on the verified target environments; it does not mean unrestricted access to every iOS subsystem.

For every proposed device feature, record:
- Feature description.
- Supported iOS versions and device types.
- Required installation environment (standard iOS, TrollStore, jailbreak, or a separately installed authorized helper).
- Framework/API/entitlement or device-side component.
- Permission and user-consent requirements.
- Known limitations.
- Test evidence.

Maintain separate compatibility profiles for:
- Standard iOS/TrollStore-capable installation, where applicable.
- Jailbreak environments and exact jailbreak types/versions.
- Jailbreak plus TrollStore, if present.

Do not assume that TIPA installation grants jailbreak privileges. Do not assume that TrollStore and jailbreak expose the same capabilities. Do not infer APIs, ports, commands, entitlements, or device support. If a feature requires a privileged helper, specify how it is installed, authenticated, updated, and removed safely.

## 7. Relationship to the existing web platform

Keep the existing project modules:
- Admin and Customer roles.
- Account Management (UID, Password, Cookie, Token).
- Device Management and assignment.
- Live Screen only where the actual device integration supports it.
- Audit history and security.
- Green Professional UI and Vietnamese/English support.

Add a dedicated **Activator / License Management** module to the Admin Dashboard.

The iOS TIPA Client is a separate client application that communicates with the owner-managed backend. Do not treat the web Dashboard itself as the TIPA client.

Keep customer data isolation and device assignment enforcement. License ownership and device-control authorization are distinct permissions; a valid license alone must not grant access to another customer's device or Account data.

## 8. Delivery phases

Add these phases to the existing staged workflow:

- **TIPA Phase A – Feasibility Audit:** identify packaging toolchain, supported iOS/jailbreak/TrollStore combinations, real device capabilities, legal/documented APIs, and test devices.
- **TIPA Phase B – Client Skeleton:** app lifecycle, UI shell, secure configuration, diagnostics, and versioned API client; no unsupported device controls.
- **TIPA Phase C – Activator Backend:** license database, online activation, signed responses, admin controls, audit trail, rate limits.
- **TIPA Phase D – Offline Activation:** asymmetric signing, public-key verification in client, export/import workflow, expiry and key rotation.
- **TIPA Phase E – Device Features:** implement only features verified in the capability matrix, one at a time.
- **TIPA Phase F – Release Hardening:** compatibility tests, security review, upgrade/revocation behavior, offline limitations, and rollback.

The existing web platform phases remain applicable. Sequence and dependencies must be explained in the implementation plan.

## 9. Acceptance criteria

- TIPA client is original project code and builds reproducibly using a verified toolchain.
- Client connects only to the configured owner-managed Activator endpoint.
- Online activation succeeds only for valid licenses and authorized device bindings.
- Expired, revoked, suspended, malformed, replayed, and over-limit activations are rejected.
- Offline activation validates an asymmetric signature without embedding a private key in the client.
- Tampered offline license payloads are rejected.
- Offline expiry and delayed revocation limitations are explicit.
- Key rotation is tested.
- Admin license operations are permission-checked and audited.
- Customer cannot inspect or modify another customer's license or device binding.
- Each device feature has evidence of support on its declared environment.
- Unsupported features are clearly disabled/reported, never simulated.
- No XXTouch private protocol, copied code, unauthorized bypass, or guessed API is used.

## 10. Precedence over earlier TIPA package-manager text

Where earlier text in this document describes a TIPA Package Library, uploading third-party TIPA files, or bulk-installing TIPA packages to devices, interpret that as optional secondary administration only. The primary TIPA objective is now the original iOS TIPA Client plus the owner-managed online/offline Activator described in this addendum. Do not implement the old package manager as a substitute for the client product.


---

# DEPLOYMENT OVERRIDE – LAN-FIRST ACTIVATOR

The first deployment of the TIPA product and its owner-managed Activator MUST be LAN-only.

- Host the Activator API and related services on the same Ubuntu server used by this project, unless the audit finds a concrete technical reason that prevents it.
- The TIPA client must initially connect to the Activator using a configurable private-LAN address or LAN hostname.
- Keep the initial deployment on the existing project LAN boundary and approved port configuration. Do not assume or invent a port; inspect the current project configuration and port usage first.
- Do not expose the Activator to the public internet in this phase.
- Do not configure a public domain, public DNS, Cloudflare Tunnel, reverse proxy exposure, router port forwarding, public TLS endpoint, or external hosting unless the owner explicitly approves a later phase.
- Do not weaken authentication or use plaintext credentials merely because the first deployment is on a LAN. Use authenticated requests and protect secrets. For production-sensitive traffic, assess a suitable TLS approach for the private LAN and document certificate trust requirements for iOS clients.
- Online activation means online reachability to the Activator over the authorized LAN; it does not imply internet access.
- Offline activation remains a separate signed-license workflow and must work without a live connection to the Activator, subject to the documented expiry/revocation limitations.
- Provide a configurable Activator base URL so a future explicitly approved migration to a domain/HTTPS endpoint does not require redesigning the client.
- Keep firewall and router changes out of scope. Do not open ports beyond the existing approved LAN service configuration.

Any future public-internet deployment is a separate phase requiring explicit approval, threat model, TLS/domain plan, firewall review, rate limiting, monitoring, backups, and security review.


---

# EXISTING DEVICE SSH AUDIT – AUTHORIZED READ-ONLY DISCOVERY

The owner has identified `192.168.5.248` as an existing device/system under their administration and has confirmed authorization to access it over SSH.

Before deciding whether the existing TIPA/device stack can be retained while replacing its Activator with the project's own LAN Activator:
- Treat `192.168.5.248` as an audit target only; do not assume its OS, SSH username, root access, filesystem layout, running services, or product version.
- Use SSH only with credentials supplied/managed by the owner. Never ask the owner to paste passwords, private keys, tokens, or license secrets into Git or prompts.
- Begin with read-only system, process, storage, network-listener, package/version, and application-layout inventory.
- Inspect only files and configuration the owner is authorized to access. Redact secrets and personal data from all notes and logs.
- Do not modify, patch, decrypt, re-sign, disable, or bypass third-party licensing, authentication, code-signing, integrity checks, or access controls.
- Determine whether there is an officially supported configuration/API or owner-controlled source code for pointing the client to a different Activator.
- If the owner has the source code and rights to modify it, assess the minimum scoped change needed to configure the project's own Activator endpoint and validate compatibility.
- If the existing system is closed-source or uses an undocumented/private protocol, do not assume endpoint substitution is sufficient. Report the unknowns and recommend an independently implemented client/server interface or authorized vendor documentation.
- Keep the existing system unchanged during audit. Any migration or modification requires a separate approved implementation plan and backup/rollback plan.

The target Activator for the new product remains the Ubuntu project server on the private LAN. The SSH audit target and the Ubuntu Activator host are distinct roles unless verified otherwise.


---

# MANDATORY PRE-BUILD QUALITY GATE – READ, AUDIT, VERIFY, APPROVE

No build, package, install, migration, or implementation may begin until this gate is completed and explicitly approved by the owner.

## Required sequence
1. Pull the latest `main` branch and verify the working tree and commit.
2. Read all three authoritative project prompts completely:
   - `prompts/IPHONE_CONTROL_ACCOUNT_MANAGER_V2.md`
   - `prompts/UI_GREEN_PROFESSIONAL_V2.md`
   - `prompts/PRE_BUILD_AUDIT_CHECKLIST.md`
3. Inspect the actual repository, existing source, configuration, dependencies, tests, scripts, and deployment environment. Do not assume that a prompt description matches the current implementation.
4. Run a requirements traceability review: map every requirement to its source prompt, planned module, evidence, and test/acceptance criterion.
5. Detect conflicts, duplicates, stale instructions, missing decisions, undocumented assumptions, security risks, and scope creep across the three prompts and actual code.
6. Complete the read-only audit of the authorized SSH target `192.168.5.248`, if reachable and access is provided, and separately audit the Ubuntu LAN Activator host. Keep the two roles distinct unless verified otherwise.
7. Verify the TIPA build/signing/packaging toolchain, supported device environments, device feature capability matrix, online/offline activation design, LAN network assumptions, and backup/rollback plan.
8. Produce a Pre-Build Readiness Report with PASS / FAIL / NOT VERIFIED for every gate, evidence, blockers, risks, and exact recommended next steps.
9. Do not silently resolve material ambiguities. Ask the owner only for decisions that cannot be verified from repository, environment, or documented sources.
10. Stop and wait for explicit written owner approval of the readiness report before any build or code modification.

## Mandatory gates
- Prompt completeness and cross-document consistency.
- Existing source/repository integrity and no accidental destructive changes.
- TIPA toolchain, signing, packaging, installation, and target compatibility.
- Device features backed by verified APIs/components on declared environments.
- Owner-managed LAN Activator architecture and endpoint configuration.
- Online activation security and server-side license enforcement.
- Offline asymmetric signature verification, key custody, expiry, and offline revocation limitations.
- SSH audit authorization, read-only boundary, and integration feasibility.
- Admin/Customer RBAC, tenant isolation, and account/device ownership.
- UI-to-backend-to-device capability traceability; no fake controls or data.
- Secrets handling, privacy, logging redaction, backup, recovery, and rollback.
- Tests, acceptance criteria, operational monitoring, and failure handling.

A gate marked FAIL or NOT VERIFIED is not a pass. Any critical gate that is FAIL or NOT VERIFIED blocks build. Do not claim the project is “ready” merely because the prompt files exist or the code compiles.

## Approval boundary
The only allowed work before approval is reading, inventory, static analysis, safe read-only diagnostics, test-plan design, and reporting. Do not edit source files, install packages, run migrations, change services/network/firewall, build or sign a TIPA, or alter the SSH target during this phase.


---

# ACCOUNT MANAGER PATCH – BULK ADD, NINE-FIELD FORMAT, PER-ACCOUNT ACTIONS

This section is the authoritative Account Manager requirement for the next UI/API patch. Preserve existing working business logic and APIs unless the audit proves a change is necessary. Do not perform a broad rewrite.

## 1. Rename and entry point
- Rename the visible action **“Thêm 1 Account”** to **“Thêm Account”**.
- Clicking it opens a bulk-entry dialog/page with a large multiline text area.
- The user pastes one Account record per line.
- The server parses and processes the submitted records. Do not parse only in the browser and do not silently discard malformed rows.
- Keep the existing single-account workflow only if it is required for backward compatibility; the new “Thêm Account” entry point must support bulk input.

## 2. Exact input format
Each non-empty line represents one Account and must contain exactly nine fields, in this exact order, separated by the pipe character:

`UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chu|Trạng Thái`

Field labels and order in the UI:
1. UID
2. PASS
3. COOKIE
4. TOKEN
5. MAIL
6. PASSMAIL
7. GEO
8. Ghi Chú
9. Trạng Thái

Example format only (use clearly fake placeholder values in documentation/tests; never use real credentials):
`uid_demo|pass_demo|cookie_demo|token_demo|mail_demo@example.invalid|mailpass_demo|VN|ghi chú mẫu|Active`

- Treat each newline as a record boundary.
- Trim only surrounding whitespace from each field; preserve meaningful internal spaces in notes and other fields.
- Validate the exact field count. Report the source line number and a clear error for lines with too few or too many fields.
- Define and document how literal pipe characters inside a field are handled. Until an escaping convention is approved and implemented, reject such values with a clear validation error rather than guessing.
- Do not treat blank lines as Accounts.
- Do not silently reorder, truncate, or merge fields.
- The server is authoritative for parsing, validation, persistence, and result reporting.

## 3. Import processing and result feedback
- Submit the pasted text to a dedicated or existing documented server endpoint, after auditing current API conventions.
- Do not invent an endpoint name or alter an existing API contract without documenting the required compatibility plan.
- Validate each row server-side: required fields, field count, length limits, duplicate UID policy, and allowed Status values.
- Preserve existing duplicate-handling behavior if one exists; otherwise report duplicates and request/define a policy before destructive replacement.
- Use a safe transaction/batch strategy. A malformed row must not cause silent partial corruption.
- Return a per-line result: imported, duplicate/skipped, or rejected with reason.
- Show totals: total lines, successful imports, duplicates/skipped, and errors.
- Make retries safe/idempotent so resubmitting after a timeout does not accidentally create duplicate records.
- Never echo PASS, COOKIE, TOKEN, or PASSMAIL back in error messages or logs.

## 4. Account list and field labels
- Display the nine fields with the exact labels above, in a readable table or responsive card layout.
- Keep UID as the primary visible identifier.
- Long COOKIE/TOKEN/PASS/PASSMAIL values must not break the layout; use masked display by default.
- Keep sensitive values available only through explicit authorized reveal/copy actions.
- Add a per-Account action area. Actions must be implemented individually and permission-checked, not decorative.
- At minimum, support the existing authorized actions plus per-field copy controls for the nine fields where the user's role is allowed to access them. Copy must copy only the selected field, never the entire credential row by accident.
- Include clearly named actions such as View/Edit, Copy UID, Copy PASS, Copy COOKIE, Copy TOKEN, Copy MAIL, Copy PASSMAIL, Copy GEO, Copy Ghi Chú, Copy Trạng Thái, and Delete where those actions are supported by the existing authorization model.
- Confirm destructive deletion and record it in the audit log.
- Do not expose another customer's Accounts. Enforce tenant/owner isolation on the server for every list, read, edit, copy-data retrieval, and delete request.

## 5. Security and privacy
These fields contain credentials and session secrets. Treat PASS, COOKIE, TOKEN, and PASSMAIL as highly sensitive.
- Encrypt sensitive fields at rest using an established, maintained cryptographic implementation and keys stored outside Git.
- Use TLS when credentials are transmitted; LAN-only deployment does not justify plaintext credential transport.
- Never log raw Account rows, passwords, cookies, tokens, mail passwords, or request bodies containing them.
- Mask secrets by default in UI and API responses. Reveal/copy requires explicit authorization and must be scoped to the selected Account/field.
- Apply RBAC, customer ownership checks, CSRF protection where applicable, rate limits, and audit events without recording secret values.
- Do not put sample credentials, production data, tokens, cookies, or passwords in prompts, tests, screenshots, seed data, Git, or chat.

## 6. Backward compatibility and patch boundaries
- Audit the existing Account schema, database, API routes, import/export format, UI components, and tests before editing.
- Determine whether the nine fields already exist and map them to existing storage safely.
- Use additive migrations only when necessary, with backup and rollback plan.
- Preserve existing Account records and existing API behavior. Do not rename database columns or remove old fields without an approved migration.
- Do not change unrelated TIPA, Activator, Device Manager, Live Screen, authentication, or server behavior.
- No fake buttons, mock data, or client-only import success.

## 7. Acceptance criteria
- Button label reads “Thêm Account”.
- Bulk paste accepts one nine-field record per line.
- Server performs authoritative parsing and validation.
- Each valid row is saved exactly once according to the documented duplicate policy.
- Invalid lines are identified by line number without exposing secrets.
- Account list shows the nine exact field labels.
- Per-Account actions operate only on the selected Account and selected field.
- Customer can access only their own Accounts; Admin access follows existing RBAC.
- Sensitive fields are masked by default and never written to logs.
- Existing records and existing supported APIs continue to work.
- Automated tests cover valid rows, blank lines, malformed field counts, duplicate rows, special characters, unauthorized access, secret masking, per-field copy, and deletion confirmation.
