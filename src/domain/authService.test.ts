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

describe("AuthService.changePassword", () => {
  it("đổi đúng mật khẩu hiện tại -> đăng nhập bằng mật khẩu mới được, mật khẩu cũ bị từ chối, phiên hiện tại còn hiệu lực", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    await auth.changePassword(user.id, token, {
      currentPassword: "admin123",
      newPassword: "mat-khau-moi-1",
      confirmPassword: "mat-khau-moi-1",
    });
    // Phiên đang dùng không bị hủy khi đổi mật khẩu.
    expect((await auth.currentUser(token))?.email).toBe("admin@demo.com");
    const relogin = await auth.login("admin@demo.com", "mat-khau-moi-1");
    expect(relogin.user.id).toBe(user.id);
    await expect(auth.login("admin@demo.com", "admin123")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      message: "Email hoặc mật khẩu không đúng",
    });
  });

  it("nhân viên cũng tự đổi được mật khẩu của chính mình", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("an.nguyen@demo.com", "123456");
    await auth.changePassword(user.id, token, {
      currentPassword: "123456",
      newPassword: "mk-moi-cua-an",
      confirmPassword: "mk-moi-cua-an",
    });
    const relogin = await auth.login("an.nguyen@demo.com", "mk-moi-cua-an");
    expect(relogin.user.employeeId).toBe("NV001");
    await expect(auth.login("an.nguyen@demo.com", "123456")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });

  it("sai mật khẩu hiện tại -> lỗi ở trường currentPassword, mật khẩu không đổi", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    const error = await auth
      .changePassword(user.id, token, {
        currentPassword: "khong-dung-dau",
        newPassword: "mat-khau-moi-1",
        confirmPassword: "mat-khau-moi-1",
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.currentPassword).toBe(
      "Mật khẩu hiện tại không đúng",
    );
    const relogin = await auth.login("admin@demo.com", "admin123");
    expect(relogin.user.id).toBe(user.id);
  });

  it("mật khẩu mới ngắn hơn 8 ký tự -> lỗi ở trường newPassword, mật khẩu không đổi", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    const error = await auth
      .changePassword(user.id, token, {
        currentPassword: "admin123",
        newPassword: "ngan1",
        confirmPassword: "ngan1",
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.newPassword).toContain("ít nhất 8 ký tự");
    await expect(auth.login("admin@demo.com", "admin123")).resolves.toBeTruthy();
  });

  it("nhập lại mật khẩu mới không khớp -> lỗi ở trường confirmPassword, mật khẩu không đổi", async () => {
    const auth = makeAuth();
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    const error = await auth
      .changePassword(user.id, token, {
        currentPassword: "admin123",
        newPassword: "mat-khau-moi-1",
        confirmPassword: "mat-khau-moi-2",
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.confirmPassword).toBe(
      "Mật khẩu nhập lại không khớp",
    );
    await expect(auth.login("admin@demo.com", "admin123")).resolves.toBeTruthy();
  });

  it("mật khẩu mới trùng mật khẩu hiện tại -> lỗi ở trường newPassword, mật khẩu không đổi", async () => {
    const auth = makeAuth();
    // admin123 có đúng 8 ký tự nên không vướng luật độ dài — bắt đúng luật
    // "mật khẩu mới phải khác mật khẩu hiện tại".
    const { token, user } = await auth.login("admin@demo.com", "admin123");
    const error = await auth
      .changePassword(user.id, token, {
        currentPassword: "admin123",
        newPassword: "admin123",
        confirmPassword: "admin123",
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).fields?.newPassword).toBe(
      "Mật khẩu mới phải khác mật khẩu hiện tại",
    );
    await expect(auth.login("admin@demo.com", "admin123")).resolves.toBeTruthy();
  });
});

describe("AuthService.changePassword — hủy các phiên khác", () => {
  it("hai phiên của cùng một người: đổi ở phiên A -> phiên B bị đá ra, phiên A vẫn dùng bình thường", async () => {
    const auth = makeAuth();
    const phienA = await auth.login("admin@demo.com", "admin123");
    const phienB = await auth.login("admin@demo.com", "admin123");
    expect(phienA.token).not.toBe(phienB.token);
    await auth.changePassword(phienA.user.id, phienA.token, {
      currentPassword: "admin123",
      newPassword: "mat-khau-moi-1",
      confirmPassword: "mat-khau-moi-1",
    });
    expect(await auth.currentUser(phienB.token)).toBeNull();
    expect((await auth.currentUser(phienA.token))?.email).toBe("admin@demo.com");
  });

  it("phiên của người dùng khác không bị ảnh hưởng khi một người đổi mật khẩu", async () => {
    const auth = makeAuth();
    const admin = await auth.login("admin@demo.com", "admin123");
    const nhanVien = await auth.login("an.nguyen@demo.com", "123456");
    await auth.changePassword(admin.user.id, admin.token, {
      currentPassword: "admin123",
      newPassword: "mat-khau-moi-1",
      confirmPassword: "mat-khau-moi-1",
    });
    expect((await auth.currentUser(nhanVien.token))?.email).toBe(
      "an.nguyen@demo.com",
    );
  });

  it("đổi mật khẩu thất bại (sai mật khẩu hiện tại) -> không phiên nào bị hủy", async () => {
    const auth = makeAuth();
    const phienA = await auth.login("admin@demo.com", "admin123");
    const phienB = await auth.login("admin@demo.com", "admin123");
    await expect(
      auth.changePassword(phienA.user.id, phienA.token, {
        currentPassword: "khong-dung-dau",
        newPassword: "mat-khau-moi-1",
        confirmPassword: "mat-khau-moi-1",
      }),
    ).rejects.toBeInstanceOf(DomainError);
    expect((await auth.currentUser(phienA.token))?.email).toBe("admin@demo.com");
    expect((await auth.currentUser(phienB.token))?.email).toBe("admin@demo.com");
  });
});
