// Luật 17: dữ liệu mẫu đúng 4 phòng ban và 20 nhân viên, không thêm.
// Luật 16 (phần seed): mật khẩu trong state là chuỗi băm, không chứa mật khẩu thuần.
import { buildSeedState } from "./seed.js";
import { fakeHasher } from "./fakeRepo.js";

describe("buildSeedState", () => {
  const state = buildSeedState((plain) => fakeHasher.hash(plain));

  it("đúng 4 phòng ban với mã PB01–PB04", () => {
    expect(state.departments).toHaveLength(4);
    expect(state.departments.map((d) => d.name)).toEqual([
      "Kỹ thuật",
      "Kinh doanh",
      "Kế toán",
      "Nhân sự",
    ]);
  });

  it("đúng 20 nhân viên, mã NV001–NV020 không trùng", () => {
    expect(state.employees).toHaveLength(20);
    expect(new Set(state.employees.map((e) => e.code)).size).toBe(20);
    expect(state.employees[0]?.code).toBe("NV001");
    expect(state.employees[19]?.code).toBe("NV020");
  });

  it("không có sẵn đơn nghỉ hay bản ghi chấm công", () => {
    expect(state.leaveRequests).toHaveLength(0);
    expect(state.attendance).toHaveLength(0);
  });

  it("có tài khoản admin@demo.com và mật khẩu đã băm (luật 16)", () => {
    const admin = state.users.find((u) => u.email === "admin@demo.com");
    expect(admin).toBeDefined();
    expect(admin?.role).toBe("admin");
    expect(admin?.passwordHash).not.toContain("admin123");
    expect(JSON.stringify(state.users)).not.toContain('"admin123"');
  });
});
