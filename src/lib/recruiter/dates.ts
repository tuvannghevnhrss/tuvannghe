/** Xử lý ngày giờ theo giờ máy và định dạng kiểu Việt Nam. */

const pad = (n: number) => String(n).padStart(2, "0");

export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const toTimestamp = (d: Date) =>
  `${toIsoDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}

export function addDays(iso: string, n: number): string {
  const d = parseDate(iso);
  if (!d) return "";
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
}

/** Số ngày từ a đến b; null nếu thiếu một trong hai. */
export function daysBetween(a: string | null | undefined, b: string | null | undefined): number | null {
  const x = parseDate(a);
  const y = parseDate(b);
  if (!x || !y) return null;
  return (y.getTime() - x.getTime()) / 86_400_000;
}

/** dd/mm/yyyy */
export function formatDate(s: string | null | undefined): string {
  const d = parseDate(s);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : "";
}

export function formatDateTime(s: string | null | undefined): string {
  const d = parseDate(s);
  return d ? `${formatDate(s)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : "";
}

const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "Thứ Ba, 08/12/2026" */
export function formatWeekdayDate(s: string | null | undefined): string {
  const d = parseDate(s);
  return d ? `${WEEKDAYS[d.getDay()]}, ${formatDate(s)}` : "";
}

const decimal1 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

/** Số tối đa 1 chữ số thập phân; "—" nếu không có dữ liệu. */
export const formatNumber = (x: number | null | undefined) => (x == null ? "—" : decimal1.format(x));

/** Tỷ lệ a/b dạng "33,3%"; "—" nếu b = 0. */
export const formatPercent = (a: number, b: number) => (b ? `${decimal1.format((a * 100) / b)}%` : "—");
