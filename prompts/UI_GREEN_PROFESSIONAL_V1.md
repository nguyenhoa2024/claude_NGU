# PROMPT UI – IPHONE MANAGER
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
