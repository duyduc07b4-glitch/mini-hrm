// Nơi DUY NHẤT trong dự án được phép dùng setTimeout (ngoại lệ đã khai trong eslint.config.js).
// Mọi chỗ khác phải gọi qua hàm này — để test thay được đồng hồ giả và kiểm soát thời gian.
export function schedule(fn: () => void, delayMs: number): void {
  setTimeout(fn, delayMs);
}
