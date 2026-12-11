# PATCH RIÊNG – VÁ QUẢN LÝ ACCOUNT (NINE-FIELD BULK IMPORT)

> Phạm vi độc lập: chỉ sửa chức năng **Quản lý Account** hiện có. Không cập nhật, thay đổi hoặc triển khai bất kỳ nội dung TIPA, Activator Server, SSH, Device Manager, Live Screen hay kiến trúc sản phẩm nào. Chỉ xử lý TIPA khi chủ dự án yêu cầu riêng.

## 1. Mục tiêu

- Đổi nhãn nút **“Thêm 1 Account”** thành **“Thêm Account”**.
- Khi nhấn, mở modal hoặc trang nhập nhiều Account cùng lúc.
- Người dùng dán dữ liệu dạng văn bản nhiều dòng.
- Mỗi dòng là một Account; các trường phân cách bằng ký tự `|`.
- Server là nơi thực hiện parse, validate và lưu dữ liệu.
- Danh sách hiển thị tên từng trường rõ ràng và có nút thao tác riêng cho từng Account/trường.

## 2. Định dạng dữ liệu bắt buộc

Mỗi dòng phải có đúng 9 trường theo thứ tự:

```text
UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chu|Trạng Thái
```

Tên cột trên giao diện phải theo đúng thứ tự:
1. UID
2. PASS
3. COOKIE
4. TOKEN
5. MAIL
6. PASSMAIL
7. GEO
8. Ghi Chú
9. Trạng Thái

Ví dụ minh họa chỉ dùng dữ liệu giả:
```text
uid_demo|pass_demo|cookie_demo|token_demo|mail_demo@example.invalid|mailpass_demo|VN|ghi chú mẫu|Active
uid_demo_2|pass_demo_2|cookie_demo_2|token_demo_2|mail2_demo@example.invalid|mailpass_demo_2|TH|ghi chú thứ hai|Pending
```

## 3. Giao diện nhập

Modal/trang **Thêm Account** cần có:
- Tiêu đề: Thêm Account.
- Hướng dẫn: “Mỗi dòng là một Account. Các trường cách nhau bằng dấu |”.
- Textarea đủ rộng/cao để dán nhiều dòng.
- Hiển thị mẫu định dạng 9 trường.
- Nút Hủy và nút Thêm/Import.
- Không tự báo thành công trước khi server phản hồi.

## 4. Quy tắc parse và validate phía server

- Mỗi dòng không rỗng tương ứng một record.
- Tách đúng 9 trường theo thứ tự đã quy định.
- Chỉ trim khoảng trắng ở đầu/cuối từng trường; giữ nguyên khoảng trắng có ý nghĩa bên trong.
- Dòng thiếu hoặc thừa trường phải bị từ chối, kèm số dòng và lý do an toàn.
- Không âm thầm bỏ trường, đổi thứ tự, cắt chuỗi hoặc ghép trường.
- Tạm thời từ chối giá trị chứa dấu `|` bên trong trường cho đến khi có quy ước escape được duyệt.
- Kiểm tra giới hạn độ dài, trường bắt buộc, định dạng MAIL và danh sách Trạng Thái hợp lệ dựa trên quy tắc thực tế hiện có.
- Giữ nguyên chính sách UID trùng hiện tại. Nếu chưa có chính sách rõ ràng, báo cáo và đề xuất trước khi thay đổi dữ liệu.
- Xử lý batch an toàn; có kết quả theo từng dòng: thành công, trùng/bỏ qua, hoặc lỗi.
- Có cơ chế retry/idempotency để gửi lại sau timeout không tạo bản ghi trùng ngoài ý muốn.
- Không trả PASS, COOKIE, TOKEN hoặc PASSMAIL trong thông báo lỗi.

## 5. Kết quả nhập

Hiển thị số liệu server trả về:
- Tổng số dòng hợp lệ để xử lý.
- Số Account thêm thành công.
- Số dòng trùng/bỏ qua.
- Số dòng lỗi.
- Chi tiết lỗi theo số dòng và lý do, không chứa giá trị bí mật.

## 6. Danh sách Account và nút từng Account

Hiển thị đúng các cột:
`UID | PASS | COOKIE | TOKEN | MAIL | PASSMAIL | GEO | Ghi Chú | Trạng Thái`

Mỗi dòng/card Account có vùng nút riêng, chỉ tác động lên Account được chọn:
- Xem/Sửa.
- Copy UID.
- Copy PASS.
- Copy COOKIE.
- Copy TOKEN.
- Copy MAIL.
- Copy PASSMAIL.
- Copy GEO.
- Copy Ghi Chú.
- Copy Trạng Thái.
- Xóa (phải xác nhận).

Mỗi nút Copy chỉ copy đúng trường tương ứng, không tự copy cả dòng. Chỉ hiển thị và cho phép thao tác nếu API hiện tại hỗ trợ và quyền người dùng cho phép. Không tạo nút giả hoặc nút không hoạt động.

Desktop ưu tiên bảng; màn hình nhỏ dùng card hoặc cuộn ngang hợp lý, không làm mất quyền truy cập các trường/nút.

## 7. Bảo mật và phân quyền

PASS, COOKIE, TOKEN và PASSMAIL là dữ liệu nhạy cảm:
- Che giá trị mặc định trên UI.
- Chỉ reveal/copy khi người dùng có quyền.
- Mã hóa dữ liệu nhạy cảm khi lưu trữ bằng cơ chế mật mã chuẩn, đã được duy trì; khóa lưu ngoài Git.
- Truyền dữ liệu qua TLS phù hợp với môi trường triển khai.
- Không ghi raw Account row, mật khẩu, cookie, token hoặc mail password vào log, analytics, URL hay thông báo lỗi.
- Backend phải kiểm tra RBAC và quyền sở hữu Account ở mọi API đọc, sửa, lấy dữ liệu để copy và xóa.
- Customer chỉ được truy cập Account của chính mình; Admin theo đúng quyền hiện có.
- Xóa phải có xác nhận và audit event, không ghi nội dung bí mật vào audit log.

## 8. Quy trình làm việc bắt buộc

### Giai đoạn A – Audit trước khi sửa
1. Kiểm tra Git status và xác định đúng repository/branch.
2. Đọc cấu trúc Account hiện tại: UI, API routes, schema/database, migrations, validation, RBAC, logs và tests.
3. Tìm mọi vị trí đang dùng nhãn “Thêm 1 Account”.
4. Xác minh 9 trường đã có trong schema hay chưa và map chính xác với dữ liệu hiện tại.
5. Xác minh endpoint nhập hiện có; không tự bịa endpoint hoặc request schema.
6. Xác minh chính sách UID trùng, batch transaction và retry.
7. Xác minh Customer isolation, masking và log redaction.
8. Lập báo cáo file/module sẽ sửa, API/schema ảnh hưởng, rủi ro tương thích và kế hoạch test.

### Giai đoạn B – Chờ duyệt
- Dừng sau khi gửi báo cáo audit và kế hoạch vá.
- Không tự sửa code trước khi chủ dự án duyệt.

### Giai đoạn C – Triển khai sau khi được duyệt
- Chỉ sửa phạm vi Account Manager.
- Giữ nguyên logic và API đang chạy nếu không có lý do kỹ thuật được duyệt.
- Nếu cần migration, phải có backup, migration additive và rollback.
- Không sửa các module khác.

### Giai đoạn D – Kiểm thử
Bắt buộc test:
- Một dòng hợp lệ và nhiều dòng hợp lệ.
- Dòng trống và whitespace.
- Thiếu/thừa trường.
- UID trùng.
- Giá trị có dấu `|` bên trong.
- Trường rỗng, độ dài vượt giới hạn, trạng thái không hợp lệ.
- Batch có dòng lỗi và retry sau timeout.
- Customer truy cập Account của Customer khác.
- Quyền reveal/copy/delete không hợp lệ.
- Masking và log redaction.
- Copy đúng từng trường.
- Xóa có xác nhận.
- Dữ liệu cũ và API hiện tại vẫn tương thích.

## 9. Điều kiện hoàn thành

Chỉ báo hoàn thành khi:
- Nút đã đổi thành **Thêm Account**.
- Server parse và lưu đúng 9 trường.
- Có kết quả theo từng dòng.
- UI hiển thị đúng 9 tên trường.
- Nút thao tác theo từng Account hoạt động đúng quyền.
- Không lộ dữ liệu nhạy cảm.
- Test đạt và không ảnh hưởng chức năng Account cũ.
- Có báo cáo file thay đổi, API/schema thay đổi (nếu có), kết quả test và cách rollback.

**Giới hạn phạm vi tuyệt đối:** Prompt này chỉ dành cho bản vá Quản lý Account. Không tự động kéo theo việc cập nhật prompt TIPA hoặc thay đổi sản phẩm TIPA.