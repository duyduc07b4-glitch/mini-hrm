// Số liệu tổng quan cho trang Dashboard (luật 18–19):
// tổng nhân viên, tổng phòng ban, và số nhân viên theo từng phòng ban.
// Cộng thêm tổng ngày phép đã dùng / còn lại của toàn công ty trong năm.
import { BaseService } from "./baseService.js";
import type { HrmRepository } from "./ports.js";
import { countInDepartment } from "./departmentService.js";
import { computeLeaveBalance } from "./leaveService.js";

export interface DepartmentCount {
  departmentId: string;
  code: string;
  name: string;
  count: number;
}

export interface DashboardSummary {
  totalEmployees: number;
  totalDepartments: number;
  perDepartment: DepartmentCount[];
  pendingLeaveRequests: number;
  /** Năm áp dụng cho hai tổng ngày phép bên dưới. */
  leaveYear: number;
  /** Tổng ngày phép ĐÃ DÙNG (đơn đã duyệt) của toàn công ty trong năm. */
  leaveUsedDays: number;
  /** Tổng ngày phép CÒN LẠI của toàn công ty trong năm. */
  leaveRemainingDays: number;
}

export class DashboardService extends BaseService {
  constructor(repo: HrmRepository) {
    super(repo);
  }

  async summary(year: number): Promise<DashboardSummary> {
    const state = await this.load();
    const perDepartment = state.departments.map((d) => ({
      departmentId: d.id,
      code: d.code,
      name: d.name,
      count: countInDepartment(state, d.id),
    }));
    let leaveUsedDays = 0;
    let leaveRemainingDays = 0;
    for (const employee of state.employees) {
      const balance = computeLeaveBalance(state, employee.id, year);
      leaveUsedDays += balance.used;
      leaveRemainingDays += balance.remaining;
    }
    return {
      totalEmployees: state.employees.length,
      totalDepartments: state.departments.length,
      perDepartment,
      pendingLeaveRequests: state.leaveRequests.filter(
        (r) => r.status === "pending",
      ).length,
      leaveYear: year,
      leaveUsedDays,
      leaveRemainingDays,
    };
  }
}
