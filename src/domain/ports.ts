// "Cổng" (port): domain chỉ định nghĩa interface cần gì từ thế giới bên ngoài.
// Lớp infra cài đặt các cổng này. Nhờ vậy domain không phụ thuộc DB/API cụ thể nào.
import type { HrmState } from "./types.js";

/** Kho lưu trữ toàn bộ trạng thái HRM (bản thật: file JSON qua lớp infra). */
export interface HrmRepository {
  /** Trả về null khi chưa có dữ liệu (lần chạy đầu — main sẽ nạp seed). */
  load(): Promise<HrmState | null>;
  save(state: HrmState): Promise<void>;
}

/** Băm mật khẩu — domain chỉ biết hợp đồng, infra cài bằng scrypt (node:crypto). */
export interface PasswordHasher {
  hash(plain: string): string;
  verify(plain: string, hashed: string): boolean;
}

/** Phiên đăng nhập: token -> userId. */
export interface SessionManager {
  create(userId: string): string;
  userIdFor(token: string): string | null;
  destroy(token: string): void;
  /**
   * Hủy mọi phiên của một người dùng, trừ phiên mang keepToken (phiên đang
   * thực hiện thao tác nhạy cảm, ví dụ phiên đang đổi mật khẩu).
   * keepToken = null nghĩa là không giữ lại phiên nào.
   */
  destroyAllForUserExcept(userId: string, keepToken: string | null): void;
}
