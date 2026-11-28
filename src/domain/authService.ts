// Nghiệp vụ đăng nhập / đăng xuất / phiên làm việc.
import { BaseService } from "./baseService.js";
import { DomainError, validationError } from "./errors.js";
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
}
