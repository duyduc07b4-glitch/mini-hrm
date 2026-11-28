# Mini HRM — Tóm tắt cho người dùng

**Đây là sản phẩm thật đầu tiên của nhà máy AI**: một ứng dụng quản lý nhân sự
chạy được thật cho công ty nhỏ, xây trên bộ khung ai-factory-template và qua
đủ mọi cổng kiểm tra của khung mà không nới lỏng luật nào.

## Chạy thử ngay

```bash
cd mini-hrm
npm ci
npm run dev
# mở http://localhost:3000
# tài khoản demo: admin@demo.com / admin123
# nhân viên: an.nguyen@demo.com / 123456
```

## Có gì dùng được

- **Đăng nhập / đăng xuất** thật (mật khẩu băm scrypt, không lưu chữ thường;
  chưa đăng nhập gõ thẳng URL sẽ bị đưa về trang đăng nhập).
- **Tổng quan**: tổng nhân viên, tổng phòng ban, biểu đồ nhân viên theo phòng.
- **Nhân viên**: thêm/sửa/xóa/xem chi tiết, tìm kiếm tức thì, lọc theo phòng
  ban + trạng thái, phân trang 10/trang, nhãn trạng thái đúng 3 màu,
  xuất CSV đúng danh sách đang lọc.
- **Phòng ban**: thêm/sửa/xóa (có hỏi xác nhận), số nhân viên từng phòng tự
  cập nhật; phòng còn người thì không xóa được.
- **Nghỉ phép** (phần cải tiến lớn): nhân viên gửi đơn, admin duyệt/từ chối,
  đơn đã xử lý không xử lý lại được. Mỗi nhân viên có tổng số ngày phép năm
  riêng (mặc định 10, admin sửa được trong hồ sơ); đơn được duyệt mới trừ
  vào số đã dùng, tạo đơn vượt số còn lại bị chặn kèm thông báo rõ; hồ sơ
  nhân viên và trang tổng quan hiện đã dùng / còn lại.
- **Chấm công** (phần cải tiến lớn): vào ca/ra ca, mỗi người 1 bản ghi/ngày.
- **Báo cáo chấm công tháng**: tổng hợp theo tháng cho từng nhân viên —
  số ngày công, số ngày đi muộn (vào sau 08:30), tổng giờ làm (ra − vào);
  quản trị xem toàn công ty, nhân viên chỉ xem của mình; có xuất CSV.
- **Nhập nhân viên từ CSV** (chỉ quản trị): dán nội dung hoặc tải file CSV
  (họ tên, email, phòng ban, chức danh, ngày vào làm, lương) — kiểm tra
  từng dòng, chỉ nhập dòng hợp lệ, email trùng thì bỏ qua (không ghi đè),
  báo cáo rõ tổng số dòng nhập được và từng dòng lỗi kèm lý do.
- **Phân quyền**: nhân viên chỉ thấy hồ sơ, đơn nghỉ và chấm công của mình.
- Dữ liệu lưu bền vào file `data/hrm.json` — tắt/mở lại server không mất;
  dữ liệu mẫu sẵn 4 phòng ban + 20 nhân viên.

## Bằng chứng

- `npm run check` xanh toàn bộ: lint, kiểu TypeScript strict, ranh giới lớp
  (dependency-cruiser), và **69 test tự động đạt** — mỗi luật trong bộ 26 luật
  kiểm chứng của spec có ít nhất một test tương ứng.
- Độ phủ test lớp nghiệp vụ: 95,9% dòng / 100% hàm (cổng CI yêu cầu ≥80%).
- Chạy thật bằng curl đủ các luồng chính + khởi động lại chứng minh lưu bền:
  xem `KET-QUA-CHAY-THAT.md`.

## Một điểm cần biết

Spec gốc và luật 15 từng loại trừ chấm công/phê duyệt nghỉ phép (chỉ tính
lương là bị cấm tuyệt đối). Lần này theo yêu cầu "sản phẩm thật + cải tiến
lớn" nên hai khối đó đã được làm thêm; tính lương vẫn ngoài phạm vi. Test của
luật 15 khẳng định đúng phần này: không có tính lương, còn nghỉ phép/chấm
công là tính năng có chủ đích.
