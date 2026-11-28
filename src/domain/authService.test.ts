// Luật 1, 2, 3: đăng nhập đúng/sai và lỗi định dạng.
import { AuthService } from "./authService.js";
import { DomainError } from "./errors.js";
import { FakeHrmRepository, FakeSessionManager, fakeHasher } from "./fakeRepo.js";
import { buildSeedState } from "./seed.js";

function makeAuth() {
  const repo = new FakeHrmRepository(
    buildSeedState((plain) => fakeHasher.hash(plain)),
  );
  return new AuthService(repo, fakeHasher, new FakeSessionManager());
}

describe("AuthService.login", () => {
  it("luật 3: admin@demo.com / admin123 đăng nhập thành công", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    expect(token).toBeTruthy();
    expect(user.role).toBe("admin");
    expect(user.email).toBe("admin@demo.com");
  });

  it("luật 1: sai mật khẩu -> đúng câu 'Email hoặc mật khẩu không đúng'", async () => {
    const auth = makeAuth();
    await expect(auth.login("admin@demo.com", "sai-mat-khau")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      message: "Email hoặc mật khẩu không đúng",
    });
  });

  it("luật 1: email không tồn tại cũng báo cùng một câu", async () => {
    const auth = makeAuth();
    await expect(auth.login("khongco@demo.com", "admin123")).rejects.toMatchObject({
      message: "Email hoặc mật khẩu không đúng",
    });
  });

  it("luật 2: email sai định dạng -> lỗi ở trường email", async () => {
    const auth = makeAuth();
    const error = await auth.login("khong-phai-email", "admin123").catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.email).toBeTruthy();
  });

  it("luật 2: mật khẩu trống -> lỗi ở trường password", async () => {
    const auth = makeAuth();
    const error = await auth.login("admin@demo.com", "").catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.password).toBeTruthy();
  });

  it("nhân viên đăng nhập bằng email của mình và xem được phiên", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("an.nguyen@demo.com", "123456");
    expect(user.role).toBe("employee");
    expect(user.employeeId).toBe("NV001");
    const current = await auth.currentUser(token);
    expect(current?.email).toBe("an.nguyen@demo.com");
  });

  it("đăng xuất xong phiên không còn hiệu lực", async () => {
    const auth = makeAuth();
    const { token } = await auth.login("admin@demo.com", "admin123");
    auth.logout(token);
    expect(await auth.currentUser(token)).toBeNull();
  });
});
