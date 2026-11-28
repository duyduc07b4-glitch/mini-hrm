// Nghiệp vụ chấm công cơ bản: vào ca / ra ca theo ngày, mỗi nhân viên 1 bản ghi/ngày.
// (Khối này là phần "cải tiến lớn" theo yêu cầu sản phẩm thật — ngoài spec demo gốc.)
import { BaseService } from "./baseService.js";
import type { HrmRepository } from "./ports.js";
import { DomainError, notFound, validationError } from "./errors.js";
import type { AttendanceRecord } from "./types.js";
import { isValidMonth } from "./validation.js";

export interface AttendanceView extends AttendanceRecord {
  employeeName: string;
  employeeCode: string;
}

/** Một dòng báo cáo chấm công tháng của một nhân viên. */
export interface MonthlyAttendanceSummary {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  month: string;
  /** Số ngày có bản ghi chấm công trong tháng. */
  daysPresent: number;
  /** Số ngày chấm công vào SAU 08:30. */
  lateDays: number;
  /** Tổng phút làm việc (chỉ tính ngày đã chấm công ra). */
  totalWorkMinutes: number;
  /** Tổng giờ làm việc, làm tròn 2 chữ số thập phân. */
  totalWorkHours: number;
}

/** Ngưỡng đi muộn: vào ca sau 08:30 được tính là một ngày đi muộn. */
const LATE_THRESHOLD_MINUTES = 8 * 60 + 30;

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":");
  const total = Number(hours) * 60 + Number(minutes);
  return Number.isFinite(total) ? total : 0;
}

export class AttendanceService extends BaseService {
  constructor(repo: HrmRepository) {
    super(repo);
  }

  async checkIn(
    employeeId: string,
    date: string,
    time: string,
  ): Promise<AttendanceView> {
    const state = await this.load();
    const employee = state.employees.find((e) => e.id === employeeId);
    if (!employee) {
      throw notFound("nhân viên");
    }
    const existing = state.attendance.find(
      (r) => r.employeeId === employeeId && r.date === date,
    );
    if (existing) {
      throw new DomainError(
        "ALREADY_CHECKED_IN",
        "Nhân viên đã chấm công vào cho ngày này",
      );
    }
    state.counters.attendance += 1;
    const record: AttendanceRecord = {
      id: `AT${String(state.counters.attendance).padStart(3, "0")}`,
      employeeId,
      date,
      checkIn: time,
      checkOut: null,
    };
    state.attendance.push(record);
    await this.save(state);
    return { ...record, employeeName: employee.fullName, employeeCode: employee.code };
  }

  async checkOut(
    employeeId: string,
    date: string,
    time: string,
  ): Promise<AttendanceView> {
    const state = await this.load();
    const employee = state.employees.find((e) => e.id === employeeId);
    if (!employee) {
      throw notFound("nhân viên");
    }
    const record = state.attendance.find(
      (r) => r.employeeId === employeeId && r.date === date,
    );
    if (!record || record.checkOut !== null) {
      throw new DomainError(
        "NOT_CHECKED_IN",
        "Chưa có chấm công vào cho ngày này",
      );
    }
    if (time <= record.checkIn) {
      throw new DomainError(
        "INVALID_CHECKOUT",
        "Giờ ra phải sau giờ vào",
      );
    }
    record.checkOut = time;
    await this.save(state);
    return { ...record, employeeName: employee.fullName, employeeCode: employee.code };
  }

  /**
   * Báo cáo chấm công theo tháng (định dạng YYYY-MM) cho từng nhân viên:
   * số ngày công, số ngày đi muộn (vào sau 08:30) và tổng giờ làm (ra − vào).
   * Mọi nhân viên đều có một dòng — chưa chấm công ngày nào thì các số bằng 0.
   * Bản ghi chưa chấm công ra vẫn tính là một ngày công nhưng cộng 0 giờ làm.
   */
  async monthlyReport(
    month: string,
    filter?: { employeeId?: string },
  ): Promise<MonthlyAttendanceSummary[]> {
    if (!isValidMonth(month)) {
      throw validationError({
        month: "Tháng phải theo định dạng YYYY-MM (ví dụ 2026-11)",
      });
    }
    const state = await this.load();
    return state.employees
      .filter((e) => !filter?.employeeId || e.id === filter.employeeId)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((employee) => {
        const records = state.attendance.filter(
          (r) => r.employeeId === employee.id && r.date.startsWith(month),
        );
        let lateDays = 0;
        let totalWorkMinutes = 0;
        for (const record of records) {
          if (timeToMinutes(record.checkIn) > LATE_THRESHOLD_MINUTES) {
            lateDays += 1;
          }
          if (record.checkOut !== null) {
            const worked = timeToMinutes(record.checkOut) - timeToMinutes(record.checkIn);
            if (worked > 0) {
              totalWorkMinutes += worked;
            }
          }
        }
        const department = state.departments.find(
          (d) => d.id === employee.departmentId,
        );
        return {
          employeeId: employee.id,
          employeeCode: employee.code,
          employeeName: employee.fullName,
          departmentName: department?.name ?? "",
          month,
          daysPresent: records.length,
          lateDays,
          totalWorkMinutes,
          totalWorkHours: Math.round((totalWorkMinutes / 60) * 100) / 100,
        };
      });
  }

  /** CSV của báo cáo chấm công tháng — cùng số liệu với monthlyReport. */
  async exportMonthlyCsv(
    month: string,
    filter?: { employeeId?: string },
  ): Promise<string> {
    const rows = await this.monthlyReport(month, filter);
    const escape = (value: string): string =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    const header =
      "Mã NV,Họ tên,Phòng ban,Tháng,Số ngày công,Số ngày đi muộn,Tổng giờ làm";
    const lines = rows.map((r) =>
      [
        r.employeeCode,
        r.employeeName,
        r.departmentName,
        r.month,
        String(r.daysPresent),
        String(r.lateDays),
        r.totalWorkHours.toFixed(2),
      ]
        .map(escape)
        .join(","),
    );
    return [header, ...lines].join("\n");
  }

  async list(filter?: {
    employeeId?: string;
    date?: string;
  }): Promise<AttendanceView[]> {
    const state = await this.load();
    return state.attendance
      .filter((r) => !filter?.employeeId || r.employeeId === filter.employeeId)
      .filter((r) => !filter?.date || r.date === filter.date)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .map((r) => {
        const employee = state.employees.find((e) => e.id === r.employeeId);
        return {
          ...r,
          employeeName: employee?.fullName ?? "",
          employeeCode: employee?.code ?? "",
        };
      });
  }
}
