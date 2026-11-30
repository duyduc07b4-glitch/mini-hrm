// Lớp INFRA — cài đặt cổng SessionManager bằng Map trong bộ nhớ + token ngẫu nhiên.
import { randomBytes } from "node:crypto";
import type { SessionManager } from "../domain/ports.js";

export class InMemorySessionManager implements SessionManager {
  private readonly sessions = new Map<string, string>();

  create(userId: string): string {
    const token = randomBytes(24).toString("hex");
    this.sessions.set(token, userId);
    return token;
  }

  userIdFor(token: string): string | null {
    return this.sessions.get(token) ?? null;
  }

  destroy(token: string): void {
    this.sessions.delete(token);
  }

  destroyAllForUserExcept(userId: string, keepToken: string | null): void {
    // Xóa phần tử trong lúc duyệt Map là an toàn trong JavaScript.
    for (const [token, ownerId] of this.sessions) {
      if (ownerId === userId && token !== keepToken) {
        this.sessions.delete(token);
      }
    }
  }
}
