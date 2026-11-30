// Điểm lắp ráp (composition root): nơi duy nhất nối ui -> domain -> infra lại với nhau.
// Chạy: npm run dev  (hoặc npm run build && npm start). Mặc định cổng 3000, dữ liệu ở data/hrm.json.
import { dirname, join } from "node:path";
import { AttendanceService } from "./domain/attendanceService.js";
import { AuthService } from "./domain/authService.js";
import { DashboardService } from "./domain/dashboardService.js";
import { DepartmentService } from "./domain/departmentService.js";
import { EmployeeService } from "./domain/employeeService.js";
import { LeaveService } from "./domain/leaveService.js";
import { buildSeedState } from "./domain/seed.js";
import { FileSessionManager } from "./infra/fileSessionManager.js";
import { JsonFileRepository } from "./infra/jsonFileRepository.js";
import { ScryptPasswordHasher } from "./infra/scryptPasswordHasher.js";
import type { Services } from "./ui/handlers.js";
import { createHrmServer } from "./ui/httpServer.js";

const dataFile =
  process.env.HRM_DATA_FILE ?? join(process.cwd(), "data", "hrm.json");
// Phiên đăng nhập lưu bền vào file riêng cạnh file dữ liệu (chỉ chứa băm
// token), để khởi động lại máy chủ không làm mọi người bị đăng xuất.
const sessionsFile =
  process.env.HRM_SESSIONS_FILE ?? join(dirname(dataFile), "sessions.json");
const repo = new JsonFileRepository(dataFile);
const hasher = new ScryptPasswordHasher();

if ((await repo.load()) === null) {
  await repo.save(buildSeedState((plain) => hasher.hash(plain)));
  process.stdout.write(`Đã nạp dữ liệu mẫu vào ${dataFile}\n`);
}

const services: Services = {
  auth: new AuthService(repo, hasher, new FileSessionManager(sessionsFile)),
  employees: new EmployeeService(repo),
  departments: new DepartmentService(repo),
  dashboard: new DashboardService(repo),
  leave: new LeaveService(repo),
  attendance: new AttendanceService(repo),
};

const port = Number(process.env.PORT ?? 3000);
const server = createHrmServer(services);
server.listen(port, () => {
  process.stdout.write(`Mini HRM đang chạy tại http://localhost:${port}\n`);
});
