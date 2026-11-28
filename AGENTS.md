# AGENTS.md — chỉ ghi những gì MÁY không kiểm tra được

> Nguyên tắc của dự án: luật nào máy kiểm tra được thì nằm ở `eslint.config.js`,
> `.dependency-cruiser.cjs`, `tsconfig.json` và test — KHÔNG nằm ở file này.
> File này chỉ chứa bối cảnh mà máy không biết.

## Bối cảnh dự án

- Đây là Mini HRM — ứng dụng quản lý nhân viên cho công ty nhỏ, xây trên bộ
  khung "nhà máy gọn gàng": 3 lớp `ui` → `domain` → (cổng) → `infra`.
- Lương là đồng Việt Nam, số nguyên (không dùng số thập phân cho tiền).
- Mọi thông điệp hướng tới người dùng viết bằng tiếng Việt.
- Bộ luật nghiệm thu của sản phẩm: 26 luật trong file đặc tả Mini HRM —
  mỗi luật phải có test tự động tương ứng trong `src/`.

## Cách làm việc

- Trước khi sửa code: chạy `npm run check` để chắc điểm xuất phát đang xanh.
- Mỗi thay đổi = một PR nhỏ (< ~300 dòng), kèm bằng chứng theo mẫu PR có sẵn.
- Cấm nới luật để lách lỗi. Nếu thấy luật sai, đề xuất đổi luật trong PR và ghi lý do.

## Khi agent (hoặc người) mắc một lỗi mới

1. Sửa lỗi đó.
2. Hỏi: "Lỗi này biến thành luật máy kiểm tra được không?"
   - Dạng import sai đường → thêm luật vào `.dependency-cruiser.cjs`.
   - Dạng dùng sai API → thêm luật cấm vào `eslint.config.js` kèm câu hướng dẫn cách đúng.
   - Dạng logic sai → thêm test bắt đúng trường hợp đó vào lớp `domain`.
3. Chỉ khi không thể tự động hóa mới ghi thêm một dòng vào file này.
