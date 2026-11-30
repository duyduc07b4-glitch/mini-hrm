// Kiểm tra ở tầng HTTP (handlers): luật 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14,
// 15, 20, 23, 24, 25, 26 ở mức giao diện + luồng nghỉ phép/chấm công qua API.
import { AttendanceService } from "../domain/attendanceService.js";
import { AuthService } from "../domain/authService.js";
import { DashboardService } from "../domain/dashboardService.js";
import { DepartmentService } from "../domain/departmentService.js";
import { EmployeeService } from "../domain/employeeService.js";
import {
  FakeHrmRepository,
  FakeSessionManager,
  fakeHasher,
} from "../domain/fakeRepo.js";
import { LeaveService } from "../domain/leaveService.js";
import { buildSeedState } from "../domain/seed.js";
import { CLIENT_JS } from "./clientScript.js";
import {
  handleRequest,
  type HandlerRequest,
  type Services,
} from "./handlers.js";
import { appPageHtml, loginPageHtml } from "./pages.js";

function makeServices(): Services {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return {
    auth: new AuthService(repo, fakeHasher, new FakeSessionManager()),
    employees: new EmployeeService(repo),
    departments: new DepartmentService(repo),
    dashboard: new DashboardService(repo),
    leave: new LeaveService(repo),
    attendance: new AttendanceService(repo),
  };
}

function req(
  method: string,
  rawPath: string,
  options?: { body?: Record<string, unknown>; token?: string | null },
): HandlerRequest {
  const [path, queryString] = rawPath.split("?");
  return {
    method,
    path: path ?? rawPath,
    query: new URLSearchParams(queryString ?? ""),
    body: options?.body ?? {},
    token: options?.token ?? null,
  };
}

async function loginToken(
  services: Services,
  email: string,
  password: string,
): Promise<string> {
  const res = await handleRequest(
    services,
    req("POST", "/api/login", { body: { email, password } }),
  );
  expect(res.status).toBe(200);
  const cookie = res.headers["Set-Cookie"] ?? "";
  const token = cookie.split(";")[0]?.split("=")[1];
  if (!token) {
    throw new Error("Thiếu cookie phiên đăng nhập");
  }
  return token;
}

describe("đăng nhập qua HTTP", () => {
  it("luật 3: POST /login đúng tài khoản demo -> chuyển thẳng /app và có cookie phiên", async () => {
    const services = makeServices();
    const res = await handleRequest(
      services,
      req("POST", "/login", {
        body: { email: "admin@demo.com", password: "admin123" },
      }),
    );
    expect(res.status).toBe(302);
    expect(res.headers.Location).toBe("/app");
    expect(res.headers["Set-Cookie"]).toContain("session=");
  });

  it("luật 1: POST /login sai mật khẩu -> ở lại trang login, hiện đúng câu báo lỗi", async () => {
    const services = makeServices();
    const res = await handleRequest(
      services,
      req("POST", "/login", {
        body: { email: "admin@demo.com", password: "sai" },
      }),
    );
    expect(res.status).toBe(200);
    expect(res.body).toContain("Email hoặc mật khẩu không đúng");
  });

  it("luật 2: email sai định dạng / mật khẩu trống -> lỗi hiện ngay trong form login", async () => {
    const services = makeServices();
    const badEmail = await handleRequest(
      services,
      req("POST", "/login", { body: { email: "abc", password: "x" } }),
    );
    expect(badEmail.body).toContain("Email không đúng định dạng");
    const blankPassword = await handleRequest(
      services,
      req("POST", "/login", { body: { email: "admin@demo.com", password: "" } }),
    );
    expect(blankPassword.body).toContain("Mật khẩu không được để trống");
  });

  it("luật 4: chưa đăng nhập gõ thẳng URL khác -> quay về /login; API -> 401", async () => {
    const services = makeServices();
    const page = await handleRequest(services, req("GET", "/app"));
    expect(page.status).toBe(302);
    expect(page.headers.Location).toBe("/login");
    const api = await handleRequest(services, req("GET", "/api/employees"));
    expect(api.status).toBe(401);
  });

  it("luật 25: đăng xuất xong, gõ thẳng URL màn hình khác vẫn bị đưa về /login", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const before = await handleRequest(services, req("GET", "/app", { token }));
    expect(before.status).toBe(200);
    await handleRequest(services, req("POST", "/api/logout", { token }));
    const after = await handleRequest(services, req("GET", "/app", { token }));
    expect(after.status).toBe(302);
    expect(after.headers.Location).toBe("/login");
  });
});

describe("API nhân viên qua HTTP", () => {
  it("luật 5/6/7: tìm kiếm, lọc kết hợp, phân trang 10/trang qua query", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const search = await handleRequest(
      services,
      req("GET", "/api/employees?search=Tuấn", { token }),
    );
    expect((JSON.parse(search.body) as { total: number }).total).toBe(1);
    const filtered = await handleRequest(
      services,
      req("GET", "/api/employees?departmentId=PB01&status=probation", { token }),
    );
    expect((JSON.parse(filtered.body) as { total: number }).total).toBe(2);
    const page = await handleRequest(services, req("GET", "/api/employees", { token }));
    const parsed = JSON.parse(page.body) as { items: unknown[]; total: number };
    expect(parsed.items).toHaveLength(10);
    expect(parsed.total).toBe(20);
  });

  it("luật 24: xem chi tiết -> đủ 12 trường hồ sơ", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(services, req("GET", "/api/employees/NV001", { token }));
    const detail = JSON.parse(res.body) as Record<string, unknown>;
    for (const field of [
      "code", "fullName", "email", "phone", "dateOfBirth", "gender",
      "address", "departmentName", "position", "startDate", "salary", "status",
    ]) {
      expect(detail[field], `thiếu trường ${field}`).toBeDefined();
    }
    expect(detail.fullName).toBe("Nguyễn Văn An");
  });

  it("tạo nhân viên qua API -> 201 và tổng tăng lên 21 (luật 13 ở tầng dữ liệu)", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const created = await handleRequest(
      services,
      req("POST", "/api/employees", {
        token,
        body: {
          fullName: "Nhân Viên Mới",
          email: "moi@demo.com",
          departmentId: "PB04",
        },
      }),
    );
    expect(created.status).toBe(201);
    const list = await handleRequest(services, req("GET", "/api/employees", { token }));
    expect((JSON.parse(list.body) as { total: number }).total).toBe(21);
  });

  it("nhân viên thường: chỉ thấy hồ sơ của mình, bị chặn tạo/xem người khác", async () => {
    const services = makeServices();
    const token = await loginToken(services, "an.nguyen@demo.com", "123456");
    const list = await handleRequest(services, req("GET", "/api/employees", { token }));
    expect((JSON.parse(list.body) as { total: number }).total).toBe(1);
    const other = await handleRequest(services, req("GET", "/api/employees/NV002", { token }));
    expect(other.status).toBe(403);
    const create = await handleRequest(
      services,
      req("POST", "/api/employees", {
        token,
        body: { fullName: "X", email: "x@demo.com", departmentId: "PB01" },
      }),
    );
    expect(create.status).toBe(403);
  });

  it("luật 26: xuất CSV qua API -> file .csv đúng header và đủ dòng", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(
      services,
      req("GET", "/api/employees/export.csv", { token }),
    );
    expect(res.status).toBe(200);
    expect(res.contentType).toContain("text/csv");
    expect(res.headers["Content-Disposition"]).toContain(".csv");
    const lines = res.body.split("\n");
    expect(lines[0]).toBe(
      "Mã NV,Họ tên,Email,SĐT,Phòng ban,Chức vụ,Ngày vào làm,Trạng thái",
    );
    expect(lines).toHaveLength(21);
  });
});

describe("phòng ban, nghỉ phép, chấm công qua HTTP", () => {
  it("luật 20: tạo phòng ban qua API -> hiện trong danh sách với headcount 0", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const created = await handleRequest(
      services,
      req("POST", "/api/departments", { token, body: { name: "Marketing" } }),
    );
    expect(created.status).toBe(201);
    const list = await handleRequest(services, req("GET", "/api/departments", { token }));
    const departments = JSON.parse(list.body) as { name: string; headcount: number }[];
    expect(departments.find((d) => d.name === "Marketing")?.headcount).toBe(0);
  });

  it("luồng nghỉ phép: nhân viên tạo đơn -> admin duyệt -> trạng thái approved", async () => {
    const services = makeServices();
    const employeeToken = await loginToken(services, "tuan.hoang@demo.com", "123456");
    const created = await handleRequest(
      services,
      req("POST", "/api/leave", {
        token: employeeToken,
        body: { startDate: "2026-12-01", endDate: "2026-12-02", reason: "Nghỉ phép năm" },
      }),
    );
    expect(created.status).toBe(201);
    const leave = JSON.parse(created.body) as { id: string; status: string; employeeId: string };
    expect(leave.status).toBe("pending");
    expect(leave.employeeId).toBe("NV002");
    const adminToken = await loginToken(services, "admin@demo.com", "admin123");
    const decided = await handleRequest(
      services,
      req("POST", `/api/leave/${leave.id}/decide`, {
        token: adminToken,
        body: { decision: "approved" },
      }),
    );
    expect((JSON.parse(decided.body) as { status: string }).status).toBe("approved");
  });

  it("số dư phép năm qua API: nhân viên xem của mình; admin xem theo ?employeeId=", async () => {
    const services = makeServices();
    const employeeToken = await loginToken(services, "tuan.hoang@demo.com", "123456");
    const mine = await handleRequest(
      services,
      req("GET", "/api/leave/balance?year=2026", { token: employeeToken }),
    );
    expect(mine.status).toBe(200);
    expect(JSON.parse(mine.body)).toEqual({
      year: 2026,
      allowance: 10,
      used: 0,
      remaining: 10,
    });
    // Nhân viên tự truyền employeeId của người khác vẫn chỉ thấy số dư của mình.
    const others = await handleRequest(
      services,
      req("GET", "/api/leave/balance?year=2026&employeeId=NV003", {
        token: employeeToken,
      }),
    );
    expect(JSON.parse(others.body)).toEqual({
      year: 2026,
      allowance: 10,
      used: 0,
      remaining: 10,
    });
    const adminToken = await loginToken(services, "admin@demo.com", "admin123");
    const asAdmin = await handleRequest(
      services,
      req("GET", "/api/leave/balance?year=2026&employeeId=NV003", { token: adminToken }),
    );
    expect(asAdmin.status).toBe(200);
    expect(JSON.parse(asAdmin.body).remaining).toBe(10);
  });

  it("tổng ngày phép riêng: admin sửa qua API -> số dư đổi theo; nhân viên thường sửa -> 403", async () => {
    const services = makeServices();
    const adminToken = await loginToken(services, "admin@demo.com", "admin123");
    const detail = await handleRequest(
      services,
      req("GET", "/api/employees/NV002", { token: adminToken }),
    );
    const current = JSON.parse(detail.body) as Record<string, unknown>;
    const updated = await handleRequest(
      services,
      req("PUT", "/api/employees/NV002", {
        token: adminToken,
        body: { ...current, annualLeaveDays: 18 },
      }),
    );
    expect(updated.status).toBe(200);
    expect(
      (JSON.parse(updated.body) as { annualLeaveDays: number }).annualLeaveDays,
    ).toBe(18);
    const balance = await handleRequest(
      services,
      req("GET", "/api/leave/balance?year=2026&employeeId=NV002", { token: adminToken }),
    );
    expect(JSON.parse(balance.body)).toEqual({
      year: 2026,
      allowance: 18,
      used: 0,
      remaining: 18,
    });
    const employeeToken = await loginToken(services, "tuan.hoang@demo.com", "123456");
    const forbidden = await handleRequest(
      services,
      req("PUT", "/api/employees/NV002", {
        token: employeeToken,
        body: { ...current, annualLeaveDays: 99 },
      }),
    );
    expect(forbidden.status).toBe(403);
  });

  it("tạo đơn vượt tổng ngày phép của chính nhân viên đó -> 400 kèm thông báo rõ", async () => {
    const services = makeServices();
    const token = await loginToken(services, "tuan.hoang@demo.com", "123456");
    const res = await handleRequest(
      services,
      req("POST", "/api/leave", {
        token,
        body: {
          startDate: "2026-12-01",
          endDate: "2026-12-11",
          reason: "Xin 11 ngày, vượt tổng 10",
        },
      }),
    );
    expect(res.status).toBe(400);
    const parsed = JSON.parse(res.body) as { fields?: Record<string, string> };
    expect(parsed.fields?.endDate).toContain("Vượt quá số ngày phép còn lại");
  });

  it("luồng chấm công: vào -> trùng bị chặn 409 -> ra thành công", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const body = { employeeId: "NV003", date: "2026-11-28", time: "08:00" };
    const checkIn = await handleRequest(
      services,
      req("POST", "/api/attendance/check-in", { token, body }),
    );
    expect(checkIn.status).toBe(201);
    const duplicate = await handleRequest(
      services,
      req("POST", "/api/attendance/check-in", { token, body }),
    );
    expect(duplicate.status).toBe(409);
    const checkOut = await handleRequest(
      services,
      req("POST", "/api/attendance/check-out", {
        token,
        body: { employeeId: "NV003", date: "2026-11-28", time: "17:00" },
      }),
    );
    expect(checkOut.status).toBe(201);
  });

  it("dashboard qua API: 20 nhân viên, 4 phòng (luật 18) + tổng phép đã dùng/còn lại", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(services, req("GET", "/api/dashboard", { token }));
    const summary = JSON.parse(res.body) as {
      totalEmployees: number;
      totalDepartments: number;
      leaveUsedDays: number;
      leaveRemainingDays: number;
    };
    expect(summary.totalEmployees).toBe(20);
    expect(summary.totalDepartments).toBe(4);
    expect(summary.leaveUsedDays).toBe(0);
    expect(summary.leaveRemainingDays).toBe(200);
  });
});

describe("giao diện tĩnh — các luật thuộc về trang", () => {
  it("luật 8: trạng thái có đủ 3 màu nhãn xanh lá / vàng / xám", () => {
    const page = appPageHtml({
      id: "u-admin",
      email: "admin@demo.com",
      role: "admin",
      employeeId: null,
      displayName: "Quản trị viên",
    });
    expect(page).toContain(".badge-green");
    expect(page).toContain(".badge-yellow");
    expect(page).toContain(".badge-gray");
    expect(CLIENT_JS).toContain("badge-green");
    expect(CLIENT_JS).toContain("Đang làm việc");
    expect(CLIENT_JS).toContain("Thử việc");
    expect(CLIENT_JS).toContain("Đã nghỉ việc");
  });

  it("luật 9 + 23: xóa nhân viên và xóa phòng ban đều có hộp xác nhận confirm()", () => {
    expect(CLIENT_JS).toContain("confirm('Bạn có chắc muốn xóa nhân viên này?')");
    expect(CLIENT_JS).toContain("confirm('Bạn có chắc muốn xóa phòng ban này?')");
    expect(CLIENT_JS).toContain("method: 'DELETE'");
  });

  it("luật 10: danh sách rỗng hiện 'Không tìm thấy nhân viên nào'", () => {
    expect(CLIENT_JS).toContain("Không tìm thấy nhân viên nào");
  });

  it("luật 13: lưu thành công -> về danh sách và hiện 'Lưu thành công'", () => {
    expect(CLIENT_JS).toContain("toast('Lưu thành công')");
    expect(CLIENT_JS).toContain("showSection('employees')");
  });

  it("luật 14: nút Hủy ở form nhân viên chỉ quay về danh sách, không gọi lưu", () => {
    const page = appPageHtml({
      id: "u-admin",
      email: "admin@demo.com",
      role: "admin",
      employeeId: null,
      displayName: "Quản trị viên",
    });
    expect(page).toContain("onclick=\"showSection('employees')\">Hủy</button>");
  });

  it("luật 15 (đối chiếu brief mới): không có tính lương; nghỉ phép + chấm công có mặt theo yêu cầu cải tiến lớn", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const payroll = await handleRequest(services, req("GET", "/api/payroll", { token }));
    expect(payroll.status).toBe(404);
    const page = await handleRequest(services, req("GET", "/app", { token }));
    expect(page.body).not.toContain("Tính lương");
    expect(page.body).toContain("Nghỉ phép");
    expect(page.body).toContain("Chấm công");
  });

  it("trang login có đủ ô email, mật khẩu và nút Đăng nhập", () => {
    const page = loginPageHtml();
    expect(page).toContain('name="email"');
    expect(page).toContain('name="password"');
    expect(page).toContain("Đăng nhập");
    expect(page).toContain("admin@demo.com / admin123");
  });
});

describe("báo cáo chấm công tháng qua HTTP", () => {
  interface ReportRow {
    employeeId: string;
    daysPresent: number;
    lateDays: number;
    totalWorkMinutes: number;
    totalWorkHours: number;
  }

  async function seedAttendance(services: Services, adminToken: string) {
    // NV001: 02/11 vào 08:45 (muộn) ra 17:45 -> 1 ngày công, 1 ngày muộn, 540 phút.
    for (const [kind, time] of [
      ["check-in", "08:45"],
      ["check-out", "17:45"],
    ] as const) {
      const res = await handleRequest(
        services,
        req("POST", `/api/attendance/${kind}`, {
          token: adminToken,
          body: { employeeId: "NV001", date: "2026-11-02", time },
        }),
      );
      expect(res.status).toBe(201);
    }
  }

  it("quản trị xem được toàn công ty: đủ 20 dòng, số liệu NV001 đúng", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    await seedAttendance(services, token);
    const res = await handleRequest(
      services,
      req("GET", "/api/attendance/report?month=2026-11", { token }),
    );
    expect(res.status).toBe(200);
    const rows = JSON.parse(res.body) as ReportRow[];
    expect(rows).toHaveLength(20);
    expect(rows.find((r) => r.employeeId === "NV001")).toMatchObject({
      daysPresent: 1,
      lateDays: 1,
      totalWorkMinutes: 540,
      totalWorkHours: 9,
    });
  });

  it("nhân viên chỉ xem được dòng của mình, truyền employeeId người khác vẫn bị ép về mình", async () => {
    const services = makeServices();
    const adminToken = await loginToken(services, "admin@demo.com", "admin123");
    await seedAttendance(services, adminToken);
    const token = await loginToken(services, "an.nguyen@demo.com", "123456");
    const own = await handleRequest(
      services,
      req("GET", "/api/attendance/report?month=2026-11", { token }),
    );
    const ownRows = JSON.parse(own.body) as ReportRow[];
    expect(ownRows).toHaveLength(1);
    expect(ownRows[0]?.employeeId).toBe("NV001");
    expect(ownRows[0]?.daysPresent).toBe(1);
    const sneaky = await handleRequest(
      services,
      req("GET", "/api/attendance/report?month=2026-11&employeeId=NV002", { token }),
    );
    const sneakyRows = JSON.parse(sneaky.body) as ReportRow[];
    expect(sneakyRows).toHaveLength(1);
    expect(sneakyRows[0]?.employeeId).toBe("NV001");
  });

  it("xuất CSV báo cáo tháng: đúng header, đủ dòng, đúng số liệu", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    await seedAttendance(services, token);
    const res = await handleRequest(
      services,
      req("GET", "/api/attendance/report.csv?month=2026-11", { token }),
    );
    expect(res.status).toBe(200);
    expect(res.contentType).toContain("text/csv");
    expect(res.headers["Content-Disposition"]).toContain(".csv");
    const lines = res.body.split("\n");
    expect(lines[0]).toBe(
      "Mã NV,Họ tên,Phòng ban,Tháng,Số ngày công,Số ngày đi muộn,Tổng giờ làm",
    );
    expect(lines).toHaveLength(21);
    expect(lines).toContain("NV001,Nguyễn Văn An,Kỹ thuật,2026-11,1,1,9.00");
  });

  it("tháng sai định dạng qua API -> 400 VALIDATION", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(
      services,
      req("GET", "/api/attendance/report?month=2026-13", { token }),
    );
    expect(res.status).toBe(400);
    expect((JSON.parse(res.body) as { code: string }).code).toBe("VALIDATION");
  });
});

describe("nhập nhân viên từ CSV qua API", () => {
  const MIXED_CSV = [
    "Họ tên,Email,Phòng ban,Chức danh,Ngày vào làm,Lương",
    "Nguyễn Nhập Một,nhap.mot@demo.com,Kỹ thuật,Lập trình viên,2026-01-05,15000000",
    "Trùng Email,an.nguyen@demo.com,Kinh doanh,,2026-01-05,10000000",
    "Phòng Lạ,phong.la@demo.com,Phòng Không Có,,2026-01-05,10000000",
    "Nguyễn Nhập Hai,nhap.hai@demo.com,Kế toán,Kế toán viên,05/02/2026,12.000.000",
  ].join("\n");

  interface ImportReportBody {
    totalRows: number;
    importedCount: number;
    errorCount: number;
    errors: { line: number; reasons: string[] }[];
  }

  it("quản trị nhập CSV trộn dòng tốt/lỗi -> 200, báo cáo khớp, tổng tăng đúng số dòng tốt", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(
      services,
      req("POST", "/api/employees/import", {
        token,
        body: { csv: MIXED_CSV },
      }),
    );
    expect(res.status).toBe(200);
    const report = JSON.parse(res.body) as ImportReportBody;
    expect(report.totalRows).toBe(4);
    expect(report.importedCount).toBe(2);
    expect(report.errorCount).toBe(2);
    expect(report.errors.map((e) => e.line)).toEqual([3, 4]);
    const list = await handleRequest(
      services,
      req("GET", "/api/employees?pageSize=50", { token }),
    );
    expect((JSON.parse(list.body) as { total: number }).total).toBe(22);
  });

  it("nhân viên thường nhập CSV -> 403 FORBIDDEN, không thêm ai", async () => {
    const services = makeServices();
    const employeeToken = await loginToken(
      services,
      "an.nguyen@demo.com",
      "123456",
    );
    const res = await handleRequest(
      services,
      req("POST", "/api/employees/import", {
        token: employeeToken,
        body: { csv: MIXED_CSV },
      }),
    );
    expect(res.status).toBe(403);
    expect((JSON.parse(res.body) as { code: string }).code).toBe("FORBIDDEN");
    const adminToken = await loginToken(services, "admin@demo.com", "admin123");
    const list = await handleRequest(
      services,
      req("GET", "/api/employees?pageSize=50", { token: adminToken }),
    );
    expect((JSON.parse(list.body) as { total: number }).total).toBe(20);
  });

  it("thiếu trường csv trong body -> 400 VALIDATION", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const res = await handleRequest(
      services,
      req("POST", "/api/employees/import", { token, body: {} }),
    );
    expect(res.status).toBe(400);
    expect((JSON.parse(res.body) as { code: string }).code).toBe("VALIDATION");
  });

  it("trang app có khối nhập CSV cho quản trị", () => {
    const page = appPageHtml({
      id: "u-admin",
      email: "admin@demo.com",
      role: "admin",
      employeeId: null,
      displayName: "Quản trị viên",
    });
    expect(page).toContain('id="imp-csv"');
    expect(page).toContain('id="imp-file"');
    expect(page).toContain("Nhập nhân viên từ CSV");
    expect(CLIENT_JS).toContain("importEmployees");
    expect(CLIENT_JS).toContain("/api/employees/import");
  });
});

describe("đổi mật khẩu qua HTTP", () => {
  it("chưa đăng nhập gọi API đổi mật khẩu -> 401 như các API khác", async () => {
    const services = makeServices();
    const res = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        body: {
          currentPassword: "admin123",
          newPassword: "mat-khau-moi-1",
          confirmPassword: "mat-khau-moi-1",
        },
      }),
    );
    expect(res.status).toBe(401);
    expect((JSON.parse(res.body) as { code: string }).code).toBe("UNAUTHORIZED");
  });

  it("đổi qua API -> 200; đăng nhập lại bằng mật khẩu mới được, mật khẩu cũ bị 401; phiên hiện tại vẫn vào được app", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const changed = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        token,
        body: {
          currentPassword: "admin123",
          newPassword: "mat-khau-moi-1",
          confirmPassword: "mat-khau-moi-1",
        },
      }),
    );
    expect(changed.status).toBe(200);
    expect(JSON.parse(changed.body)).toEqual({ ok: true });
    // Phiên đang dùng giữ nguyên hiệu lực sau khi đổi mật khẩu.
    const app = await handleRequest(services, req("GET", "/app", { token }));
    expect(app.status).toBe(200);
    const newLogin = await handleRequest(
      services,
      req("POST", "/api/login", {
        body: { email: "admin@demo.com", password: "mat-khau-moi-1" },
      }),
    );
    expect(newLogin.status).toBe(200);
    const oldLogin = await handleRequest(
      services,
      req("POST", "/api/login", {
        body: { email: "admin@demo.com", password: "admin123" },
      }),
    );
    expect(oldLogin.status).toBe(401);
    expect((JSON.parse(oldLogin.body) as { code: string }).code).toBe(
      "INVALID_CREDENTIALS",
    );
  });

  it("đổi mật khẩu ở phiên A -> phiên B của cùng người bị 401, phiên A và phiên người khác vẫn dùng được", async () => {
    const services = makeServices();
    const tokenA = await loginToken(services, "admin@demo.com", "admin123");
    const tokenB = await loginToken(services, "admin@demo.com", "admin123");
    const tokenNguoiKhac = await loginToken(
      services,
      "an.nguyen@demo.com",
      "123456",
    );
    expect(tokenA).not.toBe(tokenB);
    const changed = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        token: tokenA,
        body: {
          currentPassword: "admin123",
          newPassword: "mat-khau-moi-1",
          confirmPassword: "mat-khau-moi-1",
        },
      }),
    );
    expect(changed.status).toBe(200);
    // Phiên B bị đá ra: API trả 401 như chưa đăng nhập.
    const phienB = await handleRequest(
      services,
      req("GET", "/api/me", { token: tokenB }),
    );
    expect(phienB.status).toBe(401);
    expect((JSON.parse(phienB.body) as { code: string }).code).toBe(
      "UNAUTHORIZED",
    );
    // Phiên A (phiên vừa đổi mật khẩu) vẫn dùng bình thường.
    const phienA = await handleRequest(
      services,
      req("GET", "/api/me", { token: tokenA }),
    );
    expect(phienA.status).toBe(200);
    // Phiên của người dùng khác không bị ảnh hưởng.
    const nguoiKhac = await handleRequest(
      services,
      req("GET", "/api/me", { token: tokenNguoiKhac }),
    );
    expect(nguoiKhac.status).toBe(200);
  });

  it("sai mật khẩu hiện tại qua API -> 400 VALIDATION kèm lỗi ở trường currentPassword, mật khẩu không đổi", async () => {
    const services = makeServices();
    const token = await loginToken(services, "an.nguyen@demo.com", "123456");
    const res = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        token,
        body: {
          currentPassword: "sai-roi-neh",
          newPassword: "mat-khau-moi-1",
          confirmPassword: "mat-khau-moi-1",
        },
      }),
    );
    expect(res.status).toBe(400);
    const parsed = JSON.parse(res.body) as {
      code: string;
      fields?: Record<string, string>;
    };
    expect(parsed.code).toBe("VALIDATION");
    expect(parsed.fields?.currentPassword).toBe("Mật khẩu hiện tại không đúng");
    const stillWorks = await handleRequest(
      services,
      req("POST", "/api/login", {
        body: { email: "an.nguyen@demo.com", password: "123456" },
      }),
    );
    expect(stillWorks.status).toBe(200);
  });

  it("mật khẩu mới ngắn / nhập lại không khớp qua API -> 400 kèm lỗi đúng trường", async () => {
    const services = makeServices();
    const token = await loginToken(services, "admin@demo.com", "admin123");
    const short = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        token,
        body: {
          currentPassword: "admin123",
          newPassword: "ngan1",
          confirmPassword: "ngan1",
        },
      }),
    );
    expect(short.status).toBe(400);
    expect(
      (JSON.parse(short.body) as { fields?: Record<string, string> }).fields
        ?.newPassword,
    ).toContain("ít nhất 8 ký tự");
    const mismatch = await handleRequest(
      services,
      req("POST", "/api/change-password", {
        token,
        body: {
          currentPassword: "admin123",
          newPassword: "mat-khau-moi-1",
          confirmPassword: "mat-khau-moi-2",
        },
      }),
    );
    expect(mismatch.status).toBe(400);
    expect(
      (JSON.parse(mismatch.body) as { fields?: Record<string, string> }).fields
        ?.confirmPassword,
    ).toBe("Mật khẩu nhập lại không khớp");
  });

  it("trang app có mục Đổi mật khẩu và client script gọi đúng API", () => {
    const page = appPageHtml({
      id: "u-NV001",
      email: "an.nguyen@demo.com",
      role: "employee",
      employeeId: "NV001",
      displayName: "Nguyễn Văn An",
    });
    expect(page).toContain('id="sec-change-password"');
    expect(page).toContain('id="cp-current"');
    expect(page).toContain('id="cp-new"');
    expect(page).toContain('id="cp-confirm"');
    expect(page).toContain("Đổi mật khẩu");
    expect(CLIENT_JS).toContain("changePassword");
    expect(CLIENT_JS).toContain("/api/change-password");
  });
});
