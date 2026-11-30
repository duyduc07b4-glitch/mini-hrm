// Lớp INFRA — cài đặt cổng SessionManager bằng file JSON trên đĩa, để phiên
// đăng nhập SỐNG QUA khởi động lại máy chủ (trước đây phiên chỉ nằm trong bộ
// nhớ: khởi động lại là mọi người bị đăng xuất).
//
// An toàn:
// - File chỉ lưu BĂM SHA-256 của token, không bao giờ lưu token thô — lộ file
//   phiên cũng không dùng được phiên đang sống (băm một chiều, không đảo lại
//   được token). Token thô chỉ tồn tại trong bộ nhớ tiến trình và ở cookie
//   của người dùng.
// - Ghi nguyên tử theo cùng kỷ luật với JsonFileRepository: ghi file tạm rồi
//   đổi tên, tránh file hỏng khi ghi dở.
//
// Quy tắc thời hạn: giữ nguyên như trước — phiên KHÔNG có hạn (expiresAt =
// null). Định dạng bản ghi vẫn có trường expiresAt; khi nạp, mọi bản ghi đã
// hết hạn (nếu sau này có đặt hạn) đều bị loại và việc loại được ghi xuống
// file luôn, để file không phình vô ích.
//
// File phiên hỏng/không đọc được -> coi như không có phiên nào (fail-closed:
// mọi người đăng nhập lại), thay vì làm sập máy chủ vì một file phụ trợ.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { SessionManager } from "../domain/ports.js";

interface StoredSession {
  /** SHA-256 dạng hex của token — KHÔNG phải token thô. */
  tokenHash: string;
  userId: string;
  createdAt: string;
  /** ISO string, hoặc null = không hết hạn (quy tắc hiện tại). */
  expiresAt: string | null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function isExpired(session: StoredSession, now: Date): boolean {
  return session.expiresAt !== null && new Date(session.expiresAt) <= now;
}

export class FileSessionManager implements SessionManager {
  private readonly sessions = new Map<string, StoredSession>();

  constructor(private readonly filePath: string) {
    this.loadFromDisk();
  }

  create(userId: string): string {
    const token = randomBytes(24).toString("hex");
    const tokenHash = hashToken(token);
    this.sessions.set(tokenHash, {
      tokenHash,
      userId,
      createdAt: new Date().toISOString(),
      expiresAt: null,
    });
    this.persist();
    return token;
  }

  userIdFor(token: string): string | null {
    const tokenHash = hashToken(token);
    const session = this.sessions.get(tokenHash);
    if (!session) {
      return null;
    }
    if (isExpired(session, new Date())) {
      this.sessions.delete(tokenHash);
      this.persist();
      return null;
    }
    return session.userId;
  }

  destroy(token: string): void {
    if (this.sessions.delete(hashToken(token))) {
      this.persist();
    }
  }

  destroyAllForUserExcept(userId: string, keepToken: string | null): void {
    const keepHash = keepToken === null ? null : hashToken(keepToken);
    let changed = false;
    // Xóa phần tử trong lúc duyệt Map là an toàn trong JavaScript.
    for (const [tokenHash, session] of this.sessions) {
      if (session.userId === userId && tokenHash !== keepHash) {
        this.sessions.delete(tokenHash);
        changed = true;
      }
    }
    if (changed) {
      this.persist();
    }
  }

  private loadFromDisk(): void {
    let raw: string;
    try {
      raw = readFileSync(this.filePath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return; // Chưa có file = chưa có phiên nào.
      }
      throw error;
    }
    let records: StoredSession[];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return; // File hỏng -> fail-closed: không phiên nào hợp lệ.
      }
      records = parsed as StoredSession[];
    } catch {
      return; // File hỏng -> fail-closed: không phiên nào hợp lệ.
    }
    const now = new Date();
    let pruned = false;
    for (const record of records) {
      if (
        typeof record?.tokenHash !== "string" ||
        typeof record?.userId !== "string"
      ) {
        pruned = true; // Bản ghi lạ/hỏng: bỏ qua, không nạp.
        continue;
      }
      if (isExpired(record, now)) {
        pruned = true; // Đã hết hạn: loại khi nạp.
        continue;
      }
      this.sessions.set(record.tokenHash, record);
    }
    if (pruned) {
      this.persist();
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    const records = [...this.sessions.values()];
    writeFileSync(tempPath, JSON.stringify(records, null, 2), "utf8");
    renameSync(tempPath, this.filePath);
  }
}
