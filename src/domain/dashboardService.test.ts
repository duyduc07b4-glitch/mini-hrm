// Luật 18, 19: dashboard khớp số liệu thật.
import { DashboardService } from "./dashboardService.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { LeaveService } from "./leaveService.js";
import { buildSeedState } from "./seed.js";

describe("DashboardService.summary", () => {
  it("luật 18: tổng nhân viên = 20, tổng phòng ban = 4 với dữ liệu mẫu", async () => {
    const repo = new FakeHrmRepository(
      buildSeedState((plain) => fakeHasher.hash(plain)),
    );
    const summary = await new DashboardService(repo).summary(2026);
    expect(summary.totalEmployees).toBe(20);
    expect(summary.totalDepartments).toBe(4);
  });

  it("luật 19: biểu đồ đủ 4 phòng và tổng các cột bằng tổng số nhân viên", async () => {
    const repo = new FakeHrmRepository(
      buildSeedState((plain) => fakeHasher.hash(plain)),
    );
    const summary = await new DashboardService(repo).summary(2026);
    expect(summary.perDepartment).toHaveLength(4);
    const sum = summary.perDepartment.reduce((acc, d) => acc + d.count, 0);
    expect(sum).toBe(summary.totalEmployees);
    expect(summary.perDepartment.map((d) => d.count)).toEqual([8, 5, 4, 3]);
  });

  it("chưa có dữ liệu (repo rỗng) -> báo lỗi NOT_INITIALIZED", async () => {
    const repo = new FakeHrmRepository(null);
    await expect(new DashboardService(repo).summary(2026)).rejects.toMatchObject({
      code: "NOT_INITIALIZED",
    });
  });

  it("tổng ngày phép toàn công ty: chưa ai nghỉ -> đã dùng 0, còn lại 20 × 10 = 200", async () => {
    const repo = new FakeHrmRepository(
      buildSeedState((plain) => fakeHasher.hash(plain)),
    );
    const summary = await new DashboardService(repo).summary(2026);
    expect(summary.leaveYear).toBe(2026);
    expect(summary.leaveUsedDays).toBe(0);
    expect(summary.leaveRemainingDays).toBe(200);
  });

  it("sau khi duyệt một đơn 3 ngày -> tổng đã dùng 3, còn lại 197", async () => {
    const repo = new FakeHrmRepository(
      buildSeedState((plain) => fakeHasher.hash(plain)),
    );
    const leave = new LeaveService(repo);
    const created = await leave.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-03", reason: "Nghỉ phép năm" },
      "2026-11-28",
    );
    await leave.decide(created.id, "approved", "Quản trị viên", "2026-11-29");
    const summary = await new DashboardService(repo).summary(2026);
    expect(summary.leaveUsedDays).toBe(3);
    expect(summary.leaveRemainingDays).toBe(197);
  });
});
