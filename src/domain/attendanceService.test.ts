// Nghiệp vụ chấm công cơ bản (khối cải tiến lớn): vào ca / ra ca, mỗi ngày một bản ghi.
import { AttendanceService } from "./attendanceService.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { buildSeedState } from "./seed.js";

function makeService() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return { repo, service: new AttendanceService(repo) };
}

describe("AttendanceService", () => {
  it("chấm công vào -> bản ghi có giờ vào, chưa có giờ ra", async () => {
    const { service } = makeService();
    const record = await service.checkIn("NV001", "2026-11-28", "08:00");
    expect(record.id).toBe("AT001");
    expect(record.checkIn).toBe("08:00");
    expect(record.checkOut).toBeNull();
    expect(record.employeeName).toBe("Nguyễn Văn An");
  });

  it("chấm công vào hai lần trong ngày -> bị chặn", async () => {
    const { service } = makeService();
    await service.checkIn("NV001", "2026-11-28", "08:00");
    await expect(service.checkIn("NV001", "2026-11-28", "08:05")).rejects.toMatchObject({
      code: "ALREADY_CHECKED_IN",
    });
  });

  it("chấm công ra sau khi vào -> ghi giờ ra; ra khi chưa vào -> bị chặn", async () => {
    const { service } = makeService();
    await expect(service.checkOut("NV002", "2026-11-28", "17:00")).rejects.toMatchObject({
      code: "NOT_CHECKED_IN",
    });
    await service.checkIn("NV002", "2026-11-28", "08:30");
    const out = await service.checkOut("NV002", "2026-11-28", "17:30");
    expect(out.checkOut).toBe("17:30");
  });

  it("giờ ra không sau giờ vào -> bị chặn", async () => {
    const { service } = makeService();
    await service.checkIn("NV003", "2026-11-28", "09:00");
    await expect(service.checkOut("NV003", "2026-11-28", "08:00")).rejects.toMatchObject({
      code: "INVALID_CHECKOUT",
    });
  });

  it("lọc danh sách theo ngày và theo nhân viên", async () => {
    const { service } = makeService();
    await service.checkIn("NV001", "2026-11-28", "08:00");
    await service.checkIn("NV002", "2026-11-28", "08:10");
    await service.checkIn("NV001", "2026-11-29", "08:00");
    expect(await service.list({ date: "2026-11-28" })).toHaveLength(2);
    expect(await service.list({ employeeId: "NV001" })).toHaveLength(2);
  });
});

describe("AttendanceService.monthlyReport — báo cáo chấm công tháng", () => {
  // NV001 trong tháng 11/2026: 3 ngày công —
  //   02/11: vào 08:00, ra 17:00 (đúng giờ, 9 giờ)
  //   03/11: vào 08:45, ra 17:15 (muộn, 8.5 giờ)
  //   04/11: vào đúng 08:30 (không tính muộn), chưa chấm công ra (0 giờ)
  // NV002: 1 ngày tháng 11 (vào 09:00 -> muộn, 9 giờ) + 1 ngày tháng 10.
  async function seedReportData(service: AttendanceService) {
    await service.checkIn("NV001", "2026-11-02", "08:00");
    await service.checkOut("NV001", "2026-11-02", "17:00");
    await service.checkIn("NV001", "2026-11-03", "08:45");
    await service.checkOut("NV001", "2026-11-03", "17:15");
    await service.checkIn("NV001", "2026-11-04", "08:30");
    await service.checkIn("NV002", "2026-11-02", "09:00");
    await service.checkOut("NV002", "2026-11-02", "18:00");
    await service.checkIn("NV002", "2026-10-30", "09:00");
    await service.checkOut("NV002", "2026-10-30", "18:00");
  }

  it("tổng hợp đúng số ngày công, số ngày đi muộn và tổng giờ làm", async () => {
    const { service } = makeService();
    await seedReportData(service);
    const rows = await service.monthlyReport("2026-11");
    const nv001 = rows.find((r) => r.employeeId === "NV001");
    expect(nv001).toMatchObject({
      employeeCode: "NV001",
      employeeName: "Nguyễn Văn An",
      departmentName: "Kỹ thuật",
      month: "2026-11",
      daysPresent: 3,
      lateDays: 1,
      totalWorkMinutes: 540 + 510,
      totalWorkHours: 17.5,
    });
  });

  it("chỉ tính bản ghi trong tháng được chọn, tháng khác không lẫn vào", async () => {
    const { service } = makeService();
    await seedReportData(service);
    const november = await service.monthlyReport("2026-11");
    expect(november.find((r) => r.employeeId === "NV002")).toMatchObject({
      daysPresent: 1,
      lateDays: 1,
      totalWorkHours: 9,
    });
    const october = await service.monthlyReport("2026-10");
    expect(october.find((r) => r.employeeId === "NV002")?.daysPresent).toBe(1);
    expect(october.find((r) => r.employeeId === "NV001")?.daysPresent).toBe(0);
  });

  it("vào đúng 08:30 không tính là muộn; chưa chấm công ra vẫn tính ngày công nhưng 0 giờ", async () => {
    const { service } = makeService();
    await service.checkIn("NV003", "2026-11-05", "08:30");
    await service.checkIn("NV003", "2026-11-06", "08:31");
    await service.checkOut("NV003", "2026-11-06", "17:31");
    const rows = await service.monthlyReport("2026-11", { employeeId: "NV003" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      daysPresent: 2,
      lateDays: 1,
      totalWorkMinutes: 540,
    });
  });

  it("nhân viên chưa chấm công ngày nào vẫn có dòng với mọi số bằng 0", async () => {
    const { service } = makeService();
    await seedReportData(service);
    const rows = await service.monthlyReport("2026-11");
    expect(rows).toHaveLength(20);
    expect(rows.find((r) => r.employeeId === "NV005")).toMatchObject({
      daysPresent: 0,
      lateDays: 0,
      totalWorkMinutes: 0,
      totalWorkHours: 0,
    });
  });

  it("lọc theo employeeId -> chỉ trả đúng một dòng của nhân viên đó", async () => {
    const { service } = makeService();
    await seedReportData(service);
    const rows = await service.monthlyReport("2026-11", { employeeId: "NV002" });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.employeeId).toBe("NV002");
  });

  it("tháng sai định dạng -> lỗi VALIDATION ở trường month", async () => {
    const { service } = makeService();
    await expect(service.monthlyReport("2026-13")).rejects.toMatchObject({
      code: "VALIDATION",
      fields: { month: expect.any(String) },
    });
    await expect(service.monthlyReport("11/2026")).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("xuất CSV: đúng header và dòng số liệu của từng nhân viên", async () => {
    const { service } = makeService();
    await seedReportData(service);
    const csv = await service.exportMonthlyCsv("2026-11");
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Mã NV,Họ tên,Phòng ban,Tháng,Số ngày công,Số ngày đi muộn,Tổng giờ làm",
    );
    expect(lines).toHaveLength(21);
    expect(lines).toContain("NV001,Nguyễn Văn An,Kỹ thuật,2026-11,3,1,17.50");
    expect(lines).toContain("NV002,Hoàng Minh Tuấn,Kỹ thuật,2026-11,1,1,9.00");
  });
});
