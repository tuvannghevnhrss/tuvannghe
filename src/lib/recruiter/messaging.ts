/** Hàm thuần cho trang Tin nhắn: link mở email / Gmail / Zalo và phần còn thiếu trong tin. */
import { normalizePhone } from "./pii";

/** Windows và nhiều ứng dụng thư cắt hoặc không mở link mailto quá dài. */
export const MAILTO_MAX_LENGTH = 2000;

const encodeAddress = (email: string) => encodeURIComponent(email.trim()).replace(/%40/g, "@");

export function mailtoUrl(email: string, subject: string, body: string): string {
  // chuẩn mailto yêu cầu xuống dòng là CRLF
  const crlf = body.replace(/\r?\n/g, "\r\n");
  return `mailto:${encodeAddress(email)}?subject=${encodeURIComponent(subject)}${crlf ? `&body=${encodeURIComponent(crlf)}` : ""}`;
}

export function gmailUrl(email: string, subject: string, body: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email.trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** "" nếu không có SĐT dùng được. */
export function zaloUrl(phone: string): string {
  const digits = normalizePhone(phone);
  return digits.length >= 9 ? `https://zalo.me/${digits}` : "";
}

const MISSING = /\[(ngày PV|giờ PV|địa điểm|mức lương|hạn phản hồi|ngày nhận việc)\]/g;

/** Các chỗ mẫu tin chưa điền được vì hồ sơ thiếu dữ liệu. */
export function missingFields(...texts: string[]): string[] {
  return [...new Set(texts.flatMap((t) => [...t.matchAll(MISSING)].map((m) => m[1])))];
}

/** Nội dung ghi vào lịch sử khi đánh dấu đã gửi (như bản HTML: giữ 300 ký tự đầu). */
export function sentLogContent(template: { name: string; channel: string } | undefined, body: string): string {
  return `${template ? `${template.name} (${template.channel})` : "Tin tự soạn"}: ${body.slice(0, 300)}`;
}
