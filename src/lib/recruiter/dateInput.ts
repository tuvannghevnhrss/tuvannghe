/**
 * Đọc và định dạng ngày/giờ người dùng gõ. Hiển thị luôn là dd/mm/yyyy và HH:mm (24 giờ),
 * không phụ thuộc ngôn ngữ trình duyệt; giá trị lưu là YYYY-MM-DD và HH:mm.
 */

export type Parsed = { ok: true; value: string } | { ok: false; reason: "empty" | "invalid" };

const pad = (n: number) => String(n).padStart(2, "0");
const invalid: Parsed = { ok: false, reason: "invalid" };

function isoOf(year: number, month: number, day: number): Parsed {
  if (year < 1900 || year > 2100) return invalid;
  const d = new Date(year, month - 1, day);
  // loại các ngày không có thật như 31/02
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return invalid;
  return { ok: true, value: `${year}-${pad(month)}-${pad(day)}` };
}

/** Nhận 8/12/2026, 08-12-2026, 8.12.2026, 08122026 và 2026-12-08. */
export function parseDateInput(text: string): Parsed {
  const t = text.trim();
  if (!t) return { ok: false, reason: "empty" };
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return isoOf(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/) ?? t.match(/^(\d{2})(\d{2})(\d{4})$/);
  return m ? isoOf(+m[3], +m[2], +m[1]) : invalid;
}

/** "2026-12-08" → "08/12/2026"; giá trị không hợp lệ cho chuỗi rỗng. */
export function formatDateInput(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Nhận 9:30, 09:30, 9h30, 9.30, 14h, 0930 (24 giờ). */
export function parseTimeInput(text: string): Parsed {
  const t = text.trim().toLowerCase();
  if (!t) return { ok: false, reason: "empty" };
  const m = t.match(/^(\d{1,2})(?:[:h.](\d{2})?)?$/) ?? t.match(/^(\d{2})(\d{2})$/);
  if (!m) return invalid;
  const hour = +m[1];
  const minute = m[2] ? +m[2] : 0;
  return hour > 23 || minute > 59 ? invalid : { ok: true, value: `${pad(hour)}:${pad(minute)}` };
}

export const formatTimeInput = (value: string) => (/^\d{2}:\d{2}$/.test(value) ? value : "");
