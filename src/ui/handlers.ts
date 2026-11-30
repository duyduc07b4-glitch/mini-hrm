// Lớp UI — định tuyến HTTP: nhận yêu cầu, kiểm tra phiên/quyền, gọi domain service.
// Bị dependency-cruiser cấm import thẳng từ infra: dữ liệu chỉ qua service của domain.
import type { AuthService, PublicUser } from "../domain/authService.js";
import type { AttendanceService } from "../domain/attendanceService.js";
import type { DashboardService } from "../domain/dashboardService.js";
import type { DepartmentService } from "../domain/departmentService.js";
import { DomainError } from "../domain/errors.js";
import type {
  EmployeeService,
  EmployeeInput,
  EmployeeQuery,
} from "../domain/employeeService.js";
import type { LeaveService } from "../domain/leaveService.js";
import type { LeaveStatus } from "../domain/types.js";
import { CLIENT_JS } from "./clientScript.js";
import { appPageHtml, loginPageHtml } from "./pages.js";

export interface Services {
  auth: AuthService;
  employees: EmployeeService;
  departments: DepartmentService;
  dashboard: DashboardService;
  leave: LeaveService;
  attendance: AttendanceService;
}

export interface HandlerRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown>;
  token: string | null;
}

export interface HandlerResponse {
  status: number;
  contentType: string;
  body: string;
  headers: Record<string, string>;
}

const JSON_TYPE = "application/json; charset=utf-8";
const HTML_TYPE = "text/html; charset=utf-8";

function json(status: number, data: unknown): HandlerResponse {
  return { status, contentType: JSON_TYPE, body: JSON.stringify(data), headers: {} };
}

function html(status: number, body: string): HandlerResponse {
  return { status, contentType: HTML_TYPE, body, headers: {} };
}

function redirect(location: string, headers: Record<string, string> = {}): HandlerResponse {
  return { status: 302, contentType: HTML_TYPE, body: "", headers: { Location: location, ...headers } };
}

function sessionCookie(token: string): string {
  return `session=${token}; HttpOnly; Path=/; SameSite=Lax`;
}

function errorStatus(code: string): number {
  switch (code) {
    case "VALIDATION":
      return 400;
    case "INVALID_CREDENTIALS":
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    default:
      return 409;
  }
}

function errorResponse(error: DomainError): HandlerResponse {
  return json(errorStatus(error.code), {
    code: error.code,
    message: error.message,
    fields: error.fields ?? undefined,
  });
}

function requireAdmin(user: PublicUser): void {
  if (user.role !== "admin") {
    throw new DomainError(
      "FORBIDDEN",
      "Chỉ quản trị viên mới được thực hiện thao tác này",
    );
  }
}

function str(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  return typeof value === "string" ? value : undefined;
}

function num(body: Record<string, unknown>, key: string): number | undefined {
  const value = body[key];
  return typeof value === "number" ? value : undefined;
}

function employeeInputFrom(body: Record<string, unknown>): EmployeeInput {
  const gender = str(body, "gender");
  const status = str(body, "status");
  return {
    fullName: str(body, "fullName"),
    email: str(body, "email"),
    phone: str(body, "phone"),
    dateOfBirth: str(body, "dateOfBirth"),
    gender: gender === "female" || gender === "male" ? gender : undefined,
    address: str(body, "address"),
    departmentId: str(body, "departmentId"),
    position: str(body, "position"),
    startDate: str(body, "startDate"),
    salary: num(body, "salary"),
    annualLeaveDays: num(body, "annualLeaveDays"),
    status:
      status === "active" || status === "probation" || status === "resigned"
        ? status
        : undefined,
  };
}

function employeeQueryFrom(query: URLSearchParams, user: PublicUser): EmployeeQuery {
  const status = query.get("status") ?? "";
  const page = Number(query.get("page") ?? "1");
  const pageSize = Number(query.get("pageSize") ?? "10");
  const result: EmployeeQuery = {
    search: query.get("search") ?? undefined,
    departmentId: query.get("departmentId") ?? undefined,
    status:
      status === "active" || status === "probation" || status === "resigned"
        ? status
        : "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10,
  };
  if (user.role === "employee") {
    // Nhân viên thường chỉ thấy hồ sơ của chính mình.
    result.onlyId = user.employeeId ?? "__none__";
  }
  return result;
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

function timeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

async function handleApi(
  services: Services,
  user: PublicUser,
  req: HandlerRequest,
  segments: string[],
): Promise<HandlerResponse> {
  const [, resource, third, fourth] = segments;

  if (resource === "me" && req.method === "GET") {
    return json(200, user);
  }

  if (resource === "change-password" && req.method === "POST") {
    // Mọi người dùng đã đăng nhập (quản trị lẫn nhân viên) tự đổi mật khẩu
    // của chính mình; user ở đây đã được xác thực từ phiên đăng nhập.
    // Truyền token của phiên đang gọi để service giữ phiên này và hủy mọi
    // phiên khác của người dùng sau khi đổi thành công.
    await services.auth.changePassword(user.id, req.token, {
      currentPassword: str(req.body, "currentPassword"),
      newPassword: str(req.body, "newPassword"),
      confirmPassword: str(req.body, "confirmPassword"),
    });
    return json(200, { ok: true });
  }

  if (resource === "dashboard" && req.method === "GET") {
    const year = Number(todayString().slice(0, 4));
    return json(200, await services.dashboard.summary(year));
  }

  if (resource === "employees") {
    if (third === "import" && req.method === "POST") {
      // Nhập nhân viên từ CSV: chỉ quản trị; body JSON { csv: "<nội dung>" }.
      // Kết quả là báo cáo minh bạch: dòng nào nhập được, dòng nào lỗi vì sao.
      requireAdmin(user);
      const csv = str(req.body, "csv");
      if (csv === undefined) {
        throw new DomainError(
          "VALIDATION",
          "Thiếu nội dung CSV trong trường 'csv'",
        );
      }
      return json(200, await services.employees.importCsv(csv));
    }
    if (third === "export.csv" && req.method === "GET") {
      const csv = await services.employees.exportCsv(
        employeeQueryFrom(req.query, user),
      );
      return {
        status: 200,
        contentType: "text/csv; charset=utf-8",
        body: csv,
        headers: {
          "Content-Disposition": 'attachment; filename="nhan-vien.csv"',
        },
      };
    }
    if (!third && req.method === "GET") {
      return json(200, await services.employees.list(employeeQueryFrom(req.query, user)));
    }
    if (!third && req.method === "POST") {
      requireAdmin(user);
      return json(201, await services.employees.create(employeeInputFrom(req.body)));
    }
    if (third && req.method === "GET") {
      if (user.role === "employee" && user.employeeId !== third) {
        throw new DomainError("FORBIDDEN", "Bạn chỉ được xem hồ sơ của chính mình");
      }
      return json(200, await services.employees.getById(third));
    }
    if (third && req.method === "PUT") {
      requireAdmin(user);
      return json(200, await services.employees.update(third, employeeInputFrom(req.body)));
    }
    if (third && req.method === "DELETE") {
      requireAdmin(user);
      await services.employees.remove(third);
      return json(200, { ok: true });
    }
  }

  if (resource === "departments") {
    if (!third && req.method === "GET") {
      return json(200, await services.departments.list());
    }
    if (!third && req.method === "POST") {
      requireAdmin(user);
      return json(
        201,
        await services.departments.create({
          name: str(req.body, "name"),
          description: str(req.body, "description"),
          managerName: str(req.body, "managerName"),
        }),
      );
    }
    if (third && req.method === "PUT") {
      requireAdmin(user);
      return json(
        200,
        await services.departments.update(third, {
          name: str(req.body, "name"),
          description: str(req.body, "description"),
          managerName: str(req.body, "managerName"),
        }),
      );
    }
    if (third && req.method === "DELETE") {
      requireAdmin(user);
      await services.departments.remove(third);
      return json(200, { ok: true });
    }
  }

  if (resource === "leave") {
    if (third === "balance" && req.method === "GET") {
      // Số ngày phép còn lại: nhân viên chỉ xem được của chính mình;
      // quản trị xem theo ?employeeId= (mặc định là chính quản trị nếu có mã NV).
      const yearRaw = req.query.get("year");
      const year = yearRaw ? Number(yearRaw) : Number(todayString().slice(0, 4));
      if (!Number.isFinite(year) || year < 2000 || year > 2100) {
        throw new DomainError("VALIDATION", "Năm không hợp lệ");
      }
      const employeeId =
        user.role === "employee"
          ? (user.employeeId ?? "__none__")
          : (req.query.get("employeeId") ?? user.employeeId ?? "__none__");
      return json(200, await services.leave.balance(employeeId, year));
    }
    if (!third && req.method === "GET") {
      const status = req.query.get("status") ?? "";
      const filter: { status?: LeaveStatus | ""; employeeId?: string } = {
        status:
          status === "pending" || status === "approved" || status === "rejected"
            ? status
            : "",
      };
      if (user.role === "employee") {
        filter.employeeId = user.employeeId ?? "__none__";
      }
      return json(200, await services.leave.list(filter));
    }
    if (!third && req.method === "POST") {
      const employeeId =
        user.role === "employee"
          ? (user.employeeId ?? "")
          : (str(req.body, "employeeId") ?? "");
      const created = await services.leave.create(
        employeeId,
        {
          startDate: str(req.body, "startDate"),
          endDate: str(req.body, "endDate"),
          reason: str(req.body, "reason"),
        },
        todayString(),
      );
      return json(201, created);
    }
    if (third && fourth === "decide" && req.method === "POST") {
      requireAdmin(user);
      const decision = str(req.body, "decision");
      if (decision !== "approved" && decision !== "rejected") {
        throw new DomainError("VALIDATION", "Quyết định phải là approved hoặc rejected");
      }
      return json(
        200,
        await services.leave.decide(third, decision, user.displayName, todayString()),
      );
    }
  }

  if (resource === "attendance") {
    if ((third === "report" || third === "report.csv") && req.method === "GET") {
      // Báo cáo tháng: quản trị xem toàn công ty; nhân viên luôn bị giới hạn
      // ở đúng dòng của mình (kể cả khi tự truyền employeeId của người khác).
      const filter: { employeeId?: string } = {
        employeeId: req.query.get("employeeId") ?? undefined,
      };
      if (user.role === "employee") {
        filter.employeeId = user.employeeId ?? "__none__";
      }
      const month = req.query.get("month") ?? todayString().slice(0, 7);
      if (third === "report") {
        return json(200, await services.attendance.monthlyReport(month, filter));
      }
      const csv = await services.attendance.exportMonthlyCsv(month, filter);
      return {
        status: 200,
        contentType: "text/csv; charset=utf-8",
        body: csv,
        headers: {
          "Content-Disposition": 'attachment; filename="bao-cao-cham-cong.csv"',
        },
      };
    }
    if (!third && req.method === "GET") {
      const filter: { employeeId?: string; date?: string } = {
        date: req.query.get("date") ?? undefined,
        employeeId: req.query.get("employeeId") ?? undefined,
      };
      if (user.role === "employee") {
        filter.employeeId = user.employeeId ?? "__none__";
      }
      return json(200, await services.attendance.list(filter));
    }
    if ((third === "check-in" || third === "check-out") && req.method === "POST") {
      const employeeId =
        user.role === "employee"
          ? (user.employeeId ?? "")
          : (str(req.body, "employeeId") ?? "");
      const date = str(req.body, "date") ?? todayString();
      const time = str(req.body, "time") ?? timeString();
      const record =
        third === "check-in"
          ? await services.attendance.checkIn(employeeId, date, time)
          : await services.attendance.checkOut(employeeId, date, time);
      return json(201, record);
    }
  }

  return json(404, { code: "NOT_FOUND", message: "Không tìm thấy đường dẫn" });
}

export async function handleRequest(
  services: Services,
  req: HandlerRequest,
): Promise<HandlerResponse> {
  const segments = req.path.split("/").filter((s) => s.length > 0);
  try {
    // --- Tuyến công khai ---
    if (req.path === "/app.js" && req.method === "GET") {
      return {
        status: 200,
        contentType: "text/javascript; charset=utf-8",
        body: CLIENT_JS,
        headers: {},
      };
    }
    if (req.path === "/login" && req.method === "GET") {
      const user = await services.auth.currentUser(req.token);
      return user ? redirect("/app") : html(200, loginPageHtml());
    }
    if (req.path === "/login" && req.method === "POST") {
      const email = str(req.body, "email") ?? "";
      const password = str(req.body, "password") ?? "";
      try {
        const { token } = await services.auth.login(email, password);
        return redirect("/app", { "Set-Cookie": sessionCookie(token) });
      } catch (error) {
        if (error instanceof DomainError && error.code === "INVALID_CREDENTIALS") {
          return html(200, loginPageHtml({ errorMessage: error.message, email }));
        }
        if (error instanceof DomainError && error.code === "VALIDATION") {
          return html(200, loginPageHtml({ fieldErrors: error.fields ?? {}, email }));
        }
        throw error;
      }
    }
    if (req.path === "/api/login" && req.method === "POST") {
      const { token, user } = await services.auth.login(
        str(req.body, "email") ?? "",
        str(req.body, "password") ?? "",
      );
      const response = json(200, { user });
      response.headers["Set-Cookie"] = sessionCookie(token);
      return response;
    }
    if (req.path === "/api/logout" && req.method === "POST") {
      services.auth.logout(req.token);
      const response = json(200, { ok: true });
      response.headers["Set-Cookie"] = "session=; HttpOnly; Path=/; Max-Age=0";
      return response;
    }

    // --- Tuyến cần đăng nhập (luật 4 và 25) ---
    const user = await services.auth.currentUser(req.token);
    if (!user) {
      if (req.path.startsWith("/api/")) {
        return json(401, { code: "UNAUTHORIZED", message: "Chưa đăng nhập" });
      }
      return redirect("/login");
    }

    if (req.path === "/" || req.path === "/app") {
      return req.path === "/" ? redirect("/app") : html(200, appPageHtml(user));
    }
    if (segments[0] === "api") {
      return await handleApi(services, user, req, segments);
    }
    return html(404, "<h1>404 — Không tìm thấy trang</h1>");
  } catch (error) {
    if (error instanceof DomainError) {
      return errorResponse(error);
    }
    throw error;
  }
}
