/**
 * Chỉ cho phép chuyển hướng tới đường dẫn NỘI BỘ (chống open redirect qua tham số `redirectedFrom`).
 * Hợp lệ: bắt đầu bằng đúng một dấu `/` (không phải `//` hay `/\`), không có ký tự điều khiển, và không trỏ ra ngoài khi ghép với origin.
 * Không hợp lệ thì trả về `fallback`.
 */
export function safeInternalPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  let value = raw.trim();
  try {
    // người dùng / trình duyệt có thể đã mã hóa một lần nữa
    if (/%2f|%5c/i.test(value) && !value.startsWith("/")) value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  // `//host` và `/\host` đều bị trình duyệt hiểu là địa chỉ ngoài; nội dung query thì không ảnh hưởng nơi đến
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://internal.invalid");
    if (url.origin !== "http://internal.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
