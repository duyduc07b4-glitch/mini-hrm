// Nghiệp vụ nhân viên: CRUD, tìm kiếm/lọc/phân trang, xuất CSV, nhập từ CSV.
import { BaseService } from "./baseService.js";
import { normalizeLoose, parseCsv } from "./csv.js";
import type { HrmRepository } from "./ports.js";
import { notFound, validationError } from "./errors.js";
import { DEFAULT_ANNUAL_LEAVE_DAYS } from "./leaveService.js";
import {
  EMPLOYEE_STATUS_LABEL,
  type Employee,
  type EmployeeStatus,
  type Gender,
  type HrmState,
} from "./types.js";
import { isBlank, isValidDate, isValidEmail } from "./validation.js";

export interface EmployeeInput {
  fullName?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: Gender;
  address?: string;
  departmentId?: string;
  position?: string;
  startDate?: string;
  salary?: number;
  status?: EmployeeStatus;
  /** Tổng số ngày phép năm của nhân viên (chỉ quản trị được đặt qua API). */
  annualLeaveDays?: number;
}

export interface EmployeeQuery {
  search?: string;
  departmentId?: string;
  status?: EmployeeStatus | "";
  page?: number;
  pageSize?: number;
  /** Giới hạn đúng 1 nhân viên — lớp UI dùng để nhân viên chỉ thấy hồ sơ của mình. */
  onlyId?: string;
}

export interface EmployeeView extends Employee {
  departmentName: string;
}

export interface EmployeePage {
  items: EmployeeView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Một dòng CSV bị lỗi khi nhập: số dòng trong file + mọi lý do của dòng đó. */
export interface EmployeeImportRowError {
  line: number;
  email: string;
  reasons: string[];
}

/** Báo cáo nhập CSV: minh bạch tuyệt đối — dòng nào nhập được, dòng nào
 *  lỗi và vì sao; không bao giờ nhập nửa vời trong im lặng. */
export interface EmployeeImportReport {
  totalRows: number;
  importedCount: number;
  errorCount: number;
  imported: { code: string; fullName: string; email: string }[];
  errors: EmployeeImportRowError[];
}

export function toEmployeeView(state: HrmState, employee: Employee): EmployeeView {
  const department = state.departments.find((d) => d.id === employee.departmentId);
  return { ...employee, departmentName: department?.name ?? "" };
}

function matchesQuery(employee: Employee, query: EmployeeQuery): boolean {
  if (query.onlyId && employee.id !== query.onlyId) {
    return false;
  }
  const search = (query.search ?? "").trim().toLowerCase();
  if (search) {
    const haystack = [employee.fullName, employee.code, employee.email]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(search)) {
      return false;
    }
  }
  if (query.departmentId && employee.departmentId !== query.departmentId) {
    return false;
  }
  if (query.status && employee.status !== query.status) {
    return false;
  }
  return true;
}

export class EmployeeService extends BaseService {
  constructor(repo: HrmRepository) {
    super(repo);
  }

  async list(query: EmployeeQuery): Promise<EmployeePage> {
    const state = await this.load();
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 10;
    const filtered = state.employees
      .filter((e) => matchesQuery(e, query))
      .sort((a, b) => a.code.localeCompare(b.code));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
    const items = filtered
      .slice((page - 1) * pageSize, page * pageSize)
      .map((e) => toEmployeeView(state, e));
    return { items, total, page, pageSize, totalPages };
  }

  async getById(id: string): Promise<EmployeeView> {
    const state = await this.load();
    const employee = state.employees.find((e) => e.id === id);
    if (!employee) {
      throw notFound("nhân viên");
    }
    return toEmployeeView(state, employee);
  }

  private validate(
    state: HrmState,
    input: EmployeeInput,
    excludeId: string | null,
  ): void {
    const fields: Record<string, string> = {};
    if (isBlank(input.fullName)) {
      fields.fullName = "Họ tên là bắt buộc";
    }
    if (isBlank(input.email)) {
      fields.email = "Email là bắt buộc";
    } else if (!isValidEmail(input.email ?? "")) {
      fields.email = "Email không đúng định dạng";
    } else {
      const duplicated = state.employees.some(
        (e) =>
          e.id !== excludeId &&
          e.email.toLowerCase() === (input.email ?? "").trim().toLowerCase(),
      );
      if (duplicated) {
        fields.email = "Email đã được sử dụng bởi nhân viên khác";
      }
    }
    if (isBlank(input.departmentId)) {
      fields.departmentId = "Phòng ban là bắt buộc";
    } else if (!state.departments.some((d) => d.id === input.departmentId)) {
      fields.departmentId = "Phòng ban không tồn tại";
    }
    if (!isBlank(input.dateOfBirth) && !isValidDate(input.dateOfBirth ?? "")) {
      fields.dateOfBirth = "Ngày sinh không đúng định dạng";
    }
    if (!isBlank(input.startDate) && !isValidDate(input.startDate ?? "")) {
      fields.startDate = "Ngày vào làm không đúng định dạng";
    }
    if (input.annualLeaveDays !== undefined) {
      const days = input.annualLeaveDays;
      if (!Number.isInteger(days) || days < 0 || days > 366) {
        fields.annualLeaveDays =
          "Số ngày phép năm phải là số nguyên từ 0 đến 366";
      }
    }
    if (Object.keys(fields).length > 0) {
      throw validationError(fields);
    }
  }

  async create(input: EmployeeInput): Promise<EmployeeView> {
    const state = await this.load();
    this.validate(state, input, null);
    state.counters.employee += 1;
    const code = `NV${String(state.counters.employee).padStart(3, "0")}`;
    const employee: Employee = {
      id: code,
      code,
      fullName: (input.fullName ?? "").trim(),
      email: (input.email ?? "").trim(),
      phone: input.phone ?? "",
      dateOfBirth: input.dateOfBirth ?? "",
      gender: input.gender ?? "male",
      address: input.address ?? "",
      departmentId: input.departmentId ?? "",
      position: input.position ?? "",
      startDate: input.startDate ?? "",
      salary: input.salary ?? 0,
      status: input.status ?? "active",
      annualLeaveDays: input.annualLeaveDays ?? DEFAULT_ANNUAL_LEAVE_DAYS,
    };
    state.employees.push(employee);
    await this.save(state);
    return toEmployeeView(state, employee);
  }

  async update(id: string, input: EmployeeInput): Promise<EmployeeView> {
    const state = await this.load();
    const employee = state.employees.find((e) => e.id === id);
    if (!employee) {
      throw notFound("nhân viên");
    }
    this.validate(state, input, id);
    employee.fullName = (input.fullName ?? "").trim();
    employee.email = (input.email ?? "").trim();
    employee.phone = input.phone ?? employee.phone;
    employee.dateOfBirth = input.dateOfBirth ?? employee.dateOfBirth;
    employee.gender = input.gender ?? employee.gender;
    employee.address = input.address ?? employee.address;
    employee.departmentId = input.departmentId ?? employee.departmentId;
    employee.position = input.position ?? employee.position;
    employee.startDate = input.startDate ?? employee.startDate;
    employee.salary = input.salary ?? employee.salary;
    employee.status = input.status ?? employee.status;
    if (input.annualLeaveDays !== undefined) {
      employee.annualLeaveDays = input.annualLeaveDays;
    }
    await this.save(state);
    return toEmployeeView(state, employee);
  }

  async remove(id: string): Promise<void> {
    const state = await this.load();
    const index = state.employees.findIndex((e) => e.id === id);
    if (index < 0) {
      throw notFound("nhân viên");
    }
    state.employees.splice(index, 1);
    state.users = state.users.filter((u) => u.employeeId !== id);
    await this.save(state);
  }

  /** CSV của đúng danh sách đang lọc (không phân trang) — luật kiểm tra số 26. */
  async exportCsv(query: EmployeeQuery): Promise<string> {
    const state = await this.load();
    const rows = state.employees
      .filter((e) => matchesQuery(e, query))
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((e) => toEmployeeView(state, e));
    const escape = (value: string): string =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    const header = "Mã NV,Họ tên,Email,SĐT,Phòng ban,Chức vụ,Ngày vào làm,Trạng thái";
    const lines = rows.map((e) =>
      [
        e.code,
        e.fullName,
        e.email,
        e.phone,
        e.departmentName,
        e.position,
        e.startDate,
        EMPLOYEE_STATUS_LABEL[e.status],
      ]
        .map(escape)
        .join(","),
    );
    return [header, ...lines].join("\n");
  }

  /**
   * Nhập nhân viên từ nội dung CSV (dòng đầu là tiêu đề). Cột bắt buộc:
   * Họ tên, Email, Phòng ban (ghi bằng tên hoặc mã phòng); cột tuỳ chọn:
   * Chức danh, Ngày vào làm (YYYY-MM-DD hoặc DD/MM/YYYY), Lương (số nguyên
   * đồng, chấp nhận phân cách nghìn kiểu 15.000.000). Từng dòng được kiểm
   * tra riêng: chỉ dòng hợp lệ mới được nhập; email trùng (với hệ thống
   * hoặc trong chính file) thì BỎ QUA dòng đó, không ghi đè. Kết quả trả
   * về là báo cáo đầy đủ: bao nhiêu dòng nhập được, dòng nào lỗi vì sao.
   */
  async importCsv(csvText: string): Promise<EmployeeImportReport> {
    if (isBlank(csvText)) {
      throw validationError({ csv: "Nội dung CSV trống" });
    }
    const records = parseCsv(csvText);
    const headerRecord = records[0];
    if (!headerRecord) {
      throw validationError({ csv: "File CSV thiếu dòng tiêu đề" });
    }
    const columns = mapCsvColumns(headerRecord.cells);
    const missing = (
      [
        ["fullName", "Họ tên"],
        ["email", "Email"],
        ["departmentId", "Phòng ban"],
      ] as const
    ).filter(([key]) => columns[key] === undefined);
    if (missing.length > 0) {
      throw validationError({
        csv: `File CSV thiếu cột bắt buộc: ${missing.map(([, label]) => label).join(", ")}`,
      });
    }

    const state = await this.load();
    const existingByEmail = new Map(
      state.employees.map((e) => [e.email.trim().toLowerCase(), e.code]),
    );
    const importedLineByEmail = new Map<string, number>();
    const report: EmployeeImportReport = {
      totalRows: 0,
      importedCount: 0,
      errorCount: 0,
      imported: [],
      errors: [],
    };

    for (const record of records.slice(1)) {
      if (record.cells.every((c) => isBlank(c))) {
        continue; // Dòng trống: bỏ qua, không tính vào tổng số dòng dữ liệu.
      }
      report.totalRows += 1;
      const cell = (key: CsvColumnKey): string =>
        (record.cells[columns[key] ?? -1] ?? "").trim();
      const fullName = cell("fullName");
      const email = cell("email");
      const departmentRaw = cell("departmentId");
      const position = cell("position");
      const startDateRaw = cell("startDate");
      const salaryRaw = cell("salary");
      const reasons: string[] = [];

      if (isBlank(fullName)) {
        reasons.push("Thiếu họ tên");
      }
      const emailKey = email.toLowerCase();
      if (isBlank(email)) {
        reasons.push("Thiếu email");
      } else if (!isValidEmail(email)) {
        reasons.push("Email không đúng định dạng");
      } else if (importedLineByEmail.has(emailKey)) {
        // Kiểm tra trùng-trong-file TRƯỚC trùng-hệ-thống: dòng vừa nhập xong
        // đã nằm trong cả hai tập, và lý do đúng cho dòng sau là "trùng dòng".
        reasons.push(
          `Email trùng với dòng ${importedLineByEmail.get(emailKey)} trong cùng file — bỏ qua`,
        );
      } else if (existingByEmail.has(emailKey)) {
        reasons.push(
          `Email đã tồn tại trong hệ thống (${existingByEmail.get(emailKey)}) — bỏ qua, không ghi đè`,
        );
      }

      let departmentId = "";
      if (isBlank(departmentRaw)) {
        reasons.push("Thiếu phòng ban");
      } else {
        const department = findDepartment(state, departmentRaw);
        if (!department) {
          reasons.push(`Phòng ban không tồn tại: "${departmentRaw}"`);
        } else {
          departmentId = department.id;
        }
      }

      let startDate = "";
      if (!isBlank(startDateRaw)) {
        const parsed = parseImportDate(startDateRaw);
        if (parsed === null) {
          reasons.push(`Ngày vào làm không hợp lệ: "${startDateRaw}"`);
        } else {
          startDate = parsed;
        }
      }

      let salary = 0;
      if (!isBlank(salaryRaw)) {
        const parsed = parseImportSalary(salaryRaw);
        if (parsed === null) {
          reasons.push(`Lương không hợp lệ: "${salaryRaw}"`);
        } else {
          salary = parsed;
        }
      }

      if (reasons.length > 0) {
        report.errors.push({ line: record.line, email, reasons });
        continue;
      }

      state.counters.employee += 1;
      const code = `NV${String(state.counters.employee).padStart(3, "0")}`;
      const employee: Employee = {
        id: code,
        code,
        fullName,
        email,
        phone: "",
        dateOfBirth: "",
        gender: "male",
        address: "",
        departmentId,
        position,
        startDate,
        salary,
        status: "active",
        annualLeaveDays: DEFAULT_ANNUAL_LEAVE_DAYS,
      };
      state.employees.push(employee);
      existingByEmail.set(emailKey, code);
      importedLineByEmail.set(emailKey, record.line);
      report.imported.push({ code, fullName, email });
    }

    report.importedCount = report.imported.length;
    report.errorCount = report.errors.length;
    if (report.importedCount > 0) {
      await this.save(state);
    }
    return report;
  }
}

type CsvColumnKey =
  | "fullName"
  | "email"
  | "departmentId"
  | "position"
  | "startDate"
  | "salary";

const CSV_COLUMN_ALIASES: Record<CsvColumnKey, string[]> = {
  fullName: ["ho ten", "fullname", "full name", "name", "ten nhan vien", "ten"],
  email: ["email", "e-mail", "thu dien tu"],
  departmentId: [
    "phong ban",
    "department",
    "department name",
    "ma phong ban",
    "phong",
    "bo phan",
  ],
  position: ["chuc danh", "chuc vu", "position", "title", "job title"],
  startDate: ["ngay vao lam", "startdate", "start date", "ngay bat dau"],
  salary: ["luong", "salary", "muc luong", "luong thang"],
};

function mapCsvColumns(
  headerCells: string[],
): Partial<Record<CsvColumnKey, number>> {
  const columns: Partial<Record<CsvColumnKey, number>> = {};
  headerCells.forEach((raw, index) => {
    const normalized = normalizeLoose(raw);
    (Object.keys(CSV_COLUMN_ALIASES) as CsvColumnKey[]).forEach((key) => {
      if (
        columns[key] === undefined &&
        CSV_COLUMN_ALIASES[key].includes(normalized)
      ) {
        columns[key] = index;
      }
    });
  });
  return columns;
}

function findDepartment(
  state: HrmState,
  raw: string,
): { id: string } | undefined {
  const byIdOrCode = state.departments.find(
    (d) => d.id === raw || d.code === raw,
  );
  if (byIdOrCode) {
    return byIdOrCode;
  }
  const wanted = normalizeLoose(raw);
  return state.departments.find((d) => normalizeLoose(d.name) === wanted);
}

/** Kiểm tra ngày tồn tại thật trên lịch (30/2 là không hợp lệ, dù Date của
 *  JS tự tràn sang tháng 3 — cổng nhập phải chặt ở điểm này). */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Chấp nhận YYYY-MM-DD hoặc DD/MM/YYYY; trả về dạng chuẩn YYYY-MM-DD. */
function parseImportDate(raw: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) {
    return isRealCalendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
      ? raw
      : null;
  }
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (!dmy) {
    return null;
  }
  const day = Number(dmy[1]);
  const month = Number(dmy[2]);
  const year = Number(dmy[3]);
  if (!isRealCalendarDate(year, month, day)) {
    return null;
  }
  return `${dmy[3] ?? ""}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Lương là số nguyên đồng: chấp nhận "15000000" hoặc phân cách nghìn đúng
 *  nhóm 3 số "15.000.000" / "15,000,000"; chữ, số âm, số thập phân, nhóm
 *  sai ("15.5", "1.00.000") -> không hợp lệ. */
function parseImportSalary(raw: string): number | null {
  const compact = raw.replace(/\s/g, "");
  let digits: string;
  if (/^\d+$/.test(compact)) {
    digits = compact;
  } else if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) {
    digits = compact.replace(/[.,]/g, "");
  } else {
    return null;
  }
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}
