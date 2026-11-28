# KẾT QUẢ CHẠY THẬT — Mini HRM

Ngày chạy: 28/11/2026 · Môi trường: Node v24.22.1, server thật trên cổng 3100,
file dữ liệu tạm `/tmp/mini-hrm-run/hrm.json` · Công cụ: `curl`.

Cách chạy lại: `npm run build` rồi chạy kịch bản tương đương —
khởi động `PORT=3100 HRM_DATA_FILE=/tmp/mini-hrm-run/hrm.json node dist/src/main.js`
và gọi các lệnh curl dưới đây (giữ cookie phiên bằng `-c`/`-b`).

## Kết quả kiểm tra tự động (chạy trước, trong cùng phiên làm việc)

```
$ npm run check
lint ✓ · typecheck ✓ · depcruise ✓ (37 modules, 0 vi phạm)
vitest: 9 files, 69 tests — TẤT CẢ ĐẠT

$ npm run test:coverage (cổng CI của bộ khung)
domain: lines 95.91% (cổng ≥80), functions 100% (cổng ≥80), branches 80.75% (cổng ≥70)
```

## Các luồng chạy thật bằng curl

### 0. Khởi động server — nạp dữ liệu mẫu lần đầu

```
Đã nạp dữ liệu mẫu vào /tmp/mini-hrm-run/hrm.json
Mini HRM đang chạy tại http://localhost:3100
```

### 1. Chưa đăng nhập gõ thẳng URL → quay về /login (luật 4)

```
$ curl -o /dev/null -w 'HTTP %{http_code} -> %{redirect_url}' http://localhost:3100/
HTTP 302 -> http://localhost:3100/login
```

### 2. Trang đăng nhập

```
$ curl http://localhost:3100/login  (lọc <title>)
<title>Đăng nhập — Mini HRM</title>
```

### 3. Đăng nhập sai mật khẩu → đúng câu báo lỗi (luật 1)

```
$ curl -X POST -d 'email=admin@demo.com&password=sai' http://localhost:3100/login
Email hoặc mật khẩu không đúng
```

### 4. Đăng nhập đúng admin@demo.com / admin123 → sang /app (luật 3)

```
$ curl -c cookies.txt -X POST -d 'email=admin@demo.com&password=admin123' http://localhost:3100/login
HTTP 302 -> http://localhost:3100/app
```

### 5. Vào app bằng cookie phiên

```
$ curl -b cookies.txt http://localhost:3100/app  (lọc <title>)
<title>Mini HRM – Quản lý nhân viên</title>
```

### 6. Dashboard — tổng quan (luật 18, 19)

```
$ curl -b cookies.txt http://localhost:3100/api/dashboard
{"totalEmployees":20,"totalDepartments":4,"perDepartment":[
 {"departmentId":"PB01","code":"PB01","name":"Kỹ thuật","count":8},
 {"departmentId":"PB02","code":"PB02","name":"Kinh doanh","count":5},
 {"departmentId":"PB03","code":"PB03","name":"Kế toán","count":4},
 {"departmentId":"PB04","code":"PB04","name":"Nhân sự","count":3}],
 "pendingLeaveRequests":0}
```

### 7. Tạo nhân viên mới

```
$ curl -b cookies.txt -X POST -H 'Content-Type: application/json' \
  -d '{"fullName":"Trần Kiểm Chứng","email":"chung.tran@demo.com","departmentId":"PB01",
       "position":"Kỹ sư QA","startDate":"2026-11-28","salary":15000000,"status":"probation"}' \
  http://localhost:3100/api/employees
{"id":"NV021","code":"NV021","fullName":"Trần Kiểm Chứng","email":"chung.tran@demo.com",
 "departmentId":"PB01","position":"Kỹ sư QA","startDate":"2026-11-28","salary":15000000,
 "status":"probation","departmentName":"Kỹ thuật", ...}
```

### 8. Tạo đơn nghỉ phép cho NV002

```
$ curl -b cookies.txt -X POST -H 'Content-Type: application/json' \
  -d '{"employeeId":"NV002","startDate":"2026-12-01","endDate":"2026-12-03","reason":"Nghỉ phép năm"}' \
  http://localhost:3100/api/leave
{"id":"LV001","employeeId":"NV002","startDate":"2026-12-01","endDate":"2026-12-03",
 "reason":"Nghỉ phép năm","status":"pending","createdAt":"2026-11-28",
 "decidedBy":null,"decidedAt":null,"employeeName":"Hoàng Minh Tuấn","employeeCode":"NV002"}
```

### 9. Duyệt đơn LV001

```
$ curl -b cookies.txt -X POST -H 'Content-Type: application/json' \
  -d '{"decision":"approved"}' http://localhost:3100/api/leave/LV001/decide
{"id":"LV001","status":"approved","decidedBy":"Quản trị viên","decidedAt":"2026-11-28", ...}
```

### 10. Chấm công vào / ra cho NV003 (ngày 2026-11-28)

```
$ curl -b cookies.txt -X POST -d '{"employeeId":"NV003","date":"2026-11-28","time":"08:00"}' /api/attendance/check-in
{"id":"AT001","employeeId":"NV003","date":"2026-11-28","checkIn":"08:00","checkOut":null,
 "employeeName":"Vũ Đức Long","employeeCode":"NV003"}
$ curl -b cookies.txt -X POST -d '{"employeeId":"NV003","date":"2026-11-28","time":"17:05"}' /api/attendance/check-out
{"id":"AT001","employeeId":"NV003","date":"2026-11-28","checkIn":"08:00","checkOut":"17:05", ...}
```

### 11. Xuất CSV (luật 26)

```
$ curl -b cookies.txt http://localhost:3100/api/employees/export.csv
Mã NV,Họ tên,Email,SĐT,Phòng ban,Chức vụ,Ngày vào làm,Trạng thái
NV001,Nguyễn Văn An,an.nguyen@demo.com,0901000137,Kỹ thuật,Trưởng phòng Kỹ thuật,2021-02-15,Đang làm việc
NV002,Hoàng Minh Tuấn,tuan.hoang@demo.com,0901000274,Kỹ thuật,Lập trình viên cao cấp,2022-03-15,Đang làm việc
... (tổng cộng: 1 dòng header + 21 dòng nhân viên, gồm cả NV021 vừa tạo;
     `wc -l` đếm được 21 ký tự xuống dòng vì file không có newline ở cuối)
```

### 12. File dữ liệu trên đĩa — không chứa mật khẩu thuần (luật 16)

```
$ ls -la /tmp/mini-hrm-run/
-rw-rw---- 1 root root 18137 ... hrm.json
$ grep -c 'admin123' /tmp/mini-hrm-run/hrm.json
0   (không tìm thấy — mật khẩu lưu dạng băm scrypt)
```

### 13. Tắt server, khởi động lại với cùng file dữ liệu → dữ liệu còn nguyên (lưu bền thật)

```
$ (khởi động lại server, đăng nhập lại)
$ curl -b cookies.txt 'http://localhost:3100/api/employees?search=chung.tran'
{"items":[{"id":"NV021","code":"NV021","fullName":"Trần Kiểm Chứng",
  "email":"chung.tran@demo.com","departmentName":"Kỹ thuật", ...}],"total":1,...}
```

## Kết luận

Cả 13 bước chạy thật đều cho kết quả đúng như kỳ vọng: đăng nhập/đăng xuất và
chặn truy cập trái phép, tổng quan, tạo nhân viên, tạo + duyệt đơn nghỉ,
chấm công vào/ra, xuất CSV, và lưu bền qua file JSON (khởi động lại không mất dữ liệu).

---

## Cải tiến liên tục

### 28/11/2026 — Báo cáo chấm công tháng

Thêm trang/báo cáo tổng hợp chấm công theo tháng (`YYYY-MM`) cho từng nhân
viên: số ngày có chấm công, số ngày đi muộn (vào sau 08:30), tổng giờ làm
(ra − vào). Quản trị xem toàn công ty; nhân viên chỉ xem được dòng của mình
(lớp handler ép `employeeId` về chính mình kể cả khi truyền mã người khác).
Có xuất CSV cùng số liệu. Kiến trúc 3 lớp và phân quyền giữ nguyên; logic
tổng hợp nằm ở `AttendanceService.monthlyReport` (domain), định dạng tháng
kiểm bằng `isValidMonth` (validation), giao diện thêm mục "Báo cáo tháng".

**Số test trước/sau:** 69 → **80 test, tất cả đạt** (thêm 11 test mới:
7 test domain cho phần tổng hợp — đúng số ngày/muộn/giờ, ngưỡng 08:30,
bản ghi chưa chấm ra, lọc theo nhân viên, tháng sai định dạng, CSV —
và 4 test HTTP — quản trị xem toàn công ty, nhân viên không xem được
người khác, CSV qua API, tháng sai -> 400).

```
$ npm run check
lint ✓ · typecheck ✓ · depcruise ✓ · vitest: 9 files, 80 tests — TẤT CẢ ĐẠT
$ npm run test:coverage (cổng CI của bộ khung)
domain: lines 96.32% (cổng ≥80), functions 100% (cổng ≥80), branches 81.22% (cổng ≥70)
```

Ghi chú trung thực về 1 test cũ: test JsonFileRepository (luật 16) băm thật
bằng scrypt cho 21 tài khoản mẫu — đo riêng mất 4.185ms, khi chạy song song
toàn suite trên máy CPU yếu (1,5 CPU chia sẻ) vượt timeout mặc định 5s của
vitest và bị báo timeout dù nội dung kiểm chứng vẫn đúng. Đã đặt timeout
riêng 30s cho đúng test đó (kèm bình luận lý do trong file test); toàn bộ
khẳng định của test giữ nguyên từng chữ, không cổng kiểm tra nào bị nới.

**Chạy thật bằng curl** (server thật cổng 3100, file dữ liệu tạm
`/tmp/mini-hrm-report/hrm.json`): đăng nhập admin, tạo chấm công tháng
11/2026 — NV001: 02/11 vào 08:00 ra 17:00 và 03/11 vào 08:45 ra 17:15;
NV002: 02/11 vào 09:00 ra 18:00 — rồi gọi báo cáo:

```
$ curl -b admin.txt 'http://localhost:3100/api/attendance/report?month=2026-11'
tong so dong: 20
{"employeeId":"NV001","employeeName":"Nguyễn Văn An","departmentName":"Kỹ thuật",
 "month":"2026-11","daysPresent":2,"lateDays":1,"totalWorkMinutes":1050,"totalWorkHours":17.5}
{"employeeId":"NV002","employeeName":"Hoàng Minh Tuấn","departmentName":"Kỹ thuật",
 "month":"2026-11","daysPresent":1,"lateDays":1,"totalWorkMinutes":540,"totalWorkHours":9}
{"employeeId":"NV003",...,"daysPresent":0,"lateDays":0,"totalWorkMinutes":0,"totalWorkHours":0}

$ curl -b admin.txt 'http://localhost:3100/api/attendance/report.csv?month=2026-11'
Mã NV,Họ tên,Phòng ban,Tháng,Số ngày công,Số ngày đi muộn,Tổng giờ làm
NV001,Nguyễn Văn An,Kỹ thuật,2026-11,2,1,17.50
NV002,Hoàng Minh Tuấn,Kỹ thuật,2026-11,1,1,9.00

$ curl -b emp.txt 'http://localhost:3100/api/attendance/report?month=2026-11&employeeId=NV002'
(đăng nhập bằng tài khoản nhân viên NV001, cố xem NV002 -> chỉ trả về đúng 1 dòng của NV001)
[{"employeeId":"NV001",...,"daysPresent":2,"lateDays":1,"totalWorkMinutes":1050,"totalWorkHours":17.5}]
```

Đối chiếu tay: NV001 có 2 ngày công (9 giờ + 8,5 giờ = 17,5 giờ), 1 ngày
muộn (08:45; ngày vào 08:00 không muộn) — khớp. NV002: 1 ngày công, vào
09:00 nên 1 ngày muộn, 9 giờ — khớp. Trang /app có mục "Báo cáo tháng" và
bản CSV tải đúng định dạng. Server đã tắt sau khi chạy xong.

### 28/11/2026 — Quản lý số ngày nghỉ phép còn lại theo từng nhân viên

Nâng cấp từ "12 ngày/năm chung cho mọi người" (hằng số cứng) thành **tổng
số ngày phép năm của riêng từng nhân viên**: trường `annualLeaveDays` trong
hồ sơ, **mặc định 10**, chỉ quản trị sửa được (API PUT nhân viên vốn đã khóa
quyền admin; nhân viên thường sửa → 403). Số đã dùng luôn tính từ các đơn
**đã duyệt** nên đơn chờ/từ chối không trừ và duyệt lại bị chặn
(`LEAVE_ALREADY_DECIDED`) — không trừ hai lần. Tạo đơn vượt số còn lại bị
chặn ngay kèm thông báo rõ số còn / số cần; lúc duyệt chốt lại số dư lần
nữa. Hạ tổng xuống dưới số đã dùng thì "còn lại" âm và đơn mới bị chặn.
Dữ liệu cũ chưa có trường này tự rơi về mặc định 10 (`allowanceOf`).
Hiển thị: hồ sơ nhân viên (tổng / đã dùng / còn lại của năm nay) và trang
tổng quan (tổng đã dùng + còn lại toàn công ty, `leaveUsedDays` /
`leaveRemainingDays` trong `DashboardService.summary(year)` — dùng chung
hàm thuần `computeLeaveBalance` với `LeaveService`). Kiến trúc 3 lớp và
26 luật cũ giữ nguyên, không nới cổng nào.

**Số test trước/sau:** 86 → **97 test, tất cả đạt** (thêm 11 test mới:
3 domain phép — tổng riêng 20 ngày trừ đúng khi duyệt, hạ tổng dưới số đã
dùng thì chặn đơn mới, duyệt lại không trừ lần hai; 4 domain nhân viên —
mặc định 10, đặt riêng khi tạo, sửa tổng, giá trị −1/2,5/400 bị lỗi trường;
2 dashboard — tổng toàn công ty 0/200 và 3/197 sau khi duyệt 1 đơn;
2 HTTP — admin sửa tổng qua API thì số dư đổi theo + nhân viên sửa bị 403,
tạo đơn vượt tổng của chính mình → 400). Các test cũ ghim mặc định 12 được
cập nhật sang mặc định mới 10 (giữ nguyên mọi khẳng định hành vi).

```
$ npm run check
lint ✓ · typecheck ✓ · depcruise ✓ (37 modules) · vitest: 9 files, 97 tests — TẤT CẢ ĐẠT
$ npm run test:coverage (cổng CI của bộ khung)
domain: lines 96.70% (cổng ≥80), functions 100% (cổng ≥80), branches 82.41% (cổng ≥70)
```

**Chạy thật bằng curl** (server thật cổng 3100, file dữ liệu tạm
`/tmp/mini-hrm-leave/hrm.json`, đăng nhập admin@demo.com):

```
$ curl -b admin.txt 'http://localhost:3100/api/leave/balance?year=2026&employeeId=NV002'
{"year":2026,"allowance":10,"used":0,"remaining":10}

$ curl -b admin.txt -X POST http://localhost:3100/api/leave \
    -d '{"employeeId":"NV002","startDate":"2026-12-01","endDate":"2026-12-03","reason":"Nghỉ phép năm"}'
{"id":"LV001","employeeId":"NV002",...,"status":"pending",...,"days":3}
(số dư ngay sau đó vẫn used:0 — đơn CHỜ duyệt không trừ)

$ curl -b admin.txt -X POST http://localhost:3100/api/leave/LV001/decide -d '{"decision":"approved"}'
{...,"status":"approved","decidedBy":"Quản trị viên",...}

$ curl -b admin.txt 'http://localhost:3100/api/leave/balance?year=2026&employeeId=NV002'
{"year":2026,"allowance":10,"used":3,"remaining":7}      <- duyệt xong trừ đúng 3

$ curl -b admin.txt -X PUT http://localhost:3100/api/employees/NV002 -d '{...,"annualLeaveDays":15}'
{"code":"NV002","fullName":"Hoàng Minh Tuấn","annualLeaveDays":15}
$ curl -b admin.txt 'http://localhost:3100/api/leave/balance?year=2026&employeeId=NV002'
{"year":2026,"allowance":15,"used":3,"remaining":12}     <- tổng riêng áp dụng ngay

$ curl -b admin.txt -X POST http://localhost:3100/api/leave \
    -d '{"employeeId":"NV002","startDate":"2026-12-10","endDate":"2026-12-22","reason":"Xin vượt phép"}'
{"code":"VALIDATION","message":"Dữ liệu không hợp lệ",
 "fields":{"endDate":"Vượt quá số ngày phép còn lại năm 2026 (còn 12 ngày, đơn này cần 13 ngày)"}}
HTTP 400                                                  <- vượt số còn lại bị chặn, báo rõ

$ curl -b admin.txt http://localhost:3100/api/dashboard
{"totalEmployees":20,"leaveYear":2026,"leaveUsedDays":3,"leaveRemainingDays":202,
 "pendingLeaveRequests":0}                                <- 19×10 + 12 = 202, khớp tay
```

Server đã tắt sau khi chạy xong.

### 28/11/2026 — Nhập nhân viên từ CSV (chỉ quản trị)

Thêm tính năng nhập nhân viên hàng loạt từ CSV: quản trị dán nội dung hoặc
tải file lên tại mục Nhân viên (API `POST /api/employees/import`, nhân viên
thường gọi → 403). Cột: Họ tên, Email, Phòng ban (ghi tên, tên không dấu
hoặc mã PBxx), Chức danh, Ngày vào làm (YYYY-MM-DD hoặc DD/MM/YYYY), Lương
(số nguyên đồng, chấp nhận phân cách nghìn 12.000.000). Từng dòng được
kiểm tra riêng — thiếu trường, email sai định dạng, email trùng với nhân
viên hiện có hoặc trùng trong chính file, phòng ban không tồn tại, ngày/số
không hợp lệ — và chỉ dòng hợp lệ mới được nhập. Email trùng thì **bỏ qua,
không ghi đè**. Kết quả là báo cáo minh bạch: tổng số dòng, số dòng nhập
thành công (kèm mã NV mới), và từng dòng lỗi kèm số dòng + lý do. Bộ phân
tích CSV thuần mới ở domain (`csv.ts`: ngoặc kép chứa dấu phẩy, BOM, CRLF,
kèm số dòng từng bản ghi). Một điểm chặt thêm riêng cho đường nhập: ngày
phải tồn tại thật trên lịch (30/02 bị lỗi — `Date` của JS vốn tự tràn ngày
này sang tháng 3 nên cổng nhập tự kiểm tra vòng ngược năm/tháng/ngày).
Kiến trúc 3 lớp và 26 luật cũ giữ nguyên, không nới cổng nào.

**Số test trước/sau:** 97 → **114 test, tất cả đạt** (thêm 17 test mới:
13 test domain trong `employeeImport.test.ts` — nhập hết dòng tốt + mã
tiếp nối, phòng ban theo mã/tên không dấu, ô ngoặc kép chứa dấu phẩy,
dòng trống bị bỏ qua, thiếu trường theo đúng số dòng, trùng hệ thống
không ghi đè, trùng trong file, phòng lạ, ngày 30/02 + lương chữ +
lương "15.5" đều lỗi, một dòng gom nhiều lý do, thiếu cột tiêu đề →
VALIDATION, tiêu đề tiếng Anh; 4 test HTTP — admin nhập trộn tốt/lỗi,
nhân viên thường → 403, thiếu trường csv → 400, trang app có khối nhập).
Trong lúc làm, test bắt được 1 lỗi thứ tự kiểm tra thật (dòng trùng
trong file bị báo nhầm thành "trùng hệ thống" vì email vừa nhập đã vào
cả hai tập) — đã sửa thứ tự: kiểm tra trùng-trong-file trước.

```
$ npm run check
lint ✓ · typecheck ✓ · depcruise ✓ (39 modules) · vitest: 10 files, 114 tests — TẤT CẢ ĐẠT
$ npm run test:coverage (cổng CI của bộ khung)
domain: lines 96.47% (cổng ≥80), functions 100% (cổng ≥80), branches 82.96% (cổng ≥70)
```

**Chạy thật bằng curl** (server thật cổng 3100, file dữ liệu tạm
`/tmp/mini-hrm-import/hrm.json`, đăng nhập admin@demo.com): file CSV mẫu
7 dòng dữ liệu — 2 dòng tốt, 5 dòng lỗi (trùng email hệ thống, phòng ban
không tồn tại, ngày 30/02/2026, thiếu email, trùng email trong file):

```
$ curl -b admin.txt 'http://localhost:3100/api/employees?pageSize=1'
{"total":20,...}                                          <- TRƯỚC khi nhập

$ curl -b admin.txt -X POST http://localhost:3100/api/employees/import \
    -H 'Content-Type: application/json' -d @payload.json   (payload chứa CSV mẫu)
{"totalRows":7,"importedCount":2,"errorCount":5,
 "imported":[{"code":"NV021","fullName":"Nguyễn Nhập Tốt Một","email":"tot.mot@demo.com"},
             {"code":"NV022","fullName":"Trần Nhập Tốt Hai","email":"tot.hai@demo.com"}],
 "errors":[{"line":4,"email":"an.nguyen@demo.com",
            "reasons":["Email đã tồn tại trong hệ thống (NV001) — bỏ qua, không ghi đè"]},
           {"line":5,"email":"khong.phong@demo.com",
            "reasons":["Phòng ban không tồn tại: \"Phòng Ma\""]},
           {"line":6,"email":"ngay.hong@demo.com",
            "reasons":["Ngày vào làm không hợp lệ: \"30/02/2026\""]},
           {"line":7,"email":"","reasons":["Thiếu email"]},
           {"line":8,"email":"tot.mot@demo.com",
            "reasons":["Email trùng với dòng 2 trong cùng file — bỏ qua"]}]}

$ curl -b admin.txt 'http://localhost:3100/api/employees?pageSize=1'
{"total":22,...}                        <- SAU: tăng đúng 2 = số dòng tốt

$ curl -b admin.txt http://localhost:3100/api/employees/NV022
phong: Kế toán | vao lam: 2026-02-05 | luong: 12000000
       <- ngày 05/02/2026 đã chuẩn hoá, lương "12.000.000" đã hiểu đúng

$ curl -b admin.txt http://localhost:3100/api/employees/NV001
Nguyễn Văn An | phong: Kỹ thuật | luong: 12750000
       <- hồ sơ cũ nguyên vẹn, dòng trùng email KHÔNG ghi đè

$ curl -b emp.txt -X POST http://localhost:3100/api/employees/import (tài khoản nhân viên)
HTTP 403
```

Server đã tắt sau khi chạy xong (kiểm chứng cổng 3100 không còn trả lời).
