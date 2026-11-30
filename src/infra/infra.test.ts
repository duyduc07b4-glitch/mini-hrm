// Luật 16: mật khẩu lưu dạng hash — kiểm tra trên file dữ liệu thật với hasher thật.
// Cộng thêm: lưu bền qua JsonFileRepository (lưu -> nạp lại khớp), session manager
// (bộ nhớ + bản lưu file bền qua khởi động lại).
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService } from "../domain/authService.js";
import { buildSeedState } from "../domain/seed.js";
import type { HrmState } from "../domain/types.js";
import { FileSessionManager } from "./fileSessionManager.js";
import { InMemorySessionManager } from "./inMemorySessionManager.js";
import { JsonFileRepository } from "./jsonFileRepository.js";
import { ScryptPasswordHasher } from "./scryptPasswordHasher.js";

describe("ScryptPasswordHasher", () => {
  const hasher = new ScryptPasswordHasher();

  it("hash không chứa mật khẩu thuần và đúng định dạng scrypt", () => {
    const hashed = hasher.hash("admin123");
    expect(hashed.startsWith("scrypt:")).toBe(true);
    expect(hashed).not.toContain("admin123");
  });

  it("verify đúng mật khẩu -> true; sai -> false; chuỗi lạ -> false", () => {
    const hashed = hasher.hash("mat-khau-dung");
    expect(hasher.verify("mat-khau-dung", hashed)).toBe(true);
    expect(hasher.verify("mat-khau-sai", hashed)).toBe(false);
    expect(hasher.verify("mat-khau-dung", "khong-phai-hash")).toBe(false);
  });
});

describe("JsonFileRepository", () => {
  it("load khi chưa có file -> null", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mini-hrm-"));
    const repo = new JsonFileRepository(join(dir, "chua-co.json"));
    expect(await repo.load()).toBeNull();
  });

  // Timeout riêng 30s: test này băm thật bằng scrypt cho 21 tài khoản mẫu —
  // trên máy CPU yếu, 21 lần băm vượt quá timeout mặc định 5s của vitest.
  // Nội dung kiểm chứng (luật 16) không đổi, chỉ nới thời gian chờ phần cứng.
  it("save rồi load lại -> dữ liệu khớp; file trên đĩa không chứa mật khẩu thuần (luật 16)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mini-hrm-"));
    const file = join(dir, "hrm.json");
    const repo = new JsonFileRepository(file);
    const hasher = new ScryptPasswordHasher();
    const state = buildSeedState((plain) => hasher.hash(plain));
    await repo.save(state);

    const raw = await readFile(file, "utf8");
    expect(raw).not.toContain("admin123");
    expect(raw).not.toContain('"123456"');
    const parsed = JSON.parse(raw) as { users: { passwordHash: string }[] };
    expect(parsed.users.every((u) => u.passwordHash.startsWith("scrypt:"))).toBe(true);

    const loaded = await repo.load();
    expect(loaded?.employees).toHaveLength(20);
    expect(loaded?.departments).toHaveLength(4);
    expect(loaded?.users.find((u) => u.email === "admin@demo.com")?.passwordHash).toBe(
      state.users[0]?.passwordHash,
    );
  }, 30000);
});

describe("InMemorySessionManager", () => {
  it("tạo phiên -> tra được userId; hủy -> mất", () => {
    const sessions = new InMemorySessionManager();
    const token = sessions.create("u-admin");
    expect(sessions.userIdFor(token)).toBe("u-admin");
    sessions.destroy(token);
    expect(sessions.userIdFor(token)).toBeNull();
  });

  it("destroyAllForUserExcept: hủy mọi phiên của người dùng trừ phiên giữ lại; người khác không ảnh hưởng", () => {
    const sessions = new InMemorySessionManager();
    const giuLai = sessions.create("u-admin");
    const biHuy = sessions.create("u-admin");
    const nguoiKhac = sessions.create("u-nhan-vien");
    sessions.destroyAllForUserExcept("u-admin", giuLai);
    expect(sessions.userIdFor(giuLai)).toBe("u-admin");
    expect(sessions.userIdFor(biHuy)).toBeNull();
    expect(sessions.userIdFor(nguoiKhac)).toBe("u-nhan-vien");
  });

  it("destroyAllForUserExcept với keepToken = null -> hủy toàn bộ phiên của người dùng đó", () => {
    const sessions = new InMemorySessionManager();
    const mot = sessions.create("u-admin");
    const hai = sessions.create("u-admin");
    sessions.destroyAllForUserExcept("u-admin", null);
    expect(sessions.userIdFor(mot)).toBeNull();
    expect(sessions.userIdFor(hai)).toBeNull();
  });
});

describe("FileSessionManager (phiên lưu bền qua khởi động lại)", () => {
  async function tempSessionsFile(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "mini-hrm-sessions-"));
    return join(dir, "sessions.json");
  }

  it("(a) phiên tạo ở tiến trình trước vẫn tra được sau khi nạp lại từ cùng file; hủy rồi cũng không sống lại", async () => {
    const file = await tempSessionsFile();
    const truoc = new FileSessionManager(file);
    const token = truoc.create("u-admin");

    // "Khởi động lại" = tạo manager mới từ cùng một file.
    const sau = new FileSessionManager(file);
    expect(sau.userIdFor(token)).toBe("u-admin");

    sau.destroy(token);
    const sauNua = new FileSessionManager(file);
    expect(sauNua.userIdFor(token)).toBeNull();
  });

  it("(b) file trên đĩa KHÔNG chứa token thô — chỉ chứa băm SHA-256 của token", async () => {
    const file = await tempSessionsFile();
    const sessions = new FileSessionManager(file);
    const token = sessions.create("u-admin");

    const raw = await readFile(file, "utf8");
    expect(raw).not.toContain(token);
    const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
    expect(raw).toContain(tokenHash);
    expect(raw).toContain("u-admin");
  });

  it("destroyAllForUserExcept ghi xuống file thật: nạp lại vẫn hủy đúng, phiên giữ lại và người khác còn nguyên", async () => {
    const file = await tempSessionsFile();
    const sessions = new FileSessionManager(file);
    const giuLai = sessions.create("u-admin");
    const biHuy = sessions.create("u-admin");
    const nguoiKhac = sessions.create("u-nhan-vien");

    sessions.destroyAllForUserExcept("u-admin", giuLai);

    const sau = new FileSessionManager(file);
    expect(sau.userIdFor(giuLai)).toBe("u-admin");
    expect(sau.userIdFor(biHuy)).toBeNull();
    expect(sau.userIdFor(nguoiKhac)).toBe("u-nhan-vien");
    // Bản ghi bị hủy cũng biến mất khỏi nội dung file, không chỉ khỏi bộ nhớ.
    const raw = await readFile(file, "utf8");
    const huyHash = createHash("sha256").update(biHuy, "utf8").digest("hex");
    expect(raw).not.toContain(huyHash);
  });

  it("(d) bản ghi đã hết hạn bị loại khi nạp (và bị gỡ khỏi file); bản ghi còn hạn vẫn dùng được", async () => {
    const file = await tempSessionsFile();
    const tokenHetHan = "token-da-het-han";
    const tokenConHan = "token-con-han";
    const hashOf = (t: string) =>
      createHash("sha256").update(t, "utf8").digest("hex");
    await writeFile(
      file,
      JSON.stringify([
        {
          tokenHash: hashOf(tokenHetHan),
          userId: "u-het-han",
          createdAt: "2026-01-01T00:00:00.000Z",
          expiresAt: "2026-01-02T00:00:00.000Z",
        },
        {
          tokenHash: hashOf(tokenConHan),
          userId: "u-con-han",
          createdAt: "2026-01-01T00:00:00.000Z",
          expiresAt: "2999-01-01T00:00:00.000Z",
        },
      ]),
      "utf8",
    );

    const sessions = new FileSessionManager(file);
    expect(sessions.userIdFor(tokenHetHan)).toBeNull();
    expect(sessions.userIdFor(tokenConHan)).toBe("u-con-han");
    const raw = await readFile(file, "utf8");
    expect(raw).not.toContain(hashOf(tokenHetHan));
    expect(raw).toContain(hashOf(tokenConHan));
  });

  it("file phiên hỏng -> coi như không có phiên nào, không làm sập manager", async () => {
    const file = await tempSessionsFile();
    await writeFile(file, "{ day khong phai json", "utf8");
    const sessions = new FileSessionManager(file);
    expect(sessions.userIdFor("token-bat-ky")).toBeNull();
    const token = sessions.create("u-admin");
    expect(sessions.userIdFor(token)).toBe("u-admin");
  });

  it("(c) đầu-cuối: đăng nhập -> khởi động lại -> phiên còn hiệu lực; đổi mật khẩu sau khởi động lại vẫn đá phiên khác", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mini-hrm-auth-"));
    const repo = new JsonFileRepository(join(dir, "hrm.json"));
    const sessionsFile = join(dir, "sessions.json");
    const hasher = new ScryptPasswordHasher();
    const state: HrmState = {
      departments: [],
      employees: [],
      users: [
        {
          id: "u-admin",
          email: "admin@demo.com",
          passwordHash: hasher.hash("mat-khau-cu-123"),
          role: "admin",
          employeeId: null,
          displayName: "Quản trị viên",
        },
      ],
      leaveRequests: [],
      attendance: [],
      counters: { employee: 0, department: 0, leave: 0, attendance: 0 },
    };
    await repo.save(state);

    const authTruoc = new AuthService(
      repo,
      hasher,
      new FileSessionManager(sessionsFile),
    );
    const phienA = await authTruoc.login("admin@demo.com", "mat-khau-cu-123");
    const phienB = await authTruoc.login("admin@demo.com", "mat-khau-cu-123");

    // "Khởi động lại máy chủ": service + session manager mới, cùng hai file.
    const authSau = new AuthService(
      repo,
      hasher,
      new FileSessionManager(sessionsFile),
    );
    expect((await authSau.currentUser(phienA.token))?.id).toBe("u-admin");
    expect((await authSau.currentUser(phienB.token))?.id).toBe("u-admin");

    await authSau.changePassword("u-admin", phienA.token, {
      currentPassword: "mat-khau-cu-123",
      newPassword: "mat-khau-moi-456",
      confirmPassword: "mat-khau-moi-456",
    });

    // Phiên đang đổi còn hiệu lực; phiên khác bị đá — và việc đá này bền:
    // nạp lại manager lần nữa, phiên B vẫn mất.
    expect((await authSau.currentUser(phienA.token))?.id).toBe("u-admin");
    expect(await authSau.currentUser(phienB.token)).toBeNull();
    const authSauNua = new AuthService(
      repo,
      hasher,
      new FileSessionManager(sessionsFile),
    );
    expect(await authSauNua.currentUser(phienB.token)).toBeNull();
    expect((await authSauNua.currentUser(phienA.token))?.id).toBe("u-admin");

    // Mật khẩu cũ bị từ chối, mật khẩu mới đăng nhập được.
    await expect(
      authSauNua.login("admin@demo.com", "mat-khau-cu-123"),
    ).rejects.toThrow("Email hoặc mật khẩu không đúng");
    const dangNhapMoi = await authSauNua.login(
      "admin@demo.com",
      "mat-khau-moi-456",
    );
    expect(dangNhapMoi.user.id).toBe("u-admin");
  });
});
