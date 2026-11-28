// Lớp INFRA — cài đặt cổng HrmRepository trong bộ nhớ.
// Dùng cho test của lớp infra và khi muốn chạy thử không ghi file.
import type { HrmRepository } from "../domain/ports.js";
import type { HrmState } from "../domain/types.js";

export class InMemoryHrmRepository implements HrmRepository {
  constructor(private state: HrmState | null = null) {}

  async load(): Promise<HrmState | null> {
    return this.state;
  }

  async save(state: HrmState): Promise<void> {
    this.state = state;
  }
}
