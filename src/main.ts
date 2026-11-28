// Điểm lắp ráp (composition root): nơi duy nhất nối ui -> domain -> infra lại với nhau.
// Chạy: npm run dev  (hoặc npm run build && npm start). Mặc định cổng 3000, dữ liệu ở data/hrm.json.
import { join } from "node:path";
import { AttendanceService } from "./domain/attendanceService.js";
import { AuthService } from "./domain/authService.js";
import { DashboardService } from "./domain/dashboardService.js";
import { DepartmentService } from "./domain/departmentService.js";
import { EmployeeService } from "./domain/employeeService.js";
import { LeaveService } from "./domain/leaveService.js";
import { buildSeedState } from "./domain/seed.js";
import { InMemorySessionManager } from "./infra/inMemorySessionManager.js";
import { JsonFileRepository } from "./infra/jsonFileRepository.js";
import { ScryptPasswordHasher } from "./infra/scryptPasswordHasher.js";
import type { Services } from "./ui/handlers.js";
import { createHrmServer } from "./ui/httpServer.js";

const dataFile =
  process.env.HRM_DATA_FILE ?? join(process.cwd(), "data", "hrm.json");
const repo = new JsonFileRepository(dataFile);
const hasher = new ScryptPasswordHasher();

if ((await repo.load()) === null) {
  await repo.save(buildSeedState((plain) => hasher.hash(plain)));
  process.stdout.write(`Đã nạp dữ liệu mẫu vào ${dataFile}\n`);
}

const services: Services = {
  auth: new AuthService(repo, hasher, new InMemorySessionManager()),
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
