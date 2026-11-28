// Nhập nhân viên từ CSV: kiểm tra từng dòng, chỉ nhập dòng hợp lệ,
// email trùng thì bỏ qua (không ghi đè), báo cáo minh bạch theo từng dòng.
import { EmployeeService } from "./employeeService.js";
import { FakeHrmRepository, fakeHasher } from "./fakeRepo.js";
import { buildSeedState } from "./seed.js";

function makeService() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return { repo, service: new EmployeeService(repo) };
}

const HEADER = "Họ tên,Email,Phòng ban,Chức danh,Ngày vào làm,Lương";

describe("EmployeeService.importCsv — dòng hợp lệ", () => {
  it("nhập hết các dòng tốt: mã NV tiếp nối NV021..., tổng tăng đúng", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Nguyễn Văn Mới,moi.nguyen@demo.com,Kỹ thuật,Lập trình viên,2026-01-05,15000000",
      "Trần Thị Lành,lanh.tran@demo.com,Kinh doanh,Nhân viên kinh doanh,05/02/2026,12.500.000",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.totalRows).toBe(2);
    expect(report.importedCount).toBe(2);
    expect(report.errorCount).toBe(0);
    expect(report.imported.map((e) => e.code)).toEqual(["NV021", "NV022"]);
    expect((await service.list({})).total).toBe(22);
    const second = await service.getById("NV022");
    expect(second.departmentName).toBe("Kinh doanh");
    expect(second.startDate).toBe("2026-02-05"); // DD/MM/YYYY được chuẩn hoá
    expect(second.salary).toBe(12_500_000); // phân cách nghìn được hiểu đúng
  });

  it("phòng ban ghi bằng mã (PB03) cũng khớp; tên không dấu cũng khớp", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Lê Mã Phòng,maphong@demo.com,PB03,Kế toán viên,2026-03-01,10000000",
      "Phạm Không Dấu,khongdau@demo.com,Ky thuat,Lập trình viên,2026-03-01,10000000",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(2);
    expect((await service.getById("NV021")).departmentName).toBe("Kế toán");
    expect((await service.getById("NV022")).departmentName).toBe("Kỹ thuật");
  });

  it("ô chứa dấu phẩy trong ngoặc kép được đọc nguyên vẹn", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      '"Đỗ Văn Trích",trich.do@demo.com,Kỹ thuật,"Trưởng nhóm, mảng backend",2026-01-05,20000000',
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(1);
    expect((await service.getById("NV021")).position).toBe(
      "Trưởng nhóm, mảng backend",
    );
  });

  it("dòng trống trong file bị bỏ qua, không tính vào tổng dòng", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "",
      "Nguyễn Văn Mới,moi.nguyen@demo.com,Kỹ thuật,,2026-01-05,",
      "   ",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.totalRows).toBe(1);
    expect(report.importedCount).toBe(1);
  });
});

describe("EmployeeService.importCsv — dòng lỗi bị bỏ qua kèm lý do", () => {
  it("thiếu họ tên / thiếu email / email sai định dạng -> lỗi đúng dòng, dòng tốt vẫn nhập", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      ",thieu.ten@demo.com,Kỹ thuật,,2026-01-05,10000000",
      "Thiếu Email,,Kỹ thuật,,2026-01-05,10000000",
      "Email Sai,sai-dinh-dang,Kỹ thuật,,2026-01-05,10000000",
      "Dòng Tốt,tot@demo.com,Kỹ thuật,,2026-01-05,10000000",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.totalRows).toBe(4);
    expect(report.importedCount).toBe(1);
    expect(report.errorCount).toBe(3);
    expect(report.errors.map((e) => e.line)).toEqual([2, 3, 4]);
    expect(report.errors[0]?.reasons.join(" ")).toContain("Thiếu họ tên");
    expect(report.errors[1]?.reasons.join(" ")).toContain("Thiếu email");
    expect(report.errors[2]?.reasons.join(" ")).toContain(
      "Email không đúng định dạng",
    );
    expect((await service.list({})).total).toBe(21);
  });

  it("email trùng nhân viên hiện có -> bỏ qua, KHÔNG ghi đè hồ sơ cũ", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Tên Bị Thay,an.nguyen@demo.com,Kinh doanh,Chức vụ Khác,2026-01-05,99999999",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(0);
    expect(report.errorCount).toBe(1);
    expect(report.errors[0]?.reasons.join(" ")).toContain(
      "đã tồn tại trong hệ thống (NV001)",
    );
    const original = await service.getById("NV001");
    expect(original.fullName).toBe("Nguyễn Văn An");
    expect(original.departmentName).toBe("Kỹ thuật");
    expect(original.salary).not.toBe(99_999_999);
    expect((await service.list({})).total).toBe(20);
  });

  it("email trùng trong chính file -> dòng đầu nhập, dòng sau bị bỏ qua", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Người Đầu,nguoi.dau@demo.com,Kỹ thuật,,2026-01-05,10000000",
      "Người Sau,nguoi.dau@demo.com,Kinh doanh,,2026-01-05,10000000",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(1);
    expect(report.errorCount).toBe(1);
    expect(report.errors[0]?.line).toBe(3);
    expect(report.errors[0]?.reasons.join(" ")).toContain(
      "trùng với dòng 2 trong cùng file",
    );
    expect((await service.getById("NV021")).fullName).toBe("Người Đầu");
  });

  it("phòng ban không tồn tại -> lỗi rõ tên phòng đã ghi", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Lê Sai Phòng,sai.phong@demo.com,Phòng Không Có,,,",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(0);
    expect(report.errors[0]?.reasons.join(" ")).toContain(
      'Phòng ban không tồn tại: "Phòng Không Có"',
    );
  });

  it("ngày vào làm không tồn tại (30/02) và lương chứa chữ -> lỗi; lương thập phân '15.5' cũng lỗi", async () => {
    const { service } = makeService();
    const csv = [
      HEADER,
      "Ngày Hỏng,ngay.hong@demo.com,Kỹ thuật,,30/02/2026,10000000",
      "Lương Chữ,luong.chu@demo.com,Kỹ thuật,,2026-01-05,muoi trieu",
      "Lương Lẻ,luong.le@demo.com,Kỹ thuật,,2026-01-05,15.5",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(0);
    expect(report.errorCount).toBe(3);
    expect(report.errors[0]?.reasons.join(" ")).toContain(
      "Ngày vào làm không hợp lệ",
    );
    expect(report.errors[1]?.reasons.join(" ")).toContain("Lương không hợp lệ");
    expect(report.errors[2]?.reasons.join(" ")).toContain("Lương không hợp lệ");
    expect((await service.list({})).total).toBe(20);
  });

  it("một dòng nhiều lỗi -> gom đủ mọi lý do trong cùng một mục lỗi", async () => {
    const { service } = makeService();
    const csv = [HEADER, ",email-sai,Phòng Lạ,,ngày-bậy,lương-bậy"].join("\n");
    const report = await service.importCsv(csv);
    expect(report.errorCount).toBe(1);
    expect(report.errors[0]?.reasons.length).toBeGreaterThanOrEqual(4);
  });
});

describe("EmployeeService.importCsv — lỗi cấp file", () => {
  it("thiếu cột bắt buộc ở tiêu đề -> VALIDATION, không nhập gì", async () => {
    const { service } = makeService();
    const csv = ["Họ tên,Phòng ban", "Ai Đó,Kỹ thuật"].join("\n");
    const error = await service.importCsv(csv).catch((e) => e);
    expect(error).toMatchObject({ code: "VALIDATION" });
    expect((error as { fields?: Record<string, string> }).fields?.csv).toContain(
      "Email",
    );
    expect((await service.list({})).total).toBe(20);
  });

  it("nội dung trống -> VALIDATION", async () => {
    const { service } = makeService();
    await expect(service.importCsv("   ")).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("tiêu đề tiếng Anh (Full Name, Email, Department...) vẫn nhận diện được", async () => {
    const { service } = makeService();
    const csv = [
      "Full Name,Email,Department,Position,Start Date,Salary",
      "John Smith,john.smith@demo.com,Kỹ thuật,Developer,2026-01-05,15000000",
    ].join("\n");
    const report = await service.importCsv(csv);
    expect(report.importedCount).toBe(1);
    expect((await service.getById("NV021")).fullName).toBe("John Smith");
  });
});
