// Luật 5, 6, 7, 10, 11, 12, 21, 26 cho nghiệp vụ nhân viên.
import { countInDepartment } from "./departmentService.js";
import { DomainError } from "./errors.js";
import { EmployeeService } from "./employeeService.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { buildSeedState } from "./seed.js";

function makeService() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return { repo, service: new EmployeeService(repo) };
}

describe("EmployeeService.list — tìm kiếm / lọc / phân trang", () => {
  it("luật 5: tìm theo họ tên chỉ hiện nhân viên khớp", async () => {
    const { service } = makeService();
    const page = await service.list({ search: "Tuấn" });
    expect(page.total).toBe(1);
    expect(page.items[0]?.code).toBe("NV002");
  });

  it("luật 5: tìm theo mã NV và theo email", async () => {
    const { service } = makeService();
    expect((await service.list({ search: "NV003" })).items[0]?.fullName).toBe("Vũ Đức Long");
    expect((await service.list({ search: "hoa.nguyen" })).items[0]?.code).toBe("NV010");
  });

  it("luật 6: lọc phòng ban + trạng thái cùng lúc khớp cả hai điều kiện", async () => {
    const { service } = makeService();
    const page = await service.list({ departmentId: "PB01", status: "probation" });
    expect(page.total).toBe(2);
    expect(page.items.map((e) => e.code)).toEqual(["NV007", "NV008"]);
  });

  it("luật 7: mỗi trang đúng 10 nhân viên", async () => {
    const { service } = makeService();
    const page1 = await service.list({});
    expect(page1.items).toHaveLength(10);
    expect(page1.total).toBe(20);
    expect(page1.totalPages).toBe(2);
    const page2 = await service.list({ page: 2 });
    expect(page2.items).toHaveLength(10);
    expect(page2.items[0]?.code).toBe("NV011");
  });

  it("luật 10: không có kết quả -> danh sách rỗng, tổng 0", async () => {
    const { service } = makeService();
    const page = await service.list({ search: "zzz-khong-ton-tai" });
    expect(page.total).toBe(0);
    expect(page.items).toEqual([]);
  });
});

describe("EmployeeService.create/update/remove", () => {
  it("luật 11: thiếu Họ tên / Email / Phòng ban -> lỗi theo từng trường, không lưu", async () => {
    const { service } = makeService();
    const error = await service.create({}).catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    const fields = (error as DomainError).fields ?? {};
    expect(fields.fullName).toBeTruthy();
    expect(fields.email).toBeTruthy();
    expect(fields.departmentId).toBeTruthy();
    expect((await service.list({})).total).toBe(20);
  });

  it("luật 12: email trùng nhân viên khác -> báo lỗi, không lưu", async () => {
    const { service } = makeService();
    const error = await service
      .create({
        fullName: "Người Mới",
        email: "an.nguyen@demo.com",
        departmentId: "PB01",
      })
      .catch((e) => e);
    expect((error as DomainError).fields?.email).toBeTruthy();
    expect((await service.list({})).total).toBe(20);
  });

  it("tạo mới thành công -> mã NV021 và xuất hiện trong danh sách", async () => {
    const { service } = makeService();
    const created = await service.create({
      fullName: "Nguyễn Người Mới",
      email: "moi.nguyen@demo.com",
      departmentId: "PB02",
      position: "Nhân viên kinh doanh",
    });
    expect(created.code).toBe("NV021");
    expect(created.departmentName).toBe("Kinh doanh");
    expect((await service.list({})).total).toBe(21);
  });

  it("sửa: giữ nguyên email của chính mình thì không bị báo trùng", async () => {
    const { service } = makeService();
    const updated = await service.update("NV001", {
      fullName: "Nguyễn Văn An (đã sửa)",
      email: "an.nguyen@demo.com",
      departmentId: "PB01",
    });
    expect(updated.fullName).toBe("Nguyễn Văn An (đã sửa)");
  });

  it("sửa: đổi email sang email của người khác -> báo lỗi trùng", async () => {
    const { service } = makeService();
    const error = await service
      .update("NV001", {
        fullName: "Nguyễn Văn An",
        email: "tuan.hoang@demo.com",
        departmentId: "PB01",
      })
      .catch((e) => e);
    expect((error as DomainError).fields?.email).toBeTruthy();
  });

  it("luật 21: chuyển nhân viên sang phòng khác -> số lượng hai phòng đổi theo", async () => {
    const { repo, service } = makeService();
    await service.update("NV002", {
      fullName: "Hoàng Minh Tuấn",
      email: "tuan.hoang@demo.com",
      departmentId: "PB02",
    });
    const state = await repo.load();
    expect(state).not.toBeNull();
    expect(countInDepartment(state!, "PB01")).toBe(7);
    expect(countInDepartment(state!, "PB02")).toBe(6);
  });

  it("xóa nhân viên -> mất khỏi danh sách; xóa mã không có -> NOT_FOUND", async () => {
    const { service } = makeService();
    await service.remove("NV020");
    expect((await service.list({})).total).toBe(19);
    await expect(service.remove("NV999")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("EmployeeService.exportCsv — luật 26", () => {
  it("header đúng các cột yêu cầu và đủ 20 dòng dữ liệu", async () => {
    const { service } = makeService();
    const csv = await service.exportCsv({});
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Mã NV,Họ tên,Email,SĐT,Phòng ban,Chức vụ,Ngày vào làm,Trạng thái",
    );
    expect(lines).toHaveLength(21);
    expect(lines[1]).toContain("NV001,Nguyễn Văn An,an.nguyen@demo.com");
    expect(lines[1]).toContain("Kỹ thuật");
    expect(lines[1]).toContain("Đang làm việc");
  });

  it("xuất theo bộ lọc phòng ban -> chỉ nhân viên của phòng đó", async () => {
    const { service } = makeService();
    const csv = await service.exportCsv({ departmentId: "PB03" });
    expect(csv.split("\n")).toHaveLength(5);
    expect(csv).toContain("Kế toán");
    expect(csv).not.toContain("Kinh doanh");
  });
});

describe("EmployeeService — tổng số ngày phép năm của nhân viên", () => {
  it("tạo mới không truyền số ngày phép -> mặc định 10", async () => {
    const { service } = makeService();
    const created = await service.create({
      fullName: "Nguyễn Mặc Định",
      email: "macdinh@demo.com",
      departmentId: "PB01",
    });
    expect(created.annualLeaveDays).toBe(10);
  });

  it("tạo mới với số ngày phép riêng -> lưu đúng số đó", async () => {
    const { service } = makeService();
    const created = await service.create({
      fullName: "Trần Riêng",
      email: "rieng@demo.com",
      departmentId: "PB01",
      annualLeaveDays: 15,
    });
    expect(created.annualLeaveDays).toBe(15);
    expect((await service.getById(created.id)).annualLeaveDays).toBe(15);
  });

  it("sửa tổng ngày phép -> số mới áp dụng; sửa việc khác không truyền -> giữ nguyên", async () => {
    const { service } = makeService();
    const updated = await service.update("NV001", {
      fullName: "Nguyễn Văn An",
      email: "an.nguyen@demo.com",
      departmentId: "PB01",
      annualLeaveDays: 18,
    });
    expect(updated.annualLeaveDays).toBe(18);
    const renamed = await service.update("NV001", {
      fullName: "Nguyễn Văn An (đổi tên)",
      email: "an.nguyen@demo.com",
      departmentId: "PB01",
    });
    expect(renamed.annualLeaveDays).toBe(18);
  });

  it("số ngày phép không hợp lệ (-1, 2.5, 400) -> lỗi theo trường, không lưu", async () => {
    const { service } = makeService();
    for (const bad of [-1, 2.5, 400]) {
      const error = await service
        .create({
          fullName: "Người Lỗi",
          email: `loi${bad}@demo.com`,
          departmentId: "PB01",
          annualLeaveDays: bad,
        })
        .catch((e) => e);
      expect((error as DomainError).fields?.annualLeaveDays).toBeTruthy();
    }
    expect((await service.list({})).total).toBe(20);
  });
});
