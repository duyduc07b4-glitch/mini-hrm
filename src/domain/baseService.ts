// Nền chung cho các service nghiệp vụ: nạp/lưu trạng thái qua cổng HrmRepository.
import { DomainError } from "./errors.js";
import type { HrmRepository } from "./ports.js";
import type { HrmState } from "./types.js";

export abstract class BaseService {
  protected constructor(protected readonly repo: HrmRepository) {}

  protected async load(): Promise<HrmState> {
    const state = await this.repo.load();
    if (!state) {
      throw new DomainError(
        "NOT_INITIALIZED",
        "Kho dữ liệu chưa được khởi tạo (thiếu dữ liệu mẫu).",
      );
    }
    return state;
  }

  protected async save(state: HrmState): Promise<void> {
    await this.repo.save(state);
  }
}
