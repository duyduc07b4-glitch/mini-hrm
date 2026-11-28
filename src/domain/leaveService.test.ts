// Nghiệp vụ nghỉ phép (khối cải tiến lớn): tạo đơn, duyệt/từ chối, chặn xử lý hai lần.
import { EmployeeService } from "./employeeService.js";
import { DomainError } from "./errors.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { LeaveService } from "./leaveService.js";
import { buildSeedState } from "./seed.js";

function makeService() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return { repo, service: new LeaveService(repo) };
}

describe("LeaveService", () => {
  it("tạo đơn hợp lệ -> trạng thái pending, mã LV001", async () => {
    const { service } = makeService();
    const created = await service.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-03", reason: "Nghỉ phép năm" },
      "2026-11-28",
    );
    expect(created.id).toBe("LV001");
    expect(created.status).toBe("pending");
    expect(created.employeeName).toBe("Hoàng Minh Tuấn");
  });

  it("ngày kết thúc trước ngày bắt đầu -> lỗi trường endDate", async () => {
    const { service } = makeService();
    const error = await service
      .create(
        "NV002",
        { startDate: "2026-12-03", endDate: "2026-12-01", reason: "Việc riêng" },
        "2026-11-28",
      )
      .catch((e) => e);
    expect((error as DomainError).fields?.endDate).toBeTruthy();
  });

  it("thiếu lý do -> lỗi trường reason; nhân viên không tồn tại -> NOT_FOUND", async () => {
    const { service } = makeService();
    const error = await service
      .create(
        "NV002",
        { startDate: "2026-12-01", endDate: "2026-12-01", reason: "" },
        "2026-11-28",
      )
      .catch((e) => e);
    expect((error as DomainError).fields?.reason).toBeTruthy();
    await expect(
      service.create(
        "NV999",
        { startDate: "2026-12-01", endDate: "2026-12-01", reason: "Ốm" },
        "2026-11-28",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("duyệt đơn -> approved và ghi người duyệt; xử lý lần hai bị chặn", async () => {
    const { service } = makeService();
    const created = await service.create(
      "NV003",
      { startDate: "2026-12-05", endDate: "2026-12-05", reason: "Khám bệnh" },
      "2026-11-28",
    );
    const decided = await service.decide(created.id, "approved", "Quản trị viên", "2026-11-29");
    expect(decided.status).toBe("approved");
    expect(decided.decidedBy).toBe("Quản trị viên");
    await expect(
      service.decide(created.id, "rejected", "Quản trị viên", "2026-11-29"),
    ).rejects.toMatchObject({ code: "LEAVE_ALREADY_DECIDED" });
  });

  it("từ chối đơn -> rejected; lọc theo nhân viên và trạng thái", async () => {
    const { service } = makeService();
    const a = await service.create(
      "NV004",
      { startDate: "2026-12-10", endDate: "2026-12-11", reason: "Việc gia đình" },
      "2026-11-28",
    );
    await service.create(
      "NV005",
      { startDate: "2026-12-12", endDate: "2026-12-12", reason: "Nghỉ bù" },
      "2026-11-28",
    );
    await service.decide(a.id, "rejected", "Quản trị viên", "2026-11-29");
    const rejected = await service.list({ status: "rejected" });
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.id).toBe(a.id);
    const ofNv005 = await service.list({ employeeId: "NV005" });
    expect(ofNv005).toHaveLength(1);
    expect(ofNv005[0]?.status).toBe("pending");
  });
});

describe("LeaveService — số ngày phép năm (mặc định 10 ngày/năm)", () => {
  it("số dư ban đầu 10/10; đơn đã duyệt 3 ngày -> còn 7; đơn chờ/từ chối không trừ", async () => {
    const { service } = makeService();
    const before = await service.balance("NV002", 2026);
    expect(before).toEqual({ year: 2026, allowance: 10, used: 0, remaining: 10 });

    const pending = await service.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-03", reason: "Nghỉ phép năm" },
      "2026-11-28",
    );
    expect(pending.days).toBe(3);
    expect((await service.balance("NV002", 2026)).used).toBe(0);
    await service.decide(pending.id, "approved", "Quản trị viên", "2026-11-29");
    expect(await service.balance("NV002", 2026)).toEqual({
      year: 2026,
      allowance: 10,
      used: 3,
      remaining: 7,
    });

    const rejected = await service.create(
      "NV002",
      { startDate: "2026-12-10", endDate: "2026-12-11", reason: "Việc riêng" },
      "2026-11-28",
    );
    await service.decide(rejected.id, "rejected", "Quản trị viên", "2026-11-29");
    expect((await service.balance("NV002", 2026)).used).toBe(3);
  });

  it("tạo đơn vượt số dư -> lỗi trường endDate, không tạo đơn", async () => {
    const { service } = makeService();
    const big = await service.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-08", reason: "Nghỉ dài" },
      "2026-11-28",
    );
    await service.decide(big.id, "approved", "Quản trị viên", "2026-11-29");
    const error = await service
      .create(
        "NV002",
        { startDate: "2026-12-20", endDate: "2026-12-22", reason: "Thêm 3 ngày" },
        "2026-11-28",
      )
      .catch((e) => e);
    expect((error as DomainError).fields?.endDate).toContain("còn 2 ngày");
    expect((await service.list({ employeeId: "NV002" })).filter((r) => r.status === "pending")).toHaveLength(0);
  });

  it("duyệt đơn thứ hai vượt trần chung -> LEAVE_INSUFFICIENT_BALANCE, đơn giữ pending", async () => {
    const { service } = makeService();
    const first = await service.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-08", reason: "Nghỉ 8 ngày" },
      "2026-11-28",
    );
    const second = await service.create(
      "NV002",
      { startDate: "2026-12-10", endDate: "2026-12-14", reason: "Nghỉ 5 ngày" },
      "2026-11-28",
    );
    await service.decide(first.id, "approved", "Quản trị viên", "2026-11-29");
    await expect(
      service.decide(second.id, "approved", "Quản trị viên", "2026-11-29"),
    ).rejects.toMatchObject({ code: "LEAVE_INSUFFICIENT_BALANCE" });
    const stillPending = (await service.list({ employeeId: "NV002" })).find(
      (r) => r.id === second.id,
    );
    expect(stillPending?.status).toBe("pending");
    // Từ chối đơn vượt trần vẫn được (không tốn số dư).
    await service.decide(second.id, "rejected", "Quản trị viên", "2026-11-29");
  });

  it("đơn qua giao thừa tách ngày theo từng năm; số dư mỗi năm tính riêng", async () => {
    const { service } = makeService();
    const cross = await service.create(
      "NV002",
      { startDate: "2026-12-30", endDate: "2027-01-02", reason: "Nghỉ Tết" },
      "2026-11-28",
    );
    expect(cross.days).toBe(4);
    await service.decide(cross.id, "approved", "Quản trị viên", "2026-11-29");
    expect(await service.balance("NV002", 2026)).toEqual({
      year: 2026,
      allowance: 10,
      used: 2,
      remaining: 8,
    });
    expect(await service.balance("NV002", 2027)).toEqual({
      year: 2027,
      allowance: 10,
      used: 2,
      remaining: 8,
    });
  });

  it("balance của nhân viên không tồn tại -> NOT_FOUND", async () => {
    const { service } = makeService();
    await expect(service.balance("NV999", 2026)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("LeaveService — tổng ngày phép RIÊNG theo từng nhân viên", () => {
  function makeServices() {
    const repo = new FakeHrmRepository(
      buildSeedState((plain) => fakeHasher.hash(plain)),
    );
    return {
      repo,
      leave: new LeaveService(repo),
      employees: new EmployeeService(repo),
    };
  }

  async function setAllowance(
    employees: EmployeeService,
    id: string,
    days: number,
  ): Promise<void> {
    const current = await employees.getById(id);
    await employees.update(id, {
      fullName: current.fullName,
      email: current.email,
      departmentId: current.departmentId,
      annualLeaveDays: days,
    });
  }

  it("sửa tổng ngày phép 10 -> 20: số dư theo tổng mới, đơn 15 ngày (vượt mặc định) tạo được", async () => {
    const { leave, employees } = makeServices();
    await setAllowance(employees, "NV002", 20);
    expect(await leave.balance("NV002", 2026)).toEqual({
      year: 2026,
      allowance: 20,
      used: 0,
      remaining: 20,
    });
    const created = await leave.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-15", reason: "Nghỉ dài 15 ngày" },
      "2026-11-28",
    );
    expect(created.days).toBe(15);
    await leave.decide(created.id, "approved", "Quản trị viên", "2026-11-29");
    expect(await leave.balance("NV002", 2026)).toEqual({
      year: 2026,
      allowance: 20,
      used: 15,
      remaining: 5,
    });
    // Nhân viên khác vẫn giữ mặc định 10 — tổng riêng không lan sang người khác.
    expect((await leave.balance("NV003", 2026)).allowance).toBe(10);
  });

  it("hạ tổng ngày phép xuống dưới số đã dùng -> còn lại âm và đơn mới bị chặn", async () => {
    const { leave, employees } = makeServices();
    const created = await leave.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-04", reason: "Nghỉ 4 ngày" },
      "2026-11-28",
    );
    await leave.decide(created.id, "approved", "Quản trị viên", "2026-11-29");
    await setAllowance(employees, "NV002", 3);
    const balance = await leave.balance("NV002", 2026);
    expect(balance).toEqual({ year: 2026, allowance: 3, used: 4, remaining: -1 });
    const error = await leave
      .create(
        "NV002",
        { startDate: "2026-12-20", endDate: "2026-12-20", reason: "Thêm 1 ngày" },
        "2026-11-28",
      )
      .catch((e) => e);
    expect((error as DomainError).fields?.endDate).toContain("Vượt quá số ngày phép còn lại");
  });

  it("duyệt lại đơn đã duyệt bị chặn và số đã dùng KHÔNG tăng lần hai", async () => {
    const { leave } = makeServices();
    const created = await leave.create(
      "NV002",
      { startDate: "2026-12-01", endDate: "2026-12-02", reason: "Nghỉ 2 ngày" },
      "2026-11-28",
    );
    await leave.decide(created.id, "approved", "Quản trị viên", "2026-11-29");
    expect((await leave.balance("NV002", 2026)).used).toBe(2);
    await expect(
      leave.decide(created.id, "approved", "Quản trị viên", "2026-11-30"),
    ).rejects.toMatchObject({ code: "LEAVE_ALREADY_DECIDED" });
    expect((await leave.balance("NV002", 2026)).used).toBe(2);
  });
});
