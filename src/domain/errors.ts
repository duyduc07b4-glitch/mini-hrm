// Lỗi nghiệp vụ có mã rõ ràng để lớp UI dịch thành HTTP status + thông báo.
// `fields` chứa lỗi theo từng trường nhập (để hiện lỗi đỏ ngay dưới ô nhập).

export class DomainError extends Error {
  readonly fields?: Record<string, string>;

  constructor(
    readonly code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "DomainError";
    this.fields = fields;
  }
}

export function validationError(fields: Record<string, string>): DomainError {
  return new DomainError("VALIDATION", "Dữ liệu không hợp lệ", fields);
}

export function notFound(what: string): DomainError {
  return new DomainError("NOT_FOUND", `Không tìm thấy ${what}`);
}
