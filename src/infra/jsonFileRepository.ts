// Lớp INFRA — cài đặt cổng HrmRepository bằng file JSON trên đĩa.
// Ghi qua file tạm rồi đổi tên để tránh file hỏng khi ghi dở.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { HrmRepository } from "../domain/ports.js";
import type { HrmState } from "../domain/types.js";

export class JsonFileRepository implements HrmRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<HrmState | null> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      return JSON.parse(raw) as HrmState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async save(state: HrmState): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    await writeFile(tempPath, JSON.stringify(state, null, 2), "utf8");
    await rename(tempPath, this.filePath);
  }
}
