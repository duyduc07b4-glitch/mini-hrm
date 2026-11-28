// Lớp DOMAIN — kiểu dữ liệu nghiệp vụ của Mini HRM.
// Thuần dữ liệu: không import infra/ui, không đọc process.env, không gọi setTimeout.

export type EmployeeStatus = "active" | "probation" | "resigned";
export type Gender = "male" | "female";
export type Role = "admin" | "employee";
export type LeaveStatus = "pending" | "approved" | "rejected";

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string;
  managerName: string;
}

export interface Employee {
  id: string;
  code: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: Gender;
  address: string;
  departmentId: string;
  position: string;
  startDate: string;
  salary: number;
  status: EmployeeStatus;
  /** Tổng số ngày phép năm của riêng nhân viên này (quản trị sửa được). */
  annualLeaveDays: number;
}

export interface User {
  id: string;
  email: string;
  /** Luôn là chuỗi băm (hash) do infra tạo — không bao giờ là mật khẩu thuần. */
  passwordHash: string;
  role: Role;
  employeeId: string | null;
  displayName: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  checkIn: string;
  checkOut: string | null;
}

/** Toàn bộ trạng thái của hệ thống — đơn vị lưu trữ duy nhất qua cổng HrmRepository. */
export interface HrmState {
  departments: Department[];
  employees: Employee[];
  users: User[];
  leaveRequests: LeaveRequest[];
  attendance: AttendanceRecord[];
  counters: {
    employee: number;
    department: number;
    leave: number;
    attendance: number;
  };
}

export const EMPLOYEE_STATUS_LABEL: Record<EmployeeStatus, string> = {
  active: "Đang làm việc",
  probation: "Thử việc",
  resigned: "Đã nghỉ việc",
};

/** Màu nhãn trạng thái theo spec: xanh lá / vàng / xám. */
export const EMPLOYEE_STATUS_COLOR: Record<EmployeeStatus, string> = {
  active: "green",
  probation: "yellow",
  resigned: "gray",
};

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
};

export const GENDER_LABEL: Record<Gender, string> = {
  male: "Nam",
  female: "Nữ",
};
