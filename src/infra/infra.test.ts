// Luật 16: mật khẩu lưu dạng hash — kiểm tra trên file dữ liệu thật với hasher thật.
// Cộng thêm: lưu bền qua JsonFileRepository (lưu -> nạp lại khớp), session manager.
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSeedState } from "../domain/seed.js";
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
