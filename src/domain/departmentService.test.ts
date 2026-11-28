// Luật 20, 21, 22, 23 cho nghiệp vụ phòng ban.
import { DepartmentService } from "./departmentService.js";
import { DomainError } from "./errors.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { buildSeedState } from "./seed.js";

function makeService() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return { repo, service: new DepartmentService(repo) };
}

describe("DepartmentService", () => {
  it("danh sách mẫu: 4 phòng, số nhân viên đúng 8/5/4/3 (luật 21)", async () => {
    const { service } = makeService();
    const list = await service.list();
    expect(list).toHaveLength(4);
    expect(list.map((d) => d.headcount)).toEqual([8, 5, 4, 3]);
  });

  it("luật 20: thêm phòng ban mới -> xuất hiện trong danh sách", async () => {
    const { service } = makeService();
    const created = await service.create({
      name: "Marketing",
      description: "Truyền thông và thương hiệu",
      managerName: "Nguyễn Thị Hoa",
    });
    expect(created.code).toBe("PB05");
    expect(created.headcount).toBe(0);
    const list = await service.list();
    expect(list.map((d) => d.name)).toContain("Marketing");
  });

  it("thêm phòng ban thiếu tên -> lỗi trường name", async () => {
    const { service } = makeService();
    const error = await service.create({}).catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.name).toBeTruthy();
  });

  it("luật 22: sửa tên/mô tả/trưởng phòng -> hiện đúng thông tin mới", async () => {
    const { service } = makeService();
    const updated = await service.update("PB02", {
      name: "Kinh doanh & Đối tác",
      description: "Mô tả mới",
      managerName: "Trần Thị Bình",
    });
    expect(updated.name).toBe("Kinh doanh & Đối tác");
    expect(updated.description).toBe("Mô tả mới");
    const list = await service.list();
    expect(list.find((d) => d.id === "PB02")?.name).toBe("Kinh doanh & Đối tác");
  });

  it("luật 23 (phần domain): xóa phòng trống thì xóa thật; phòng còn nhân viên thì bị chặn", async () => {
    const { service } = makeService();
    const created = await service.create({ name: "Phòng tạm" });
    await service.remove(created.id);
    expect((await service.list()).map((d) => d.id)).not.toContain(created.id);
    await expect(service.remove("PB01")).rejects.toMatchObject({
      code: "DEPARTMENT_NOT_EMPTY",
    });
  });
});
