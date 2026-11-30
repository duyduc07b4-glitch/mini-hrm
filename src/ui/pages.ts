// Lớp UI — các trang HTML tĩnh của Mini HRM (giao diện tiếng Việt theo spec).
import type { PublicUser } from "../domain/authService.js";

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f4f6f8; color: #1c2733; }
  header.topbar { display: flex; align-items: center; gap: 16px; background: #14532d; color: #fff; padding: 10px 20px; flex-wrap: wrap; }
  header.topbar .app-name { font-weight: 700; font-size: 18px; }
  header.topbar nav { display: flex; gap: 6px; flex-wrap: wrap; }
  header.topbar nav button { background: transparent; border: 1px solid rgba(255,255,255,.4); color: #fff; border-radius: 6px; padding: 5px 10px; cursor: pointer; }
  header.topbar .spacer { flex: 1; }
  main { max-width: 1080px; margin: 0 auto; padding: 18px; }
  .card { background: #fff; border-radius: 10px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.08); margin-bottom: 16px; }
  .stats { display: flex; gap: 16px; flex-wrap: wrap; }
  .stat { flex: 1; min-width: 160px; text-align: center; }
  .stat .num { font-size: 34px; font-weight: 700; color: #14532d; }
  table { width: 100%; border-collapse: collapse; background: #fff; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e3e8ee; text-align: left; font-size: 14px; }
  th { background: #eef3f0; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .badge-green { background: #d9f2e2; color: #14632f; }
  .badge-yellow { background: #fdf0c3; color: #7a5b00; }
  .badge-gray { background: #e2e6ea; color: #4a5560; }
  .avatar { display: inline-flex; width: 28px; height: 28px; border-radius: 50%; background: #14532d; color: #fff; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; vertical-align: middle; }
  .filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
  input, select, textarea { padding: 8px; border: 1px solid #c3ccd4; border-radius: 6px; font-size: 14px; }
  button { padding: 7px 12px; border: 1px solid #b9c4cd; background: #fff; border-radius: 6px; cursor: pointer; font-size: 14px; }
  button.primary { background: #14532d; color: #fff; border-color: #14532d; }
  .actions button { padding: 4px 8px; font-size: 13px; }
  .empty { text-align: center; color: #66727e; padding: 22px; }
  .field { margin-bottom: 12px; display: flex; flex-direction: column; gap: 4px; max-width: 440px; }
  .field-error { color: #c0392b; font-size: 13px; min-height: 16px; }
  .form-error { color: #c0392b; font-weight: 600; margin-bottom: 10px; }
  .bar-row { display: flex; align-items: center; gap: 10px; margin: 6px 0; }
  .bar-label { width: 110px; font-size: 14px; }
  .bar-track { flex: 1; background: #e8eeeb; border-radius: 6px; height: 18px; }
  .bar-fill { background: #2e9e5b; height: 18px; border-radius: 6px; }
  .bar-count { width: 30px; text-align: right; font-weight: 600; }
  .detail-row { display: flex; gap: 14px; padding: 7px 0; border-bottom: 1px solid #eef1f4; }
  .detail-label { width: 150px; color: #5a6a76; font-size: 14px; }
  #toast { position: fixed; right: 18px; bottom: 18px; background: #14532d; color: #fff; padding: 12px 18px; border-radius: 8px; display: none; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
  .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; }
  .login-box { background: #fff; padding: 28px; border-radius: 12px; width: 360px; max-width: 92vw; box-shadow: 0 6px 24px rgba(0,0,0,.12); }
  .login-box h1 { font-size: 20px; margin: 0 0 4px; color: #14532d; }
  .login-box .field { max-width: none; }
  .role-employee .admin-only { display: none !important; }
  @media (max-width: 720px) { th, td { font-size: 12px; padding: 6px; } .bar-label { width: 80px; } }
`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function loginPageHtml(options?: {
  errorMessage?: string;
  fieldErrors?: Record<string, string>;
  email?: string;
}): string {
  const fieldErrors = options?.fieldErrors ?? {};
  const errorBlock = options?.errorMessage
    ? `<div class="form-error">${escapeHtml(options.errorMessage)}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Đăng nhập — Mini HRM</title>
<style>${CSS}</style>
</head>
<body>
<div class="login-wrap">
  <form class="login-box" method="post" action="/login">
    <h1>Mini HRM – Quản lý nhân viên</h1>
    <p>Đăng nhập để tiếp tục</p>
    ${errorBlock}
    <div class="field">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" value="${escapeHtml(options?.email ?? "")}" autocomplete="username">
      <div class="field-error">${escapeHtml(fieldErrors.email ?? "")}</div>
    </div>
    <div class="field">
      <label for="password">Mật khẩu</label>
      <input id="password" name="password" type="password" autocomplete="current-password">
      <div class="field-error">${escapeHtml(fieldErrors.password ?? "")}</div>
    </div>
    <label><input type="checkbox" name="remember" value="1"> Ghi nhớ đăng nhập</label>
    <div style="margin-top:14px">
      <button class="primary" type="submit" style="width:100%">Đăng nhập</button>
    </div>
    <p style="color:#66727e;font-size:13px">Tài khoản demo: admin@demo.com / admin123</p>
  </form>
</div>
</body>
</html>`;
}

export function appPageHtml(user: PublicUser): string {
  const userJson = JSON.stringify(user).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mini HRM – Quản lý nhân viên</title>
<style>${CSS}</style>
<script>window.__USER__ = ${userJson};</script>
</head>
<body>
<header class="topbar">
  <span class="app-name">Mini HRM</span>
  <nav>
    <button onclick="showSection('dashboard')">Tổng quan</button>
    <button onclick="showSection('employees')">Nhân viên</button>
    <button onclick="showSection('departments')">Phòng ban</button>
    <button onclick="showSection('leave')">Nghỉ phép</button>
    <button onclick="showSection('attendance')">Chấm công</button>
    <button onclick="showSection('attendance-report')">Báo cáo tháng</button>
    <button onclick="showSection('change-password')">Đổi mật khẩu</button>
  </nav>
  <span class="spacer"></span>
  <span>${escapeHtml(user.displayName)} (${escapeHtml(user.email)})</span>
  <button onclick="logout()">Đăng xuất</button>
</header>
<main>
  <section id="sec-dashboard">
    <div class="stats">
      <div class="card stat"><div class="num" id="stat-employees">–</div><div>Tổng số nhân viên</div></div>
      <div class="card stat"><div class="num" id="stat-departments">–</div><div>Tổng số phòng ban</div></div>
      <div class="card stat"><div class="num" id="stat-pending-leave">–</div><div>Đơn nghỉ chờ duyệt</div></div>
      <div class="card stat"><div class="num" id="stat-leave-used">–</div><div>Ngày phép đã dùng (năm nay)</div></div>
      <div class="card stat"><div class="num" id="stat-leave-remaining">–</div><div>Ngày phép còn lại (năm nay)</div></div>
    </div>
    <div class="card">
      <h3>Nhân viên theo phòng ban</h3>
      <div id="chart"></div>
    </div>
  </section>

  <section id="sec-employees" style="display:none">
    <div class="filters">
      <input id="f-search" type="search" placeholder="Tìm theo họ tên, mã NV, email" style="flex:1;min-width:200px">
      <select id="f-department"></select>
      <select id="f-status">
        <option value="">Tất cả trạng thái</option>
        <option value="active">Đang làm việc</option>
        <option value="probation">Thử việc</option>
        <option value="resigned">Đã nghỉ việc</option>
      </select>
      <button class="primary admin-only" onclick="openEmployeeForm(null)">+ Thêm nhân viên</button>
      <a id="btn-export" href="/api/employees/export.csv"><button type="button">Xuất CSV</button></a>
    </div>
    <table>
      <thead><tr><th>Mã NV</th><th>Họ tên</th><th>Email</th><th>Số điện thoại</th><th>Phòng ban</th><th>Chức vụ</th><th>Ngày vào làm</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody id="emp-tbody"></tbody>
    </table>
    <div style="display:flex;gap:10px;align-items:center;margin-top:10px">
      <button onclick="empState.page=Math.max(1,empState.page-1);loadEmployees()">← Trước</button>
      <span id="page-info"></span>
      <button onclick="empState.page=Math.min(empState.totalPages,empState.page+1);loadEmployees()">Sau →</button>
    </div>
    <div class="card admin-only" style="margin-top:16px">
      <h3>Nhập nhân viên từ CSV</h3>
      <p style="font-size:14px;color:#5a6a76">Dòng đầu là tiêu đề. Cột bắt buộc: <b>Họ tên, Email, Phòng ban</b> (ghi tên hoặc mã phòng). Cột tuỳ chọn: Chức danh, Ngày vào làm (YYYY-MM-DD hoặc DD/MM/YYYY), Lương. Chỉ các dòng hợp lệ mới được nhập; email trùng sẽ bị bỏ qua (không ghi đè) và báo cáo sẽ liệt kê rõ từng dòng lỗi kèm lý do.</p>
      <div class="field" style="max-width:none">
        <label for="imp-csv">Nội dung CSV</label>
        <textarea id="imp-csv" rows="7" style="width:100%" placeholder="Họ tên,Email,Phòng ban,Chức danh,Ngày vào làm,Lương"></textarea>
      </div>
      <div class="field">
        <label for="imp-file">Hoặc chọn file .csv từ máy</label>
        <input id="imp-file" type="file" accept=".csv,text/csv,text/plain">
      </div>
      <button class="primary" onclick="importEmployees()">Nhập nhân viên</button>
      <div id="imp-result" style="margin-top:12px"></div>
    </div>
  </section>

  <section id="sec-employee-form" style="display:none">
    <div class="card">
      <h3 id="form-title">Thêm nhân viên</h3>
      <input type="hidden" id="ef-id">
      <div class="field"><label>Họ tên (*)</label><input id="ef-fullName"><div class="field-error" id="err-fullName"></div></div>
      <div class="field"><label>Email (*)</label><input id="ef-email"><div class="field-error" id="err-email"></div></div>
      <div class="field"><label>Số điện thoại</label><input id="ef-phone"></div>
      <div class="field"><label>Ngày sinh</label><input id="ef-dateOfBirth" type="date"></div>
      <div class="field"><label>Giới tính</label><select id="ef-gender"><option value="male">Nam</option><option value="female">Nữ</option></select></div>
      <div class="field"><label>Địa chỉ</label><input id="ef-address"></div>
      <div class="field"><label>Phòng ban (*)</label><select id="ef-departmentId"></select><div class="field-error" id="err-departmentId"></div></div>
      <div class="field"><label>Chức vụ</label><input id="ef-position"></div>
      <div class="field"><label>Ngày vào làm</label><input id="ef-startDate" type="date"></div>
      <div class="field"><label>Mức lương</label><input id="ef-salary" type="number" min="0"></div>
      <div class="field"><label>Tổng số ngày phép năm</label><input id="ef-annualLeaveDays" type="number" min="0" max="366" step="1"><div class="field-error" id="err-annualLeaveDays"></div></div>
      <div class="field"><label>Trạng thái</label><select id="ef-status"><option value="active">Đang làm việc</option><option value="probation">Thử việc</option><option value="resigned">Đã nghỉ việc</option></select></div>
      <button class="primary" onclick="saveEmployee()">Lưu</button>
      <button onclick="showSection('employees')">Hủy</button>
    </div>
  </section>

  <section id="sec-employee-detail" style="display:none">
    <div class="card">
      <h3>Hồ sơ nhân viên</h3>
      <div id="detail-body"></div>
      <button onclick="showSection('employees')" style="margin-top:12px">← Quay về danh sách</button>
    </div>
  </section>

  <section id="sec-departments" style="display:none">
    <button class="primary admin-only" onclick="openDepartmentForm(null)" style="margin-bottom:12px">+ Thêm phòng ban</button>
    <div class="card" id="dept-form" style="display:none">
      <input type="hidden" id="df-id">
      <div class="field"><label>Tên phòng ban (*)</label><input id="df-name"></div>
      <div class="field"><label>Mô tả</label><input id="df-description"></div>
      <div class="field"><label>Trưởng phòng</label><input id="df-managerName"></div>
      <button class="primary" onclick="saveDepartment()">Lưu</button>
      <button onclick="document.getElementById('dept-form').style.display='none'">Hủy</button>
    </div>
    <table>
      <thead><tr><th>Mã phòng</th><th>Tên phòng</th><th>Mô tả</th><th>Trưởng phòng</th><th>Số nhân viên</th><th>Thao tác</th></tr></thead>
      <tbody id="dept-tbody"></tbody>
    </table>
  </section>

  <section id="sec-leave" style="display:none">
    <div class="card">
      <h3>Tạo đơn nghỉ phép</h3>
      <p id="leave-balance">Số ngày phép còn lại: –</p>
      <div class="field admin-only"><label>Nhân viên</label><select id="lf-employeeId"></select></div>
      <div class="field"><label>Ngày bắt đầu</label><input id="lf-startDate" type="date"></div>
      <div class="field"><label>Ngày kết thúc</label><input id="lf-endDate" type="date"></div>
      <div class="field"><label>Lý do</label><input id="lf-reason"></div>
      <button class="primary" onclick="createLeave()">Gửi đơn</button>
    </div>
    <table>
      <thead><tr><th>Mã NV</th><th>Họ tên</th><th>Từ ngày</th><th>Đến ngày</th><th>Số ngày</th><th>Lý do</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody id="leave-tbody"></tbody>
    </table>
  </section>

  <section id="sec-attendance" style="display:none">
    <div class="card">
      <h3>Chấm công hôm nay</h3>
      <div class="field admin-only"><label>Nhân viên</label><select id="af-employeeId"></select></div>
      <button class="primary" onclick="doAttendance('check-in')">Chấm công vào</button>
      <button onclick="doAttendance('check-out')">Chấm công ra</button>
    </div>
    <div class="filters">
      <label>Ngày: <input id="af-date" type="date" onchange="loadAttendance()"></label>
    </div>
    <table>
      <thead><tr><th>Mã NV</th><th>Họ tên</th><th>Ngày</th><th>Giờ vào</th><th>Giờ ra</th></tr></thead>
      <tbody id="att-tbody"></tbody>
    </table>
  </section>

  <section id="sec-attendance-report" style="display:none">
    <div class="filters">
      <label>Tháng: <input id="rp-month" type="month" onchange="loadAttendanceReport()"></label>
      <a id="btn-report-export" href="/api/attendance/report.csv"><button type="button">Xuất CSV</button></a>
    </div>
    <table>
      <thead><tr><th>Mã NV</th><th>Họ tên</th><th>Phòng ban</th><th>Số ngày công</th><th>Số ngày đi muộn</th><th>Tổng giờ làm</th></tr></thead>
      <tbody id="report-tbody"></tbody>
    </table>
  </section>

  <section id="sec-change-password" style="display:none">
    <div class="card">
      <h3>Đổi mật khẩu</h3>
      <div class="field"><label>Mật khẩu hiện tại</label><input id="cp-current" type="password" autocomplete="current-password"><div class="field-error" id="cp-err-currentPassword"></div></div>
      <div class="field"><label>Mật khẩu mới (ít nhất 8 ký tự)</label><input id="cp-new" type="password" autocomplete="new-password"><div class="field-error" id="cp-err-newPassword"></div></div>
      <div class="field"><label>Nhập lại mật khẩu mới</label><input id="cp-confirm" type="password" autocomplete="new-password"><div class="field-error" id="cp-err-confirmPassword"></div></div>
      <button class="primary" onclick="changePassword()">Đổi mật khẩu</button>
    </div>
  </section>
</main>
<div id="toast"></div>
<script src="/app.js"></script>
</body>
</html>`;
}
