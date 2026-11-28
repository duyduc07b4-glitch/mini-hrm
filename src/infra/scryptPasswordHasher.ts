// Lớp INFRA — cài đặt cổng PasswordHasher bằng scrypt (node:crypto).
// Định dạng chuỗi băm: "scrypt:<salt hex>:<hash hex>" — không bao giờ chứa mật khẩu thuần.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { PasswordHasher } from "../domain/ports.js";

const KEY_LENGTH = 64;

export class ScryptPasswordHasher implements PasswordHasher {
  hash(plain: string): string {
    const salt = randomBytes(16);
    const derived = scryptSync(plain, salt, KEY_LENGTH);
    return `scrypt:${salt.toString("hex")}:${derived.toString("hex")}`;
  }

  verify(plain: string, hashed: string): boolean {
    const parts = hashed.split(":");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return false;
    }
    const salt = Buffer.from(parts[1] ?? "", "hex");
    const expected = Buffer.from(parts[2] ?? "", "hex");
    if (expected.length !== KEY_LENGTH) {
      return false;
    }
    const actual = scryptSync(plain, salt, KEY_LENGTH);
    return timingSafeEqual(actual, expected);
  }
}
