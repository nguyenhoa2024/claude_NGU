# PROMPT UI – IPHONE MANAGER
## VERSION 2 – COMPLETE UI SPEC
## GREEN PROFESSIONAL · VI / EN · LIGHT / DARK · RESPONSIVE

## 1. Mục tiêu

Xây dựng giao diện thực tế cho hệ thống **iPhone Manager – Device Control & Account Manager**, lấy **Mẫu 09 – Green Professional** đã được người dùng chọn làm chuẩn thiết kế xuyên suốt.

Đây là yêu cầu triển khai UI thực tế, không phải bản demo hoặc hình minh họa.

Yêu cầu bắt buộc:
- Hiện đại, chuyên nghiệp, cao cấp, dễ sử dụng.
- Toàn bộ giao diện hỗ trợ tiếng Việt và tiếng Anh.
- Toàn bộ giao diện hỗ trợ Light Mode và Dark Mode.
- Responsive hoàn chỉnh trên PC, Laptop, Tablet và Phone.
- Đồng bộ trải nghiệm giữa Admin và Customer.
- Không làm thay đổi logic backend, API hoặc chức năng hiện có nếu không cần thiết.

## 2. Nghiên cứu mẫu giao diện trên GitHub

Trước khi code:
1. Kiểm tra repository hiện tại, cấu trúc dự án, framework, thư viện và các component đang sử dụng.
2. Kiểm tra những repository, đường dẫn GitHub và mẫu UI đã được chia sẻ trong dự án.
3. Nghiên cứu các mẫu Admin Dashboard, Device Management, Live Screen, Account Management và Responsive Dashboard.
4. Phân tích cách tổ chức layout, sidebar, header, card, bảng dữ liệu, biểu đồ, modal, form và responsive.
5. Chọn lọc những thành phần thiết kế tốt để áp dụng, nhưng phải giữ bản sắc Green Professional và thống nhất Design System.

Ưu tiên tham khảo:
- Modern SaaS Admin Dashboard.
- Ant Design Pro.
- Enterprise Device Management.
- Green Professional Dashboard.
- Các UI quản lý thiết bị và dữ liệu có khả năng mở rộng.

Không sao chép mù quáng hoặc đưa nguyên mã nguồn không rõ giấy phép vào dự án. Tuân thủ giấy phép của repository tham khảo. Nếu không truy cập được repository được chia sẻ, báo rõ repository nào không truy cập được; không được giả định đã nghiên cứu.

## 3. Design System – Green Professional

### Bảng màu

- Primary: `#16A34A`
- Primary Hover: `#15803D`
- Primary Light: `#DCFCE7`
- Success: `#16A34A`
- Warning: `#F59E0B`
- Danger: `#DC2626`
- Info: `#2563EB`
- Light Background: `#F8FAFC`
- Light Surface: `#FFFFFF`
- Light Text: `#111827`
- Dark Background: `#0B1220`
- Dark Surface: `#111827`
- Dark Sidebar: `#0F172A`

Không sử dụng màu xanh lá quá nhiều gây rối mắt. Chỉ dùng màu chủ đạo cho điểm nhấn, trạng thái, nút hành động và thành phần quan trọng. Đảm bảo tương phản chữ/nền tốt trong cả hai theme.

### Typography và icon

- Ưu tiên Inter hoặc font tương đương hỗ trợ đầy đủ tiếng Việt.
- Chữ rõ nét, phân cấp tiêu đề/nội dung/metadata rõ ràng.
- Dấu tiếng Việt phải hiển thị chính xác; không để chữ tràn, chồng lấn hoặc bị cắt.
- Dùng SVG hoặc icon vector sắc nét, nhất quán; không dùng emoji làm icon hệ thống.
- Không kéo giãn hình ảnh hoặc màn hình iPhone.

### Component dùng chung

Xây dựng component thống nhất cho Sidebar, Header, Dashboard Cards, Data Tables, Search, Filter, Dropdown, Modal, Drawer, Tabs, Pagination, Form, Toast, Empty State, Loading Skeleton, Confirmation Dialog, Status Badge và Tooltip.

Tất cả component phải tuân theo Design Tokens và hỗ trợ cả hai theme, hai ngôn ngữ.

## 4. Light Mode và Dark Mode

**Light Mode**
- Nền trắng hoặc xám rất nhạt.
- Card trắng, đường viền nhẹ.
- Chữ đen/xám đậm.
- Màu xanh lá làm điểm nhấn.

**Dark Mode**
- Nền xanh đen hoặc xám đen.
- Card tối hơn nền hoặc phân lớp bằng sắc độ.
- Chữ trắng/xám sáng.
- Màu xanh lá giữ nhận diện thương hiệu.
- Tránh nền đen tuyệt đối trên toàn bộ giao diện.

Yêu cầu:
- Có nút chuyển theme ở Header.
- Ghi nhớ lựa chọn của người dùng.
- Chuyển theme không nhấp nháy, không tải lại toàn bộ trang.
- Tất cả trang, bảng, biểu đồ, modal, dropdown, form và trạng thái đều phải hỗ trợ hai theme.
- Kiểm tra độ tương phản ở cả Light và Dark Mode.

## 5. Song ngữ Việt Nam / English

Toàn bộ sản phẩm phải hỗ trợ hai ngôn ngữ.

Ví dụ:
- Dashboard ↔ Tổng quan
- Device Management ↔ Quản lý thiết bị
- Live Screen ↔ Màn hình trực tiếp
- Account Management ↔ Quản lý Account
- User Management ↔ Quản lý người dùng
- Settings ↔ Cài đặt

Yêu cầu:
- Có bộ chuyển ngôn ngữ VI / EN trên Header.
- Dịch toàn bộ Sidebar, Header, Dashboard, Button, Table, Form, Modal, Notification, Tooltip, Error Message, Empty State, Loading và Validation.
- Không để sót chuỗi tiếng Anh trong chế độ tiếng Việt hoặc ngược lại.
- Sử dụng hệ thống i18n tập trung; không viết nội dung dịch rải rác trong component.
- Không dịch dữ liệu do người dùng nhập.
- Ghi nhớ ngôn ngữ đã chọn.
- Đổi ngôn ngữ không cần tải lại toàn bộ trang.
- Có fallback rõ ràng khi thiếu translation key; kiểm tra để không còn key bị thiếu trước khi bàn giao.

## 6. Responsive – PC / Laptop / Tablet / Phone

Thiết kế Desktop-first nhưng phải tối ưu trên mọi kích thước.

**PC**
- Sidebar cố định hoặc thu gọn được.
- Dashboard nhiều cột, tận dụng không gian.
- Bảng dữ liệu hiển thị đầy đủ khi đủ chiều rộng.
- Live Screen hỗ trợ Grid View nhiều thiết bị.

**Laptop**
- Tự điều chỉnh số cột.
- Sidebar có thể thu gọn.
- Không để bảng hoặc biểu đồ tràn khung.

**Tablet**
- Sidebar chuyển sang dạng thu gọn hoặc Drawer.
- Card tự sắp xếp lại.
- Bảng có vùng cuộn ngang riêng khi cần.

**Phone**
- Sidebar chuyển thành Mobile Drawer.
- Header gọn.
- Dashboard dùng một hoặc hai cột tùy chiều rộng.
- Bảng dữ liệu chuyển sang cách trình bày phù hợp màn hình nhỏ hoặc cuộn ngang trong vùng riêng.
- Nút đủ lớn để thao tác bằng cảm ứng.
- Form và Modal tối ưu chiều rộng.
- Live Screen giữ đúng tỷ lệ màn hình thiết bị.
- Không xuất hiện cuộn ngang toàn trang.

Breakpoint tham khảo:
- Mobile: dưới 640px.
- Tablet: 640–1023px.
- Laptop: 1024–1439px.
- Desktop: từ 1440px.

Không phụ thuộc cứng vào breakpoint nếu nội dung thực tế cần điều chỉnh linh hoạt.

## 7. Cấu trúc giao diện Admin

Thiết kế đầy đủ các trang:
1. Dashboard.
2. Device Management.
3. Device Detail.
4. Live Screen – Grid View.
5. Live Screen – Single View.
6. Account Management.
7. Account Detail.
8. User Management.
9. Permission Management.
10. Import / Export.
11. Trash Bin.
12. Activity Logs.
13. API Documentation.
14. Settings.
15. Profile.
16. Login.

Dashboard cần có:
- Tổng số thiết bị.
- Thiết bị Online.
- Thiết bị Offline.
- Tổng Account.
- Biểu đồ hoạt động thiết bị.
- Biểu đồ phân bổ Account.
- Danh sách thiết bị mới nhất.
- Hoạt động gần đây.
- Trạng thái hệ thống.

Các chỉ số phải lấy từ dữ liệu backend thực tế nếu API đã có. Nếu chưa có, hiển thị trạng thái chưa kết nối hoặc dữ liệu mẫu được đánh dấu rõ trong môi trường demo; không giả mạo dữ liệu thật.

## 8. Giao diện Customer

Customer chỉ được quản lý dữ liệu thuộc tài khoản của chính mình.

Menu:
1. Dashboard.
2. Danh sách Account.
3. Profile.

Trang Danh sách Account:
- UID.
- Password.
- Cookie.
- Token.
- Trạng thái.
- Thời gian tạo.
- Tìm kiếm và lọc.
- Thêm Account.
- Xóa Account.
- Xác nhận trước khi xóa.

Không hiển thị dữ liệu Account của Customer khác. Phân quyền phải được backend xác thực; ẩn menu ở frontend không được xem là biện pháp bảo mật.

Giao diện Customer đồng bộ phong cách với Admin nhưng đơn giản và dễ sử dụng hơn.

## 9. Chuẩn hóa bảng dữ liệu

Mọi bảng cần:
- Tiêu đề cột rõ ràng, căn chỉnh nhất quán.
- Khoảng cách dòng hợp lý, dễ đọc.
- Tìm kiếm, lọc và sắp xếp khi chức năng tương ứng được hỗ trợ.
- Pagination.
- Checkbox chọn nhiều dòng khi phù hợp.
- Action Menu.
- Status Badge.
- Responsive trên điện thoại.
- Xử lý nội dung dài bằng wrap, truncate hoặc xem chi tiết; không làm vỡ layout.
- Empty State khi chưa có dữ liệu.
- Loading và Error State rõ ràng.

## 10. Live Screen

Đây là khu vực quan trọng của sản phẩm.

### Grid View
- Hiển thị nhiều iPhone dạng lưới.
- Kích thước card nhất quán, tự điều chỉnh theo không gian.
- Giữ đúng tỷ lệ màn hình iPhone.
- Có tên thiết bị và trạng thái Online/Offline.
- Hỗ trợ chọn nhiều thiết bị nếu logic hiện tại cho phép.
- Không tự thu nhỏ thiết bị đến mức không thể quan sát.
- Khi có nhiều thiết bị, sử dụng vùng cuộn độc lập.
- Không làm co méo hoặc thay đổi tỷ lệ nội dung stream.

### Single View
- Một thiết bị hiển thị lớn, rõ nét.
- Giữ đúng tỷ lệ màn hình.
- Khu vực thao tác riêng.
- Thông tin thiết bị và trạng thái kết nối.
- Các nút điều khiển được bố trí khoa học.

Không tự ý thay đổi giao thức, adapter hoặc logic điều khiển thiết bị đang có.

## 11. Hiệu năng và độ sắc nét

- Hạn chế hiệu ứng chuyển động không cần thiết.
- Không lạm dụng gradient, blur hoặc glass effect.
- Không dùng animation gây giật.
- Tránh render lại toàn bộ Dashboard khi chỉ một thành phần thay đổi.
- Tối ưu bảng dữ liệu lớn và danh sách thiết bị.
- Tối ưu ảnh, icon, font và tài nguyên tĩnh.
- Dùng SVG/vector hoặc tài nguyên có độ phân giải phù hợp.
- Không để layout nhảy khi tải dữ liệu.
- Không để font vỡ hoặc thiếu ký tự tiếng Việt.
- Hạn chế thư viện UI trùng chức năng.
- Giải phóng listener, timer, subscription và stream khi component unmount.
- Không tạo memory leak trong Live Screen hoặc khi chuyển trang liên tục.

Giao diện phải sắc nét trên màn hình độ phân giải cao lẫn laptop thông thường.

## 12. Quy tắc triển khai

Trước khi code:
- Đọc tài liệu kiến trúc dự án và prompt kiến trúc hiện có.
- Kiểm tra framework, thư viện và cấu trúc component.
- Kiểm tra các trang và chức năng đang hoạt động.
- Lập danh sách phần cần xây dựng/chỉnh sửa.
- Đối chiếu UI tham khảo với cấu trúc thực tế của dự án.

Trong khi code:
- Tái sử dụng component.
- Tách Design Tokens.
- Tách locale VI/EN.
- Tách theme Light/Dark.
- Không tạo component trùng lặp.
- Không xóa chức năng đang hoạt động.
- Không thay đổi API/backend nếu không cần thiết.
- Không sửa các logic server quan trọng chỉ vì yêu cầu UI.
- Không tạo nút giả hoặc chức năng chỉ có hình thức.
- Không hardcode dữ liệu demo vào production.

Nếu backend chưa hỗ trợ một chức năng, ghi nhận rõ là chưa được tích hợp; không tạo tương tác giả để đánh lừa người dùng.

## 13. Kiểm thử trước khi hoàn thành

Kiểm tra:
- Admin trên PC, Laptop, Tablet và Phone.
- Customer trên PC, Laptop, Tablet và Phone.
- Light Mode và Dark Mode.
- Tiếng Việt và English.
- Sidebar desktop và Mobile Drawer.
- Bảng Account, tìm kiếm, lọc và pagination.
- Live Screen Grid và Single View.
- Modal, Drawer và Form.
- Loading, Error và Empty State.
- Độ tương phản, overflow, font và khả năng thao tác cảm ứng.

Chạy Build, Type Check, Lint và các bài test phù hợp với dự án. Chụp ảnh giao diện thực tế sau khi build để đối chiếu với Mẫu 09.

Không tuyên bố hoàn thành nếu còn lỗi responsive, lỗi hiển thị, lỗi chuyển ngôn ngữ, lỗi theme hoặc lỗi chức năng.

## 14. Kết quả bàn giao

1. Design System Green Professional.
2. Admin UI hoàn chỉnh.
3. Customer UI hoàn chỉnh.
4. Light/Dark Mode.
5. Tiếng Việt/English.
6. Responsive PC/Laptop/Tablet/Phone.
7. Bộ component dùng chung.
8. Ảnh chụp giao diện thực tế.
9. Báo cáo Build và Test.
10. Danh sách file đã tạo và chỉnh sửa.
11. Các giới hạn hoặc chức năng chưa tích hợp được ghi rõ.

## Yêu cầu cuối cùng

Mẫu 09 – Green Professional là chuẩn thiết kế bắt buộc xuyên suốt toàn bộ hệ thống. Ưu tiên giao diện sạch, sắc nét, chuyên nghiệp, dễ quản trị, dễ mở rộng và sử dụng tốt trên mọi thiết bị.

Không tự ý thay đổi phong cách đã được duyệt. Không cập nhật Git hoặc ghi đè tài liệu prompt hiện có ngoài phạm vi được giao nếu chưa có yêu cầu cho phép.


---

# PHẦN BỔ SUNG – UI SPEC HOÀN CHỈNH

## 15. Nguyên tắc thiết kế sản phẩm

Mẫu 09 Green Professional là chuẩn duy nhất. Không tự ý chuyển sang cyber/neon/glass hoặc đổi màu thương hiệu. Có thể tham khảo cấu trúc component của các dự án GitHub, nhưng phải tuân thủ giấy phép và không làm mất nhận diện đã duyệt.

Ưu tiên hai loại layout:
- Admin: sidebar đầy đủ, có nhóm menu, thu gọn được; header có breadcrumb, global search khi phù hợp, thông báo, VI/EN, theme, profile.
- Customer: layout đơn giản, chỉ hiện chức năng Customer được phép sử dụng.

Không tạo trang riêng cho mọi tiện ích nhỏ. Ưu tiên tab, drawer hoặc modal trong trang chính để tránh sidebar dài.

## 16. Sitemap UI cuối cùng

### Admin
1. Dashboard.
2. Device Management.
   - Device List.
   - Device Groups.
   - Device Detail.
   - Assignment.
3. Live Screen.
   - Grid View.
   - Single View.
4. Account Management.
   - Account List.
   - Account Detail.
   - Import / Export.
   - Trash.
5. User Management.
   - User List.
   - User Detail.
   - Roles & Permissions.
6. Activity & Audit Logs.
7. Settings.
   - General.
   - Security / Sessions.
   - System Status.
   - Backup & Restore chỉ khi chức năng đã được triển khai.

### Customer
1. Dashboard.
2. My Devices (chỉ khi được cấp thiết bị).
3. My Accounts.
4. Profile.

Không thêm Notification Center, Error Center, API Docs hoặc Monitoring thành menu độc lập nếu chưa có nghiệp vụ và dữ liệu thật. Thông báo có thể dùng header dropdown; lỗi dùng toast/error state; API docs chỉ xuất hiện khi có API được công bố.

## 17. Dashboard UI

Admin Dashboard:
- KPI cards: Users, Accounts, Total Devices, Online, Offline, Busy/Error.
- Device status chart.
- Recent device events.
- Recent account activity.
- Recent admin activity.
- System status summary chỉ khi backend có dữ liệu.

Customer Dashboard:
- My Accounts count.
- My Devices count nếu có.
- Account mới thêm gần đây.
- Trạng thái thiết bị được cấp.
- Hành động nhanh: Add Account, View Accounts.

Không dùng chart trang trí. Biểu đồ phải có dữ liệu, empty state và label/tooltip rõ ràng. Không hiển thị phần trăm tăng trưởng nếu không có mốc so sánh hợp lệ.

## 18. Device UI chi tiết

Device List:
- Search Device ID/name.
- Filter Status, Group, Model, Assigned Customer.
- Cột: Device, Model/iOS, IP (nếu cần), Status, Group, Assigned User, Last Seen, Actions.
- Bulk selection chỉ cho các action an toàn.
- Status badge phải có text, không chỉ dùng màu.
- Không hiển thị số liệu cảm biến nếu adapter không cung cấp.

Device Detail:
- Overview: thông tin cơ bản và trạng thái.
- Connection: endpoint/connection state, không lộ secret.
- Assignment: Customer được cấp quyền.
- Events: lịch sử online/offline/error.
- Live Screen: mở stream nếu được phép.

Device Groups:
- Tạo/sửa/xóa nhóm.
- Gán/bỏ gán thiết bị.
- Hiển thị số lượng thiết bị và trạng thái tổng hợp.
- Xác nhận khi xóa nhóm có thiết bị.

Assignment Drawer:
- Tìm Customer.
- Chọn một hoặc nhiều thiết bị theo quyền.
- Xem quyền đang cấp.
- Xác nhận cấp/thu hồi.
- Cảnh báo nếu thu hồi đang ảnh hưởng phiên điều khiển.

## 19. Live Screen UI chi tiết

Grid:
- Chọn nhóm, trạng thái và mật độ lưới.
- Card thiết bị có preview, tên, ID rút gọn, status và nút mở.
- Không tự động bật nhiều stream nặng cùng lúc.
- Có giới hạn số preview đồng thời; thể hiện rõ thiết bị chưa stream.
- Có loading/error/offline/reconnecting state riêng.
- Cuộn vùng danh sách độc lập; header/filter không bị trôi nếu UX cần.

Single:
- Khu vực màn hình ở trung tâm, giữ tỷ lệ gốc.
- Panel thông tin thiết bị.
- Toolbar chỉ có control đã được adapter xác minh.
- Trạng thái stream và người đang điều khiển.
- Quality/FPS selector chỉ hiện nếu transport hỗ trợ.
- Cảnh báo khi người khác đang giữ quyền điều khiển.
- Nút dừng phiên/thoát rõ ràng.
- Trên phone, màn hình thiết bị ưu tiên diện tích; toolbar chuyển thành hàng nút cuộn hoặc menu.

Không vẽ các nút giả như Home/Back/Swipe nếu chưa có API thật.

## 20. Account UI chi tiết

Account List:
- Search UID, filter status/date.
- Cột mặc định: UID, Status, Note, Created, Updated, Actions.
- Password/Cookie/Token ẩn mặc định; không đặt secrets ở cột hiển thị mặc định.
- Reveal/copy từng trường chỉ khi có permission; hiển thị cảnh báo và ghi audit.
- Pagination server-side.
- Bulk selection: delete, export theo quyền.
- Trên mobile chuyển sang card list hoặc detail drawer; không ép bảng desktop thu nhỏ.

Add/Edit Account:
- Form đơn với UID, Password, Cookie, Token, Note.
- Bulk input dạng textarea với format UID|PASS|COOKIE|TOKEN.
- Preview trước khi import: total, valid, duplicate, invalid; hiển thị số dòng và lỗi.
- Không tự ghi đè duplicate.
- Confirm dialog trước khi lưu bulk.
- Hiển thị kết quả thành công/thất bại theo từng dòng.

Trash:
- UID, người xóa, thời gian xóa, Restore.
- Permanent delete chỉ hiển thị nếu user có permission.
- Xác nhận mạnh trước khi xóa vĩnh viễn.

## 21. User và Permission UI

User List:
- Tên/username, role, status, created date, last login, actions.
- Filter role/status và search.
- User Detail: thông tin cơ bản, trạng thái, session, thiết bị được cấp.
- Không hiển thị password/hash.

Role & Permission Matrix:
- Nhóm quyền theo Users, Devices, Live Screen, Accounts, Secrets, Import/Export, Logs, Settings.
- Checkbox hoặc switch có nhãn rõ ràng.
- Hiển thị role system mặc định không thể xóa.
- Cảnh báo khi thay đổi quyền Admin/Super Admin.
- Không cho tự cấp quyền vượt quyền hiện tại.

## 22. Activity, Audit và Settings

Activity & Audit Logs:
- Filter actor, action, resource, date range, result.
- Hiển thị timestamp, người thực hiện, hành động, đối tượng, kết quả, request ID.
- Không render password, cookie, token hoặc secret trong log.
- Chi tiết log dùng drawer; không cần trang riêng nếu bảng đủ.

Settings:
- General: tên sản phẩm, locale mặc định, timezone.
- Security: session timeout, policy hiển thị secrets, session revoke.
- System Status: API/database/worker/XXTouch status chỉ khi có health source.
- Backup & Restore chỉ hiển thị khi đã triển khai và có quyền.
- Không cho chỉnh port/server/network từ Customer.

## 23. Component, states và tương tác

Mỗi component cần đủ states:
- Default, Hover, Focus, Active, Selected, Disabled, Loading, Error.
- Form: pristine, validating, invalid, submitting, success.
- Data: loading, empty, populated, partial error, permission denied.
- Realtime: connecting, connected, reconnecting, disconnected.

Tương tác:
- Mọi button phải có hành động thực tế.
- Destructive action phải có confirm dialog.
- Bulk action phải hiển thị số lượng mục đã chọn.
- Toast không thay thế lỗi validation trong form.
- Search debounce, hủy request cũ và không ghi đè kết quả mới bằng response cũ.
- Modal/Drawer quản lý focus, Escape và scroll lock.
- Không dùng hover làm cách duy nhất để truy cập action trên mobile.

## 24. Responsive và khả năng tiếp cận

- Kiểm thử tối thiểu ở 360px, 390px, 768px, 1024px, 1366px và 1920px.
- Không overflow ngang toàn trang.
- Bảng có scroll container riêng hoặc card layout trên mobile.
- Sidebar mobile dùng drawer có focus management.
- Touch target khuyến nghị tối thiểu khoảng 44×44 CSS px.
- Có focus-visible, keyboard navigation, label cho form và aria-label cho icon-only controls.
- Không chỉ dùng màu để phân biệt status; luôn có text/icon hỗ trợ.
- Tôn trọng reduced motion.
- Kiểm tra contrast theo WCAG 2.2 AA ở các thành phần quan trọng.

## 25. Visual QA và tiêu chí nghiệm thu

Trước khi báo hoàn thành:
- Chụp ảnh mỗi trang chính ở Light và Dark.
- Chụp Admin và Customer trên desktop/mobile.
- Kiểm tra VI và EN không bị vỡ layout do độ dài chữ khác nhau.
- Kiểm tra font tiếng Việt, dấu, số, ngày giờ.
- Kiểm tra sidebar, header, modal, drawer, dropdown và table không bị chồng lấn.
- So sánh ảnh thực tế với Mẫu 09.
- Chạy keyboard-only smoke test và kiểm tra contrast.
- Ghi lại các trang chưa có backend; không gắn nhãn “hoàn thành” nếu chỉ có UI tĩnh.

## 26. Quy tắc scope UI

Không thiết kế trước các module không nằm trong scope đã duyệt. Không thêm billing, payment, subscription, CRM, chat, analytics phức tạp hoặc nhiều cấp organization. Không tạo menu rỗng, button giả, biểu đồ giả hoặc mock data trong production. Mọi module UI phải ánh xạ tới một use case, permission và nguồn dữ liệu cụ thể.


---

# ADDENDUM – TIPA PACKAGE MANAGER UI

Preserve all existing Green Professional design, navigation, responsive, localization, accessibility, and no-fake-data requirements.

## Admin navigation

Add **Quản lý TIPA / Package Manager** as an Admin-only module.

### Package Library
- Table/grid with package name, version, bundle ID, size, checksum status, upload date, and available compatibility metadata.
- Upload TIPA action with file validation and upload progress.
- Search, filters, sort, version history, package details, and archive/delete controls subject to permissions.
- Empty, loading, upload error, invalid file, checksum mismatch, and permission-denied states.

### Bulk Install Wizard
Step 1: Select package and version.  
Step 2: Select target devices or device group.  
Step 3: Run compatibility preflight.  
Step 4: Show a device-by-device review:
- Compatible
- Incompatible
- Needs review
- Offline
- Not verified

Step 5: Explicit confirmation with package identity, checksum, target count, and excluded devices.  
Step 6: Show installation job progress and per-device results.

### Installation Jobs
- Job list with creator, package/version, target count, start time, and overall status.
- Job detail with one row per device.
- States: Queued, Preflight, Installing, Verifying, Success, Failed, Skipped, Cancelled, Unknown.
- Display actual error details in a safe, redacted form.
- Retry only when the backend confirms retry is safe.
- Do not show success until installation is verified.

### Device Detail
Show only verified facts:
- iOS version/model when available.
- Jailbreak status/type when verified.
- TrollStore presence/version when verified.
- Supported installation adapter and compatibility result.
- Last compatibility check time.

Do not invent a TrollStore status or infer that a jailbreak device can install TIPA.

## Customer UI
Do not expose Package Manager or installation controls to Customers by default. Only add customer package access if a separate permission is explicitly approved and implemented server-side.

## Visual behavior
- Use compact, readable status labels and progress indicators.
- Distinguish unknown from failed and offline.
- Show compatibility reasons, not just colored badges.
- Keep bulk actions disabled until preflight completes and all selected targets are eligible.
- Provide confirmation before starting installation.
- Never use mock progress, fake success, fabricated compatibility, or inert buttons.
- All strings must be available in Vietnamese and English.
- Ensure responsive operation on desktop, tablet, and phone.


---

# PRODUCT UI OVERRIDE – ORIGINAL TIPA CLIENT + OWNER ACTIVATOR

This addendum corrects the earlier Package Manager UI direction. Preserve the Green Professional visual system, responsive behavior, VI/EN, Light/Dark themes, accessibility, and all existing web Admin/Customer pages.

## 1. Admin Dashboard – Activator / License Management

Add an Admin-only navigation section **Activator / Quản lý kích hoạt**.

### License overview
- Total licenses.
- Active, expired, suspended, revoked licenses.
- Online activations and offline license issuance counts.
- Recent activation failures.
- Client version distribution, only from real telemetry.

### License list
Columns:
- License/key identifier (mask sensitive portions).
- Customer/owner.
- Product/plan or entitlement set.
- Status.
- Expiry.
- Activation usage / allowed device count.
- Last online validation.
- Actions permitted by role.

Actions:
- Create license.
- Edit allowed policy fields.
- Renew/extend.
- Suspend/resume.
- Revoke.
- View activation history.
- Manage bound devices.
- Generate offline signed license.
- Export reports subject to permission.

### License detail
Tabs:
- Overview.
- Bound devices.
- Activation history.
- Offline license artifacts.
- Entitlements/features.
- Audit events.

Never display private signing keys or permanent server secrets.

## 2. Online activation operations
- Show actual activation events and server results.
- Distinguish pending, successful, rejected, expired, revoked, rate-limited, and error states.
- Show safe error codes and timestamps.
- Do not expose raw tokens or sensitive device identifiers.

## 3. Offline activation workflow
Provide a guided workflow:
1. Select license and policy.
2. Review device-binding claims available from a legitimate client-generated request.
3. Generate signed offline license on the server/admin side.
4. Download the signed artifact.
5. Client imports and verifies it locally.
6. Display the result only when the client reports verified activation.

Clearly explain that offline revocation cannot take effect immediately while the device remains disconnected.

## 4. Customer Dashboard
Add a **My License / Giấy phép của tôi** page only for the Customer's own license:
- License status and expiry.
- Bound device list with privacy-safe identifiers.
- Activation instructions.
- Offline activation request/import workflow.
- Client version and compatibility notice.

Do not expose license administration, other customers, server settings, or signing operations to Customers.

## 5. TIPA Client UI (separate iOS application)

The iOS client is not the web Admin Dashboard. Its interface should use a consistent Green Professional visual language adapted to iPhone:
- Home/status screen.
- Activation screen (online and offline).
- License and bound-device details.
- Device capability/status dashboard.
- Feature/task screens only for verified implemented capabilities.
- Connection diagnostics.
- App version/update information.
- Help and privacy information.

Show explicit states: Not Activated, Activating, Active, Expired, Revoked, Offline, Needs Revalidation, Unsupported Environment, and Error.

Never show a control that has no implemented and verified backend/device capability.

## 6. Previous Package Manager UI
The earlier TIPA Package Library and bulk installer is secondary/optional. Do not make it the main TIPA product UI. Retain only if separately justified as an Admin distribution tool; keep it distinct from Activator and from the actual iOS TIPA Client.

All UI must remain bilingual, responsive, accessible, and backed by real data. No mock license statuses, fake activations, fake telemetry, fake install progress, or placeholder actions.


---

# DEPLOYMENT UI OVERRIDE – LAN-FIRST ACTIVATOR

The initial product UI and workflows must assume a private LAN deployment.

- Admin settings must show the configured LAN Activator address and connection status.
- TIPA client activation screen must support a configurable LAN server address/hostname and clearly show whether the server is reachable.
- Distinguish “Server unreachable on LAN” from “License invalid”, “Expired”, “Revoked”, and “Offline license”.
- Do not display public-domain setup, internet-access onboarding, tunnel setup, router port-forwarding, or public hosting controls in the initial release.
- Do not hardcode a guessed IP address, hostname, or port in screenshots, prompts, seed data, or code.
- Show the actual configured endpoint only to authorized administrators; mask sensitive configuration where appropriate.
- Offline activation must remain available when the client cannot reach the LAN Activator.
- Preserve a future migration path to a domain/HTTPS endpoint through configuration, but do not expose or enable that deployment mode until explicitly approved.
- Never present a simulated LAN connection or fake activation status.


---

# EXISTING DEVICE / ACTIVATOR DISCOVERY STATUS UI

If the audit dashboard includes progress/status for the authorized SSH discovery of `192.168.5.248`, show only factual read-only audit states:
- Not checked.
- SSH unavailable / access denied.
- Connected; inventory pending.
- Inventory complete.
- Compatibility not verified.
- Ready for an approved integration plan.

Do not show credentials, private keys, tokens, raw license material, or unredacted sensitive configuration. Do not add UI controls that execute arbitrary shell commands or modify the target system. Any future maintenance action must be separately authorized, narrowly scoped, permission-checked, and audited.


---

# PRE-BUILD UI CONSISTENCY GATE

Before implementing or building any UI:
- Read the architecture, UI, and audit prompts in full and verify the latest Git revision.
- Map every visible menu, page, field, action, status, and permission to a documented backend/device capability and role.
- Confirm Admin and Customer navigation boundaries, Customer data isolation, and assigned-device authorization.
- Confirm Activator online/offline states and LAN connectivity/error states are consistent with the architecture.
- Identify missing screens, duplicate pages, conflicting labels, inaccessible states, and responsive layout issues.
- Produce a page/menu/role/action matrix and list all unresolved design decisions.
- Do not implement or build the UI until the owner approves the Pre-Build Readiness Report.
- Never use mock production data or inert controls to make a screen appear complete.


---

# ACCOUNT MANAGER UI PATCH – “THÊM ACCOUNT” BULK ENTRY

Apply this UI patch to the existing Account Manager without redesigning unrelated pages.

## 1. Add Account button
- Rename **“Thêm 1 Account”** to **“Thêm Account”** everywhere it appears in the Account Manager.
- On click, open a modal or dedicated entry panel containing:
  - Title: “Thêm Account”.
  - Helper text: “Mỗi dòng là một Account. Các trường cách nhau bằng dấu |”.
  - Large multiline paste area.
  - Format hint: `UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chu|Trạng Thái`.
  - Cancel and Submit/Import buttons.
- Do not show a fake preview or claim success before the server responds.

## 2. Import result
After submission, show server-returned results:
- Total rows.
- Imported successfully.
- Duplicate/skipped.
- Failed rows, with line number and safe error reason.
- Never show secret values in errors or result summaries.

## 3. Account table/card
Show these exact column labels:
`UID | PASS | COOKIE | TOKEN | MAIL | PASSMAIL | GEO | Ghi Chú | Trạng Thái`

- UID is the primary identifier.
- Mask PASS, COOKIE, TOKEN, and PASSMAIL by default.
- Keep long values from expanding or breaking the table; use truncation with a deliberate detail/reveal interaction.
- Responsive behavior: desktop uses a table; narrow screens use readable Account cards or horizontal scrolling without hiding actions.

## 4. Per-Account action buttons
Each Account row/card has its own action area, scoped to that Account:
- View/Edit.
- Copy UID.
- Copy PASS.
- Copy COOKIE.
- Copy TOKEN.
- Copy MAIL.
- Copy PASSMAIL.
- Copy GEO.
- Copy Ghi Chú.
- Copy Trạng Thái.
- Delete (with confirmation).

Only render actions supported by the actual API and current user's permissions. Every button must work; never display inert controls. Copy actions copy only the chosen field. Do not add a bulk “copy all credentials” action unless the owner separately approves it.

## 5. Role and privacy behavior
- Admin sees records according to existing Admin permissions.
- Customer sees only their own Accounts.
- Sensitive values are masked by default.
- Reveal/copy actions require authorization and must not leak values into logs, analytics, URLs, or error notifications.
- No mock Account rows or fabricated statuses.
