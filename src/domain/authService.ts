// Nghiệp vụ đăng nhập / đăng xuất / phiên làm việc.
import { BaseService } from "./baseService.js";
import { DomainError, notFound, validationError } from "./errors.js";
import type { HrmRepository, PasswordHasher, SessionManager } from "./ports.js";
import type { Role, User } from "./types.js";
import { isBlank, isValidEmail } from "./validation.js";

export interface PublicUser {
  id: string;
  email: string;
  role: Role;
  employeeId: string | null;
  displayName: string;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    employeeId: user.employeeId,
    displayName: user.displayName,
  };
}

export interface ChangePasswordInput {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

/** Độ dài tối thiểu của mật khẩu mới khi người dùng tự đổi mật khẩu. */
export const MIN_NEW_PASSWORD_LENGTH = 8;

export class AuthService extends BaseService {
  constructor(
    repo: HrmRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionManager,
  ) {
    super(repo);
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ token: string; user: PublicUser }> {
    const fields: Record<string, string> = {};
    if (!isValidEmail(email ?? "")) {
      fields.email = "Email không đúng định dạng";
    }
    if (isBlank(password)) {
      fields.password = "Mật khẩu không được để trống";
    }
    if (Object.keys(fields).length > 0) {
      throw validationError(fields);
    }
    const state = await this.load();
    const user = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
    );
    if (!user || !this.hasher.verify(password, user.passwordHash)) {
      // Đúng câu chữ theo luật kiểm tra số 1.
      throw new DomainError(
        "INVALID_CREDENTIALS",
        "Email hoặc mật khẩu không đúng",
      );
    }
    const token = this.sessions.create(user.id);
    return { token, user: toPublicUser(user) };
  }

  async currentUser(token: string | null): Promise<PublicUser | null> {
    if (!token) {
      return null;
    }
    const userId = this.sessions.userIdFor(token);
    if (!userId) {
      return null;
    }
    const state = await this.load();
    const user = state.users.find((u) => u.id === userId);
    return user ? toPublicUser(user) : null;
  }

  logout(token: string | null): void {
    if (token) {
      this.sessions.destroy(token);
    }
  }

  /**
   * Người dùng đã đăng nhập tự đổi mật khẩu của chính mình.
   * Mật khẩu hiện tại phải khớp với hash đang lưu (qua cổng PasswordHasher);
   * mật khẩu mới tối thiểu MIN_NEW_PASSWORD_LENGTH ký tự, khác mật khẩu hiện
   * tại và phải nhập lại khớp. Đổi xong, hash mới được lưu qua repository như
   * mọi cập nhật người dùng khác; phiên đang dùng (currentToken) giữ nguyên
   * hiệu lực, còn MỌI phiên khác của cùng người dùng bị hủy qua cổng
   * SessionManager — thiết bị khác phải đăng nhập lại bằng mật khẩu mới.
   * currentToken = null (không xác định được phiên đang dùng) thì hủy toàn
   * bộ phiên của người dùng đó, theo hướng an toàn. Đổi thất bại (có lỗi
   * kiểm tra) thì không phiên nào bị hủy.
   */
  async changePassword(
    userId: string,
    currentToken: string | null,
    input: ChangePasswordInput,
  ): Promise<void> {
    const state = await this.load();
    const user = state.users.find((u) => u.id === userId);
    if (!user) {
      throw notFound("người dùng");
    }
    const currentPassword = input.currentPassword ?? "";
    const newPassword = input.newPassword ?? "";
    const confirmPassword = input.confirmPassword ?? "";
    const fields: Record<string, string> = {};
    const currentMatches =
      !isBlank(currentPassword) &&
      this.hasher.verify(currentPassword, user.passwordHash);
    if (isBlank(currentPassword)) {
      fields.currentPassword = "Mật khẩu hiện tại không được để trống";
    } else if (!currentMatches) {
      fields.currentPassword = "Mật khẩu hiện tại không đúng";
    }
    if (isBlank(newPassword)) {
      fields.newPassword = "Mật khẩu mới không được để trống";
    } else if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
      fields.newPassword = `Mật khẩu mới phải có ít nhất ${MIN_NEW_PASSWORD_LENGTH} ký tự`;
    } else if (currentMatches && newPassword === currentPassword) {
      fields.newPassword = "Mật khẩu mới phải khác mật khẩu hiện tại";
    }
    if (confirmPassword !== newPassword) {
      fields.confirmPassword = "Mật khẩu nhập lại không khớp";
    }
    if (Object.keys(fields).length > 0) {
      throw validationError(fields);
    }
    user.passwordHash = this.hasher.hash(newPassword);
    await this.save(state);
    // Chỉ hủy phiên SAU khi đổi mật khẩu thành công: giữ phiên đang đổi,
    // đá mọi phiên khác của chính người dùng này ra.
    this.sessions.destroyAllForUserExcept(userId, currentToken);
  }
}
