// Kho lưu trữ giả trong bộ nhớ — CHỈ dùng trong test của lớp domain/ui
// (test ở domain/ui không được import infra theo luật dependency-cruiser).
import type { HrmRepository } from "./ports.js";
import type { HrmState } from "./types.js";

export class FakeHrmRepository implements HrmRepository {
  constructor(public state: HrmState | null) {}

  async load(): Promise<HrmState | null> {
    return this.state;
  }

  async save(state: HrmState): Promise<void> {
    this.state = state;
  }
}

/** Hasher giả cho test domain: biến đổi có phân biệt nội dung (đảo chuỗi) — không phải mật mã thật,
 *  chỉ đủ để test logic đăng nhập và để khẳng định state không chứa mật khẩu thuần. */
export const fakeHasher = {
  hash(plain: string): string {
    return `fakehash:${[...plain].reverse().join("")}`;
  },
  verify(plain: string, hashed: string): boolean {
    return hashed === fakeHasher.hash(plain);
  },
};

/** SessionManager giả cho test domain/ui. */
export class FakeSessionManager {
  private readonly map = new Map<string, string>();
  private counter = 0;

  create(userId: string): string {
    this.counter += 1;
    const token = `token-${this.counter}`;
    this.map.set(token, userId);
    return token;
  }

  userIdFor(token: string): string | null {
    return this.map.get(token) ?? null;
  }

  destroy(token: string): void {
    this.map.delete(token);
  }

  destroyAllForUserExcept(userId: string, keepToken: string | null): void {
    for (const [token, ownerId] of this.map) {
      if (ownerId === userId && token !== keepToken) {
        this.map.delete(token);
      }
    }
  }
}
