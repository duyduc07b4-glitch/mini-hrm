// Nghiệp vụ nghỉ phép: nhân viên tạo đơn, quản trị duyệt/từ chối.
// Mỗi nhân viên có TỔNG số ngày phép năm của riêng mình (mặc định 10 ngày,
// quản trị sửa được trong hồ sơ nhân viên); đơn chỉ được tạo/duyệt khi số
// ngày xin nghỉ không vượt số ngày còn lại của (các) năm liên quan.
// (Khối này là phần "cải tiến lớn" theo yêu cầu sản phẩm thật — ngoài spec demo gốc.)
import { BaseService } from "./baseService.js";
import type { HrmRepository } from "./ports.js";
import { DomainError, notFound, validationError } from "./errors.js";
import type {
  Employee,
  HrmState,
  LeaveRequest,
  LeaveStatus,
} from "./types.js";
import { isBlank, isValidDate } from "./validation.js";

/** Số ngày phép năm mặc định khi nhân viên chưa được đặt riêng (theo năm dương lịch). */
export const DEFAULT_ANNUAL_LEAVE_DAYS = 10;

export interface LeaveInput {
  startDate?: string;
  endDate?: string;
  reason?: string;
}

export interface LeaveBalance {
  year: number;
  allowance: number;
  used: number;
  remaining: number;
}

export interface LeaveView extends LeaveRequest {
  employeeName: string;
  employeeCode: string;
  /** Số ngày nghỉ của đơn (tính cả ngày bắt đầu và ngày kết thúc). */
  days: number;
}

function parseDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1));
}

/** Số ngày dương lịch từ startDate đến endDate, tính cả hai đầu (UTC, tránh lệch múi giờ). */
export function leaveDays(startDate: string, endDate: string): number {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

/** Chia số ngày nghỉ theo từng năm dương lịch (đơn qua giao thừa tách làm hai phần). */
export function leaveDaysByYear(startDate: string, endDate: string): Map<number, number> {
  const result = new Map<number, number>();
  let cursor = parseDate(startDate);
  const end = parseDate(endDate);
  while (cursor.getTime() <= end.getTime()) {
    const year = cursor.getUTCFullYear();
    const yearEnd = new Date(Date.UTC(year, 11, 31));
    const segmentEnd = end.getTime() < yearEnd.getTime() ? end : yearEnd;
    const days = Math.round((segmentEnd.getTime() - cursor.getTime()) / 86400000) + 1;
    result.set(year, (result.get(year) ?? 0) + days);
    cursor = new Date(Date.UTC(year + 1, 0, 1));
  }
  return result;
}

/**
 * Tổng ngày phép năm của một nhân viên: lấy số đã đặt riêng trong hồ sơ;
 * dữ liệu cũ chưa có trường này (hoặc giá trị không hợp lệ) thì dùng mặc định.
 */
export function allowanceOf(employee: Employee | undefined): number {
  const value = employee?.annualLeaveDays;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : DEFAULT_ANNUAL_LEAVE_DAYS;
}

/** Số ngày phép đã dùng = tổng ngày của các đơn ĐÃ DUYỆT (đơn chờ/từ chối không trừ). */
export function usedLeaveDays(
  state: HrmState,
  employeeId: string,
  year: number,
): number {
  let used = 0;
  for (const r of state.leaveRequests) {
    if (r.employeeId !== employeeId || r.status !== "approved") {
      continue;
    }
    used += leaveDaysByYear(r.startDate, r.endDate).get(year) ?? 0;
  }
  return used;
}

/** Số dư phép của một nhân viên trong một năm: tổng riêng − đã dùng (đơn đã duyệt). */
export function computeLeaveBalance(
  state: HrmState,
  employeeId: string,
  year: number,
): LeaveBalance {
  const employee = state.employees.find((e) => e.id === employeeId);
  const allowance = allowanceOf(employee);
  const used = usedLeaveDays(state, employeeId, year);
  return { year, allowance, used, remaining: allowance - used };
}

export class LeaveService extends BaseService {
  constructor(repo: HrmRepository) {
    super(repo);
  }

  private view(state: HrmState, request: LeaveRequest): LeaveView {
    const employee = state.employees.find((e) => e.id === request.employeeId);
    return {
      ...request,
      employeeName: employee?.fullName ?? "",
      employeeCode: employee?.code ?? "",
      days: leaveDays(request.startDate, request.endDate),
    };
  }

  private computeBalance(state: HrmState, employeeId: string, year: number): LeaveBalance {
    return computeLeaveBalance(state, employeeId, year);
  }

  /** Số ngày phép còn lại của một nhân viên trong một năm. */
  async balance(employeeId: string, year: number): Promise<LeaveBalance> {
    const state = await this.load();
    if (!state.employees.some((e) => e.id === employeeId)) {
      throw notFound("nhân viên");
    }
    return this.computeBalance(state, employeeId, year);
  }

  /**
   * Kiểm tra một khoảng nghỉ có vừa số dư của mọi năm liên quan không.
   * Trả về thông báo lỗi đầu tiên gặp, hoặc null khi đủ số dư.
   */
  private checkBalance(
    state: HrmState,
    employeeId: string,
    startDate: string,
    endDate: string,
  ): string | null {
    for (const [year, days] of leaveDaysByYear(startDate, endDate)) {
      const balance = this.computeBalance(state, employeeId, year);
      if (days > balance.remaining) {
        return (
          `Vượt quá số ngày phép còn lại năm ${year} ` +
          `(còn ${balance.remaining} ngày, đơn này cần ${days} ngày)`
        );
      }
    }
    return null;
  }

  async create(
    employeeId: string,
    input: LeaveInput,
    today: string,
  ): Promise<LeaveView> {
    const state = await this.load();
    const employee = state.employees.find((e) => e.id === employeeId);
    if (!employee) {
      throw notFound("nhân viên");
    }
    const fields: Record<string, string> = {};
    if (isBlank(input.startDate) || !isValidDate(input.startDate ?? "")) {
      fields.startDate = "Ngày bắt đầu không hợp lệ";
    }
    if (isBlank(input.endDate) || !isValidDate(input.endDate ?? "")) {
      fields.endDate = "Ngày kết thúc không hợp lệ";
    }
    if (
      !fields.startDate &&
      !fields.endDate &&
      (input.startDate ?? "") > (input.endDate ?? "")
    ) {
      fields.endDate = "Ngày kết thúc phải sau ngày bắt đầu";
    }
    if (isBlank(input.reason)) {
      fields.reason = "Lý do nghỉ là bắt buộc";
    }
    if (Object.keys(fields).length === 0) {
      const overBalance = this.checkBalance(
        state,
        employeeId,
        input.startDate ?? "",
        input.endDate ?? "",
      );
      if (overBalance) {
        fields.endDate = overBalance;
      }
    }
    if (Object.keys(fields).length > 0) {
      throw validationError(fields);
    }
    state.counters.leave += 1;
    const request: LeaveRequest = {
      id: `LV${String(state.counters.leave).padStart(3, "0")}`,
      employeeId,
      startDate: input.startDate ?? "",
      endDate: input.endDate ?? "",
      reason: (input.reason ?? "").trim(),
      status: "pending",
      createdAt: today,
      decidedBy: null,
      decidedAt: null,
    };
    state.leaveRequests.push(request);
    await this.save(state);
    return this.view(state, request);
  }

  async list(filter?: {
    status?: LeaveStatus | "";
    employeeId?: string;
  }): Promise<LeaveView[]> {
    const state = await this.load();
    return state.leaveRequests
      .filter((r) => !filter?.status || r.status === filter.status)
      .filter((r) => !filter?.employeeId || r.employeeId === filter.employeeId)
      .sort((a, b) => b.id.localeCompare(a.id))
      .map((r) => this.view(state, r));
  }

  async decide(
    id: string,
    decision: "approved" | "rejected",
    deciderName: string,
    today: string,
  ): Promise<LeaveView> {
    const state = await this.load();
    const request = state.leaveRequests.find((r) => r.id === id);
    if (!request) {
      throw notFound("đơn nghỉ phép");
    }
    if (request.status !== "pending") {
      throw new DomainError(
        "LEAVE_ALREADY_DECIDED",
        "Đơn nghỉ phép này đã được xử lý",
      );
    }
    if (decision === "approved") {
      // Chốt lại số dư lúc duyệt: hai đơn chờ cùng lúc không thể cùng
      // vượt trần chỉ vì lúc tạo đơn số dư vẫn còn.
      const overBalance = this.checkBalance(
        state,
        request.employeeId,
        request.startDate,
        request.endDate,
      );
      if (overBalance) {
        throw new DomainError("LEAVE_INSUFFICIENT_BALANCE", overBalance);
      }
    }
    request.status = decision;
    request.decidedBy = deciderName;
    request.decidedAt = today;
    await this.save(state);
    return this.view(state, request);
  }
}
