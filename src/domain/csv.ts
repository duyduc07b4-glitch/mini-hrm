// Phân tích CSV thuần (không phụ thuộc ngoài) cho tính năng nhập nhân viên.
// Hỗ trợ: ô trong ngoặc kép chứa dấu phẩy/xuống dòng, ngoặc kép thoát (""),
// xuống dòng LF hoặc CRLF, và ký tự BOM đầu file. Mỗi bản ghi trả kèm số dòng
// bắt đầu của nó trong file (dòng tiêu đề là dòng 1) để báo lỗi chính xác.

export interface CsvRecord {
  /** Số dòng (1-based) nơi bản ghi bắt đầu. */
  line: number;
  cells: string[];
}

export function parseCsv(text: string): CsvRecord[] {
  const source = text.replace(/^\uFEFF/, "");
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;
  let recordHasContent = false;

  const endCell = (): void => {
    cells.push(cell);
    cell = "";
  };
  const endRecord = (): void => {
    endCell();
    records.push({ line: recordLine, cells });
    cells = [];
    recordHasContent = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i] ?? "";
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") {
          line += 1;
        }
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      recordHasContent = true;
    } else if (ch === ",") {
      endCell();
      recordHasContent = true;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") {
        i += 1;
      }
      endRecord();
      line += 1;
      recordLine = line;
    } else {
      cell += ch;
      recordHasContent = true;
    }
  }
  if (recordHasContent || cells.length > 0 || cell !== "") {
    endRecord();
  }
  return records;
}

/** Chuẩn hoá để so khớp không phân biệt hoa/thường và dấu tiếng Việt:
 *  "Họ Tên" -> "ho ten", "Kỹ thuật" -> "ky thuat", "Đ" -> "d". */
export function normalizeLoose(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
