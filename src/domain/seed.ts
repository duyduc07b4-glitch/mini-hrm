// Dữ liệu mẫu theo spec: đúng 4 phòng ban và 20 nhân viên (luật kiểm tra số 17).
// Mật khẩu được băm bằng hàm hash truyền vào (infra truyền scrypt thật, test truyền hasher giả).
import { DEFAULT_ANNUAL_LEAVE_DAYS } from "./leaveService.js";
import type { Department, Employee, HrmState, User } from "./types.js";

const DEPARTMENTS: Department[] = [
  {
    id: "PB01",
    code: "PB01",
    name: "Kỹ thuật",
    description: "Phát triển và vận hành sản phẩm phần mềm",
    managerName: "Nguyễn Văn An",
  },
  {
    id: "PB02",
    code: "PB02",
    name: "Kinh doanh",
    description: "Bán hàng và chăm sóc khách hàng",
    managerName: "Trần Thị Bình",
  },
  {
    id: "PB03",
    code: "PB03",
    name: "Kế toán",
    description: "Tài chính, kế toán và thuế",
    managerName: "Lê Văn Cường",
  },
  {
    id: "PB04",
    code: "PB04",
    name: "Nhân sự",
    description: "Tuyển dụng và quản trị nhân sự",
    managerName: "Phạm Thị Dung",
  },
];

type EmployeeSeed = [
  code: string,
  fullName: string,
  email: string,
  departmentId: string,
  position: string,
  status: Employee["status"],
  gender: Employee["gender"],
];

const EMPLOYEE_SEEDS: EmployeeSeed[] = [
  ["NV001", "Nguyễn Văn An", "an.nguyen@demo.com", "PB01", "Trưởng phòng Kỹ thuật", "active", "male"],
  ["NV002", "Hoàng Minh Tuấn", "tuan.hoang@demo.com", "PB01", "Lập trình viên cao cấp", "active", "male"],
  ["NV003", "Vũ Đức Long", "long.vu@demo.com", "PB01", "Lập trình viên", "active", "male"],
  ["NV004", "Đặng Quốc Bảo", "bao.dang@demo.com", "PB01", "Kỹ sư kiểm thử", "active", "male"],
  ["NV005", "Bùi Thanh Sơn", "son.bui@demo.com", "PB01", "Lập trình viên", "active", "male"],
  ["NV006", "Đỗ Văn Hùng", "hung.do@demo.com", "PB01", "Kỹ sư DevOps", "active", "male"],
  ["NV007", "Ngô Quang Huy", "huy.ngo@demo.com", "PB01", "Lập trình viên", "probation", "male"],
  ["NV008", "Dương Tiến Dũng", "dung.duong@demo.com", "PB01", "Thực tập sinh kỹ thuật", "probation", "male"],
  ["NV009", "Trần Thị Bình", "binh.tran@demo.com", "PB02", "Trưởng phòng Kinh doanh", "active", "female"],
  ["NV010", "Nguyễn Thị Hoa", "hoa.nguyen@demo.com", "PB02", "Nhân viên kinh doanh", "active", "female"],
  ["NV011", "Lê Minh Khang", "khang.le@demo.com", "PB02", "Nhân viên kinh doanh", "active", "male"],
  ["NV012", "Phạm Thu Trang", "trang.pham@demo.com", "PB02", "Nhân viên kinh doanh", "probation", "female"],
  ["NV013", "Võ Văn Nam", "nam.vo@demo.com", "PB02", "Chăm sóc khách hàng", "active", "male"],
  ["NV014", "Lê Văn Cường", "cuong.le@demo.com", "PB03", "Trưởng phòng Kế toán", "active", "male"],
  ["NV015", "Trần Ngọc Mai", "mai.tran@demo.com", "PB03", "Kế toán viên", "active", "female"],
  ["NV016", "Nguyễn Thu Hằng", "hang.nguyen@demo.com", "PB03", "Kế toán viên", "active", "female"],
  ["NV017", "Đặng Văn Phúc", "phuc.dang@demo.com", "PB03", "Kế toán viên", "resigned", "male"],
  ["NV018", "Phạm Thị Dung", "dung.pham@demo.com", "PB04", "Trưởng phòng Nhân sự", "active", "female"],
  ["NV019", "Hoàng Anh Thư", "thu.hoang@demo.com", "PB04", "Chuyên viên tuyển dụng", "active", "female"],
  ["NV020", "Chu Văn Đức", "duc.chu@demo.com", "PB04", "Nhân viên hành chính", "probation", "male"],
];

function buildEmployees(): Employee[] {
  return EMPLOYEE_SEEDS.map((seed, index) => {
    const [code, fullName, email, departmentId, position, status, gender] = seed;
    const n = index + 1;
    return {
      id: code,
      code,
      fullName,
      email,
      phone: `090${String(1_000_000 + n * 137).slice(0, 7)}`,
      dateOfBirth: `199${n % 10}-${String((n % 9) + 1).padStart(2, "0")}-1${n % 9}`,
      gender,
      address: `Số ${n * 3}, Quận 1, TP. Hồ Chí Minh`,
      departmentId,
      position,
      startDate: `202${n % 5}-${String((n % 12) + 1).padStart(2, "0")}-15`,
      salary: 12_000_000 + n * 750_000,
      status,
      annualLeaveDays: DEFAULT_ANNUAL_LEAVE_DAYS,
    };
  });
}

export function buildSeedState(hash: (plain: string) => string): HrmState {
  const employees = buildEmployees();
  const users: User[] = [
    {
      id: "u-admin",
      email: "admin@demo.com",
      passwordHash: hash("admin123"),
      role: "admin",
      employeeId: null,
      displayName: "Quản trị viên",
    },
    ...employees.map((employee) => ({
      id: `u-${employee.code}`,
      email: employee.email,
      passwordHash: hash("123456"),
      role: "employee" as const,
      employeeId: employee.id,
      displayName: employee.fullName,
    })),
  ];
  return {
    departments: DEPARTMENTS.map((d) => ({ ...d })),
    employees,
    users,
    leaveRequests: [],
    attendance: [],
    counters: { employee: 20, department: 4, leave: 0, attendance: 0 },
  };
}
