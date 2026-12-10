# Khu vực và Tổ sinh hoạt

Cập nhật 09/12/2026 theo phân công của Đạo tràng, độc lập với địa giới hành chính mới.

| Tổ | Khu vực theo địa chỉ cũ |
|---|---|
| 1 | Bửu Long, Tân Hạnh, Hóa An, Bửu Hòa, Tân Vạn, Thống Nhất, Hiệp Hòa, Quang Vinh, Trung Dũng |
| 2 | Tân Phong, Trảng Dài, Hố Nai, Tân Biên, Tân Hòa, Tân Hiệp, Tân Mai |
| 3 | Long Bình, An Bình, Long Bình Tân, An Hòa, Long Hưng, Phước Tân, Tam Phước, Bình Đa, Tam Hiệp |
| 4 | Trị An |
| 5 | Thị trấn Vĩnh An |

Chọn địa chỉ tự điền Tổ; người nhập vẫn có thể chọn lại. Địa chỉ cũ lưu riêng, địa chỉ mới được đối chiếu bằng `currentWard` trong `src/lib/areas.ts`.

**Tổ 4/5 thuộc Đạo tràng, không phụ thuộc tuổi.** Quy tắc áp dụng khi chọn Tổ 4/5 hoặc địa chỉ Trị An / Thị trấn Vĩnh An. UI đăng ký tự cập nhật form; API đăng ký và chỉnh sửa chọn schema tương ứng. Tuổi vẫn dùng chính sách đăng ký đã có cho các khu vực khác; các khoảng lọc tuổi không thay đổi chính sách phân chúng.

Migration `019_team_group.sql` (Supabase: `202612090001_team_group.sql`) chuyển đúng nhóm của hồ sơ hiện có và cài trigger INSERT/UPDATE để nhập dữ liệu trực tiếp cũng giữ quy tắc. Không xóa hồ sơ, không đổi thông tin gốc khác; không cấp thêm quyền cập nhật cột nhóm cho runtime. Migration được áp dụng local khi khởi tạo backend; production phải chạy riêng migration này khi phát hành, không chạy lại toàn bộ migration cũ.
