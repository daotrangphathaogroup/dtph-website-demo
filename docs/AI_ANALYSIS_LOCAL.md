# Trợ lý AI

Nút **Hỏi AI** cố định ở góc phải dưới, dành cho nhân sự đã đăng nhập. Có thể mở cùng khung chat bằng nút **Phân tích AI** trong dashboard.

- Ở Tổng quan/từng chúng, AI dùng đúng bộ lọc đang chọn. Ở trang khác, AI dùng phạm vi toàn bộ.
- Hỏi tự do hoặc chọn câu hỏi gợi ý, sau đó hỏi tiếp. Câu trả lời có số liệu căn cứ và tối đa một đề xuất khi có cơ sở.
- Các nút xem hồ sơ liên quan dùng bộ lọc cố định; AI không sửa/xóa/duyệt hồ sơ.
- Lịch sử chỉ ở bộ nhớ trình duyệt, tối đa 30 tin; xóa bằng **Cuộc trò chuyện mới** hoặc khi đăng xuất. Đổi phạm vi giữ tin cũ có nhãn nhưng không dùng chúng làm ngữ cảnh hỏi tiếp.

## Cấu hình Dev

Vào **Quản lý tài khoản → Cài đặt AI**, nhập khóa và chọn model riêng cho **Google AI Studio** và **OpenRouter**, chọn dịch vụ ưu tiên rồi lưu. Thay đổi có hiệu lực ngay. Ô khóa để trống sẽ giữ khóa hiện tại. Có nút kiểm tra riêng từng bên (phát sinh một yêu cầu nhỏ, không chứa hồ sơ).

Mỗi lượt hỏi chỉ gọi bên ưu tiên; nếu không có khóa hoặc gặp lỗi kết nối, giới hạn, xác thực hay phản hồi sai định dạng, backend thử bên còn lại một lần. Không gọi song song. Nếu cả hai lỗi, hiển thị lỗi và cho gửi lại. Câu trả lời ghi rõ dịch vụ/model đã dùng và có chuyển dự phòng hay không. Lỗi quyền hoặc yêu cầu đầu vào không hợp lệ không kích hoạt chuyển dịch vụ. Model OpenRouter cần hỗ trợ JSON Schema.

Cấu hình ở `.local/ai-settings.json`, hai khóa được mã hóa AES-256-GCM, quyền file 0600, không theo dõi bởi Git. Khóa không trả về API/giao diện. `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` là cấu hình môi trường dự phòng khi chưa lưu trong giao diện.

## Dữ liệu và giới hạn

Backend tự tổng hợp số lượng theo chúng/tổ/tháng và thiếu thông tin; không gửi tên/mã hồ sơ/ảnh/SĐT/địa chỉ/ghi chú hay thẻ đánh giá cá nhân. Câu hỏi do người dùng nhập cũng được gửi tới dịch vụ AI; giao diện nhắc tránh thông tin riêng. Backend che mẫu email, SĐT và một số dạng khóa API phổ biến, nhưng không thể nhận diện toàn bộ thông tin cá nhân trong văn bản tự do.

Tối đa 600 ký tự/câu hỏi, 8 tin ngữ cảnh, 5 lượt hỏi/phút/tài khoản. Câu hỏi/lịch sử là dữ liệu không đáng tin; được tách khỏi chỉ dẫn hệ thống. Kết quả JSON được kiểm tra rồi hiển thị bằng văn bản React; tham chiếu hành động phải thuộc bằng chứng. Đề xuất không thay thế quyết định của quản lý.

Google dùng `store:false`. OpenRouter yêu cầu `require_parameters:true` và `data_collection:'deny'`. Đây không phải cam kết không lưu dữ liệu; điều khoản dịch vụ/nhà cung cấp vẫn áp dụng. Không phân tích độ tinh tấn, đức tin hay chuyên cần; hiện không có dữ liệu điểm danh. Số hồ sơ theo ngày ghi nhận không phải lịch sử số lượng thành viên.

AI được bật ở cả local và production cho nhân sự đã đăng nhập. Cài đặt chỉ dành cho Dev. Production lưu cấu hình mã hóa trong bảng ai_settings riêng trên Supabase; anon/authenticated không có quyền, dtph_runtime chỉ có SELECT/INSERT/UPDATE. Không dùng ổ đĩa tạm của Vercel và không truy cập app_meta. Cấu hình local không tự chuyển lên online; Dev nhập khóa cho môi trường online sau khi triển khai.

Tài liệu: [Gemini Interactions](https://aistudio.google.com/docs/get-started), [OpenRouter Structured Outputs](https://openrouter.ai/docs/guides/features/structured-outputs).
