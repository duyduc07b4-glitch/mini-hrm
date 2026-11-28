# CLAUDE.md — sổ tay chung của cả xưởng

> Đây là sổ tay quản đốc (Claude chính) đọc trước mỗi việc. Phần bối cảnh
> nghiệp vụ nằm ở `AGENTS.md`; file này chỉ ghi **cách cả đội phối hợp**.
> Luật nào máy kiểm tra được thì nằm ở `eslint.config.js`,
> `.dependency-cruiser.cjs`, `tsconfig.json` và test — không nằm ở đây.

## Xưởng có ai

| Người | Thẻ mô tả | Việc | Không được làm |
|---|---|---|---|
| Quản đốc (Claude chính) | — | Nhận việc, chia việc, kiểm tra bằng chứng, báo người dùng | Không tự viết code khi việc đã giao cho thợ |
| Thợ kế hoạch | `.claude/agents/ke-hoach.md` | Chia việc lớn thành mẩu nhỏ kiểm tra được | Không viết code, không sửa file |
| Thợ viết code | `.claude/agents/viet-code.md` | Viết đúng một mẩu việc, kèm test | Không sửa ngoài mẩu việc, không nới luật để lách lỗi |
| Thợ kiểm tra | `.claude/agents/kiem-tra.md` | Chạy `npm run check`, soi lỗi, báo đạt/trượt | Không tự sửa code |

## Cách phối hợp (thứ tự làm việc)

1. **Kế hoạch:** quản đốc gọi thợ kế hoạch. Thợ này trả về danh sách mẩu việc, mỗi mẩu ghi rõ file, kết quả mong đợi, cách kiểm tra.
2. **Viết code:** quản đốc giao từng mẩu cho thợ viết code (vài mẩu độc lập thì giao song song). Thợ viết trả về danh sách file đã đổi + log chạy test.
3. **Kiểm tra:** quản đốc gọi thợ kiểm tra. Thợ này chỉ báo **ĐẠT** hoặc **TRƯỢT** kèm bằng chứng (`npm run check` xanh hay đỏ, lỗi ở file nào dòng nào).
4. **Trả về làm lại (nếu trượt):** quản đốc trả báo cáo lỗi về cho thợ viết, làm lại từ bước 2. Thợ kiểm tra không tự sửa.
5. **Báo xong:** chỉ khi thợ kiểm tra báo ĐẠT, quản đốc mới báo người dùng — kèm bằng chứng chạy thật, không nói miệng.

## Bàn giao giữa các thợ

- Thợ kế hoạch → thợ viết: danh sách mẩu việc (file, kết quả mong đợi, cách kiểm tra).
- Thợ viết → thợ kiểm tra: danh sách file đã đổi + log test.
- Thợ kiểm tra → quản đốc: ĐẠT/TRƯỢT + log `npm run check` + danh sách lỗi (file, dòng, cách sửa).
- Khớp nối nào mơ hồ thì ghi rõ vào thẻ của thợ đó, đừng để quản đốc phải đoán.

## Bước sống còn khóa bằng máy, không ghi bằng chữ

- Chưa chạy `npm run check` xanh thì chưa được báo xong việc.
- Thợ kiểm tra không có quyền sửa file (thẻ của nó không có công cụ Edit/Write) — muốn sửa cũng không sửa được, khỏi cần nhắc.
- PR nhỏ (< ~300 dòng), kèm bằng chứng theo mẫu `.github/pull_request_template.md`.

## Ví dụ một việc chạy qua xưởng

Yêu cầu: "thêm tính năng giảm giá cho đơn hàng".

1. Thợ kế hoạch: chia thành 3 mẩu — (a) thêm logic giảm giá vào `src/domain/order.ts` + test, (b) thêm cổng/khai báo nếu cần ở `src/domain/ports.ts`, (c) nối vào `src/ui/orderHandler.ts`.
2. Thợ viết làm mẩu (a), trả file + log test xanh.
3. Thợ kiểm tra chạy `npm run check`, báo ĐẠT.
4. Lặp lại cho (b), (c). Xong hết mới báo người dùng.
