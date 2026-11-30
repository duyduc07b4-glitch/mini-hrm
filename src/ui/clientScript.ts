// Script phía trình duyệt cho trang app — viết bằng JS thuần (chuỗi ký tự),
// gọi REST API của chính server này. Không dùng template literal để tránh
// xung đột khi nhúng vào file TypeScript.

export const CLIENT_JS = `
'use strict';
var user = window.__USER__;
var empState = { page: 1, totalPages: 1 };
var STATUS_LABEL = { active: 'Đang làm việc', probation: 'Thử việc', resigned: 'Đã nghỉ việc' };
var STATUS_CLASS = { active: 'badge-green', probation: 'badge-yellow', resigned: 'badge-gray' };
var LEAVE_LABEL = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' };

function el(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function api(path, opts) {
  return fetch(path, opts).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { throw j; }
      return j;
    });
  });
}
function toast(msg) {
  var t = el('toast');
  t.textContent = msg;
  t.style.display = 'block';
  setTimeout(function () { t.style.display = 'none'; }, 2600);
}
function showSection(name) {
  ['dashboard', 'employees', 'employee-form', 'employee-detail', 'departments', 'leave', 'attendance', 'attendance-report', 'change-password']
    .forEach(function (s) { el('sec-' + s).style.display = s === name ? 'block' : 'none'; });
  if (name === 'dashboard') loadDashboard();
  if (name === 'employees') loadEmployees();
  if (name === 'departments') loadDepartments();
  if (name === 'leave') loadLeave();
  if (name === 'attendance') loadAttendance();
  if (name === 'attendance-report') loadAttendanceReport();
}

/* ---------- Dashboard ---------- */
function loadDashboard() {
  api('/api/dashboard').then(function (d) {
    el('stat-employees').textContent = d.totalEmployees;
    el('stat-departments').textContent = d.totalDepartments;
    el('stat-pending-leave').textContent = d.pendingLeaveRequests;
    el('stat-leave-used').textContent = d.leaveUsedDays;
    el('stat-leave-remaining').textContent = d.leaveRemainingDays;
    var max = 1;
    d.perDepartment.forEach(function (p) { if (p.count > max) max = p.count; });
    el('chart').innerHTML = d.perDepartment.map(function (p) {
      var w = Math.round(p.count / max * 100);
      return '<div class="bar-row"><span class="bar-label">' + esc(p.name) + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + w + '%"></div></div>' +
        '<span class="bar-count">' + p.count + '</span></div>';
    }).join('');
  }).catch(function () { toast('Không tải được số liệu tổng quan'); });
}

/* ---------- Nhân viên ---------- */
function filterParams() {
  var q = new URLSearchParams();
  var s = el('f-search').value.trim();
  if (s) q.set('search', s);
  if (el('f-department').value) q.set('departmentId', el('f-department').value);
  if (el('f-status').value) q.set('status', el('f-status').value);
  return q;
}
function initials(name) {
  var parts = String(name).trim().split(/\\s+/);
  return (parts[0] ? parts[0][0] : '') + (parts.length > 1 ? parts[parts.length - 1][0] : '');
}
function loadEmployees() {
  var q = filterParams();
  q.set('page', String(empState.page));
  api('/api/employees?' + q.toString()).then(function (p) {
    empState.totalPages = p.totalPages;
    empState.page = p.page;
    var tbody = el('emp-tbody');
    if (p.items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty">Không tìm thấy nhân viên nào</td></tr>';
    } else {
      tbody.innerHTML = p.items.map(function (e) {
        return '<tr>' +
          '<td>' + esc(e.code) + '</td>' +
          '<td><span class="avatar">' + esc(initials(e.fullName)) + '</span> ' + esc(e.fullName) + '</td>' +
          '<td>' + esc(e.email) + '</td>' +
          '<td>' + esc(e.phone) + '</td>' +
          '<td>' + esc(e.departmentName) + '</td>' +
          '<td>' + esc(e.position) + '</td>' +
          '<td>' + esc(e.startDate) + '</td>' +
          '<td><span class="badge ' + STATUS_CLASS[e.status] + '">' + STATUS_LABEL[e.status] + '</span></td>' +
          '<td class="actions">' +
            '<button onclick="viewEmployee(\\'' + e.id + '\\')">Xem</button> ' +
            '<button class="admin-only" onclick="editEmployee(\\'' + e.id + '\\')">Sửa</button> ' +
            '<button class="admin-only" onclick="deleteEmployee(\\'' + e.id + '\\')">Xóa</button>' +
          '</td></tr>';
      }).join('');
    }
    el('page-info').textContent = 'Trang ' + p.page + '/' + p.totalPages + ' — tổng ' + p.total + ' nhân viên';
    el('btn-export').href = '/api/employees/export.csv?' + filterParams().toString();
  }).catch(function () { toast('Không tải được danh sách nhân viên'); });
}
function viewEmployee(id) {
  api('/api/employees/' + id).then(function (e) {
    var rows = [
      ['Mã NV', e.code], ['Họ tên', e.fullName], ['Email', e.email], ['Số điện thoại', e.phone],
      ['Ngày sinh', e.dateOfBirth], ['Giới tính', e.gender === 'male' ? 'Nam' : 'Nữ'],
      ['Địa chỉ', e.address], ['Phòng ban', e.departmentName], ['Chức vụ', e.position],
      ['Ngày vào làm', e.startDate], ['Mức lương', Number(e.salary).toLocaleString('vi-VN') + ' đ'],
      ['Trạng thái', STATUS_LABEL[e.status]],
      ['Tổng ngày phép năm', (e.annualLeaveDays == null ? 10 : e.annualLeaveDays) + ' ngày']
    ];
    el('detail-body').innerHTML = rows.map(function (r) {
      return '<div class="detail-row"><span class="detail-label">' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>';
    }).join('');
    showSection('employee-detail');
    var year = new Date().getFullYear();
    api('/api/leave/balance?year=' + year + '&employeeId=' + encodeURIComponent(id)).then(function (b) {
      var extra = [
        ['Đã dùng năm ' + b.year, b.used + ' ngày'],
        ['Còn lại năm ' + b.year, b.remaining + ' ngày']
      ];
      el('detail-body').innerHTML += extra.map(function (r) {
        return '<div class="detail-row"><span class="detail-label">' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>';
      }).join('');
    }).catch(function () { /* Không tải được số dư phép thì hồ sơ vẫn hiện đủ phần chính */ });
  }).catch(function (err) { alert(err.message || 'Không xem được hồ sơ'); });
}
function fillDepartmentSelect(select, allowEmpty, emptyLabel) {
  return api('/api/departments').then(function (list) {
    var html = allowEmpty ? '<option value="">' + emptyLabel + '</option>' : '';
    html += list.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('');
    select.innerHTML = html;
  });
}
function openEmployeeForm(emp) {
  el('ef-id').value = emp ? emp.id : '';
  el('ef-fullName').value = emp ? emp.fullName : '';
  el('ef-email').value = emp ? emp.email : '';
  el('ef-phone').value = emp ? emp.phone : '';
  el('ef-dateOfBirth').value = emp ? emp.dateOfBirth : '';
  el('ef-gender').value = emp ? emp.gender : 'male';
  el('ef-address').value = emp ? emp.address : '';
  el('ef-position').value = emp ? emp.position : '';
  el('ef-startDate').value = emp ? emp.startDate : '';
  el('ef-salary').value = emp ? emp.salary : '';
  el('ef-annualLeaveDays').value = emp ? (emp.annualLeaveDays == null ? 10 : emp.annualLeaveDays) : 10;
  el('ef-status').value = emp ? emp.status : 'active';
  el('form-title').textContent = emp ? 'Sửa nhân viên' : 'Thêm nhân viên';
  clearFieldErrors();
  fillDepartmentSelect(el('ef-departmentId'), false, '').then(function () {
    if (emp) el('ef-departmentId').value = emp.departmentId;
    showSection('employee-form');
  });
}
function editEmployee(id) {
  api('/api/employees/' + id).then(openEmployeeForm).catch(function (err) { alert(err.message || 'Không tải được hồ sơ'); });
}
function clearFieldErrors() {
  ['fullName', 'email', 'departmentId', 'annualLeaveDays'].forEach(function (f) {
    var n = el('err-' + f);
    if (n) n.textContent = '';
  });
}
function showFieldErrors(fields) {
  clearFieldErrors();
  Object.keys(fields).forEach(function (f) {
    var n = el('err-' + f);
    if (n) n.textContent = fields[f];
  });
}
function saveEmployee() {
  var id = el('ef-id').value;
  var payload = {
    fullName: el('ef-fullName').value,
    email: el('ef-email').value,
    phone: el('ef-phone').value,
    dateOfBirth: el('ef-dateOfBirth').value,
    gender: el('ef-gender').value,
    address: el('ef-address').value,
    departmentId: el('ef-departmentId').value,
    position: el('ef-position').value,
    startDate: el('ef-startDate').value,
    salary: Number(el('ef-salary').value || 0),
    annualLeaveDays: el('ef-annualLeaveDays').value === '' ? undefined : Number(el('ef-annualLeaveDays').value),
    status: el('ef-status').value
  };
  var path = id ? '/api/employees/' + id : '/api/employees';
  fetch(path, {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) {
        if (j.fields) showFieldErrors(j.fields);
        else alert(j.message || 'Không lưu được');
        return;
      }
      showSection('employees');
      toast('Lưu thành công');
    });
  });
}
function deleteEmployee(id) {
  if (!confirm('Bạn có chắc muốn xóa nhân viên này?')) return;
  fetch('/api/employees/' + id, { method: 'DELETE' }).then(function (r) {
    if (!r.ok) { alert('Không xóa được nhân viên'); return; }
    loadEmployees();
    toast('Đã xóa nhân viên');
  });
}
function importEmployees() {
  var csv = el('imp-csv').value;
  if (!csv.trim()) { alert('Hãy dán nội dung CSV hoặc chọn file .csv trước'); return; }
  fetch('/api/employees/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csv: csv })
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) {
        el('imp-result').innerHTML = '<div class="form-error">' +
          esc((j.fields && j.fields.csv) || j.message || 'Không nhập được CSV') + '</div>';
        return;
      }
      var html = '<p><b>Đã nhập ' + j.importedCount + '/' + j.totalRows + ' dòng</b>';
      if (j.errorCount > 0) html += ' — <b>' + j.errorCount + ' dòng lỗi</b> (không được nhập):';
      html += '</p>';
      if (j.imported.length > 0) {
        html += '<p>Đã thêm: ' + j.imported.map(function (e) { return esc(e.code); }).join(', ') + '</p>';
      }
      if (j.errors.length > 0) {
        html += '<table><thead><tr><th>Dòng</th><th>Email</th><th>Lý do</th></tr></thead><tbody>' +
          j.errors.map(function (e) {
            return '<tr><td>' + e.line + '</td><td>' + esc(e.email) + '</td><td>' +
              e.reasons.map(esc).join('; ') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      el('imp-result').innerHTML = html;
      empState.page = 1;
      loadEmployees();
      toast('Nhập CSV xong: ' + j.importedCount + ' nhân viên mới');
    });
  }).catch(function () { alert('Không nhập được CSV'); });
}

/* ---------- Phòng ban ---------- */
function loadDepartments() {
  api('/api/departments').then(function (list) {
    el('dept-tbody').innerHTML = list.map(function (d) {
      return '<tr><td>' + esc(d.code) + '</td><td>' + esc(d.name) + '</td><td>' + esc(d.description) + '</td>' +
        '<td>' + esc(d.managerName) + '</td><td>' + d.headcount + '</td>' +
        '<td class="actions"><button class="admin-only" onclick="editDepartment(\\'' + d.id + '\\')">Sửa</button> ' +
        '<button class="admin-only" onclick="deleteDepartment(\\'' + d.id + '\\')">Xóa</button></td></tr>';
    }).join('');
  }).catch(function () { toast('Không tải được danh sách phòng ban'); });
}
function openDepartmentForm(dept) {
  el('df-id').value = dept ? dept.id : '';
  el('df-name').value = dept ? dept.name : '';
  el('df-description').value = dept ? dept.description : '';
  el('df-managerName').value = dept ? dept.managerName : '';
  el('dept-form').style.display = 'block';
}
function editDepartment(id) {
  api('/api/departments').then(function (list) {
    var dept = list.filter(function (d) { return d.id === id; })[0];
    if (dept) openDepartmentForm(dept);
  });
}
function saveDepartment() {
  var id = el('df-id').value;
  var payload = {
    name: el('df-name').value,
    description: el('df-description').value,
    managerName: el('df-managerName').value
  };
  fetch(id ? '/api/departments/' + id : '/api/departments', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { alert(j.fields && j.fields.name ? j.fields.name : (j.message || 'Không lưu được')); return; }
      el('dept-form').style.display = 'none';
      loadDepartments();
      fillDepartmentSelect(el('f-department'), true, 'Tất cả phòng ban');
      toast('Lưu thành công');
    });
  });
}
function deleteDepartment(id) {
  if (!confirm('Bạn có chắc muốn xóa phòng ban này?')) return;
  fetch('/api/departments/' + id, { method: 'DELETE' }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { alert(j.message || 'Không xóa được phòng ban'); return; }
      loadDepartments();
      toast('Đã xóa phòng ban');
    });
  });
}

/* ---------- Nghỉ phép ---------- */
function fillEmployeeSelect(select) {
  return api('/api/employees?pageSize=200').then(function (p) {
    select.innerHTML = p.items.map(function (e) {
      return '<option value="' + e.id + '">' + esc(e.code + ' — ' + e.fullName) + '</option>';
    }).join('');
    if (user.role === 'employee' && user.employeeId) select.value = user.employeeId;
  });
}
function loadLeave() {
  fillEmployeeSelect(el('lf-employeeId')).then(function () {
    var employeeId = user.role === 'employee' ? user.employeeId : el('lf-employeeId').value;
    var year = new Date().getFullYear();
    api('/api/leave/balance?year=' + year + (employeeId ? '&employeeId=' + encodeURIComponent(employeeId) : '')).then(function (b) {
      el('leave-balance').textContent = 'Số ngày phép còn lại năm ' + b.year + ': ' + b.remaining + '/' + b.allowance + ' ngày (đã dùng ' + b.used + ')';
    }).catch(function () { el('leave-balance').textContent = 'Số ngày phép còn lại: –'; });
  });
  api('/api/leave').then(function (list) {
    el('leave-tbody').innerHTML = list.map(function (r) {
      var actions = '';
      if (user.role === 'admin' && r.status === 'pending') {
        actions = '<button onclick="decideLeave(\\'' + r.id + '\\', \\'approved\\')">Duyệt</button> ' +
          '<button onclick="decideLeave(\\'' + r.id + '\\', \\'rejected\\')">Từ chối</button>';
      }
      return '<tr><td>' + esc(r.employeeCode) + '</td><td>' + esc(r.employeeName) + '</td>' +
        '<td>' + esc(r.startDate) + '</td><td>' + esc(r.endDate) + '</td><td>' + r.days + ' ngày</td><td>' + esc(r.reason) + '</td>' +
        '<td>' + LEAVE_LABEL[r.status] + '</td><td class="actions">' + actions + '</td></tr>';
    }).join('');
  }).catch(function () { toast('Không tải được danh sách đơn nghỉ'); });
}
function createLeave() {
  var payload = {
    employeeId: user.role === 'employee' ? user.employeeId : el('lf-employeeId').value,
    startDate: el('lf-startDate').value,
    endDate: el('lf-endDate').value,
    reason: el('lf-reason').value
  };
  fetch('/api/leave', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { alert(j.fields ? Object.values(j.fields).join('; ') : (j.message || 'Không tạo được đơn')); return; }
      loadLeave();
      toast('Đã tạo đơn nghỉ phép');
    });
  });
}
function decideLeave(id, decision) {
  fetch('/api/leave/' + id + '/decide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision: decision })
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { alert(j.message || 'Không xử lý được đơn'); return; }
      loadLeave();
      toast(decision === 'approved' ? 'Đã duyệt đơn' : 'Đã từ chối đơn');
    });
  });
}

/* ---------- Chấm công ---------- */
function todayStr() { return new Date().toISOString().slice(0, 10); }
function timeStr() {
  var d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function loadAttendance() {
  fillEmployeeSelect(el('af-employeeId'));
  var date = el('af-date').value || todayStr();
  el('af-date').value = date;
  api('/api/attendance?date=' + date).then(function (list) {
    el('att-tbody').innerHTML = list.map(function (r) {
      return '<tr><td>' + esc(r.employeeCode) + '</td><td>' + esc(r.employeeName) + '</td>' +
        '<td>' + esc(r.date) + '</td><td>' + esc(r.checkIn) + '</td><td>' + esc(r.checkOut || '—') + '</td></tr>';
    }).join('');
  }).catch(function () { toast('Không tải được dữ liệu chấm công'); });
}
function doAttendance(kind) {
  var employeeId = user.role === 'employee' ? user.employeeId : el('af-employeeId').value;
  fetch('/api/attendance/' + kind, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employeeId: employeeId, date: todayStr(), time: timeStr() })
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) { alert(j.message || 'Không chấm công được'); return; }
      loadAttendance();
      toast(kind === 'check-in' ? 'Đã chấm công vào' : 'Đã chấm công ra');
    });
  });
}

/* ---------- Báo cáo chấm công tháng ---------- */
function loadAttendanceReport() {
  var month = el('rp-month').value || todayStr().slice(0, 7);
  el('rp-month').value = month;
  el('btn-report-export').href = '/api/attendance/report.csv?month=' + month;
  api('/api/attendance/report?month=' + month).then(function (rows) {
    if (rows.length === 0) {
      el('report-tbody').innerHTML = '<tr><td colspan="6" class="empty">Không có dữ liệu báo cáo cho tháng này</td></tr>';
      return;
    }
    el('report-tbody').innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(r.employeeCode) + '</td><td>' + esc(r.employeeName) + '</td>' +
        '<td>' + esc(r.departmentName) + '</td><td>' + r.daysPresent + '</td><td>' + r.lateDays + '</td>' +
        '<td>' + Number(r.totalWorkHours).toFixed(2) + '</td></tr>';
    }).join('');
  }).catch(function () { toast('Không tải được báo cáo chấm công'); });
}

/* ---------- Đổi mật khẩu ---------- */
function changePassword() {
  ['currentPassword', 'newPassword', 'confirmPassword'].forEach(function (f) {
    el('cp-err-' + f).textContent = '';
  });
  var payload = {
    currentPassword: el('cp-current').value,
    newPassword: el('cp-new').value,
    confirmPassword: el('cp-confirm').value
  };
  fetch('/api/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(function (r) {
    return r.json().then(function (j) {
      if (!r.ok) {
        if (j.fields) {
          Object.keys(j.fields).forEach(function (f) {
            var n = el('cp-err-' + f);
            if (n) n.textContent = j.fields[f];
          });
        } else {
          alert(j.message || 'Không đổi được mật khẩu');
        }
        return;
      }
      el('cp-current').value = '';
      el('cp-new').value = '';
      el('cp-confirm').value = '';
      toast('Đổi mật khẩu thành công');
    });
  }).catch(function () { alert('Không đổi được mật khẩu'); });
}

/* ---------- Khởi động ---------- */
function logout() {
  fetch('/api/logout', { method: 'POST' }).then(function () { window.location.href = '/login'; });
}
document.addEventListener('DOMContentLoaded', function () {
  if (user.role === 'employee') document.body.classList.add('role-employee');
  fillDepartmentSelect(el('f-department'), true, 'Tất cả phòng ban');
  ['f-search'].forEach(function (id) {
    el(id).addEventListener('input', function () { empState.page = 1; loadEmployees(); });
  });
  ['f-department', 'f-status'].forEach(function (id) {
    el(id).addEventListener('change', function () { empState.page = 1; loadEmployees(); });
  });
  var impFile = el('imp-file');
  if (impFile) {
    impFile.addEventListener('change', function () {
      var file = impFile.files && impFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { el('imp-csv').value = String(reader.result || ''); };
      reader.readAsText(file);
    });
  }
  showSection('dashboard');
});
`;
