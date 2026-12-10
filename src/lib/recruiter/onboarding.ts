/** Quyết định hiển thị màn hình chào, cảnh báo Safari và đếm hồ sơ chưa sao lưu (hàm thuần, dễ kiểm thử). */
import { SAMPLE_PREFIX } from "./sampleData";
import type { StoreMeta } from "./store/RecruiterStore";
import type { Dataset, Settings } from "./types";

/**
 * "full": lần đầu dùng (chưa có dữ liệu nào) → màn hình chào 3 bước.
 * "name": đã có dữ liệu nhưng chưa biết "Tôi là" → chỉ hỏi tên.
 */
export function welcomeKind(meta: StoreMeta, settings: Settings): "full" | "name" | null {
  if (meta.pristine) return "full";
  return settings.currentUserName.trim() ? null : "name";
}

export const shouldShowWelcome = (meta: StoreMeta, settings: Settings) => welcomeKind(meta, settings) !== null;

/** Thêm tên vào danh sách nhân viên nếu chưa có (không phân biệt hoa thường); trả về chính mảng cũ nếu không đổi. */
export function withStaffMember(staff: string[], name: string): string[] {
  const me = name.trim();
  if (!me || staff.some((s) => s.trim().toLowerCase() === me.toLowerCase())) return staff;
  return [...staff, me];
}

/**
 * Safari, hoặc bất kỳ trình duyệt nào trên iPhone/iPad (đều dùng lõi WebKit, cùng chính sách lưu trữ).
 * iPad ở chế độ "trang web máy tính" tự nhận là Mac, nên phải xét thêm cảm ứng.
 */
export function isSafari(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return true;
  return /Safari\//.test(userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(userAgent);
}

export const SAFARI_BANNER_HIDE_DAYS = 30;
export const SAFARI_BANNER_KEY = "tvn-recruiter-safari-banner";

/** raw: thời điểm (ms) hết hạn ẩn banner, lưu trong localStorage. */
export const safariBannerHidden = (raw: string | null, now: number) => Number(raw) > now;
export const safariBannerHideUntil = (now: number) => String(now + SAFARI_BANNER_HIDE_DAYS * 86_400_000);

/**
 * Số hồ sơ mới hoặc đã sửa (kể cả chỉ thêm ghi chú, tin nhắn) kể từ lần sao lưu gần nhất.
 * Hồ sơ dữ liệu mẫu (mã "demo-", chỉ nạp được trên localhost) không tính: nạp hay gỡ dữ liệu mẫu không phải thay đổi cần sao lưu.
 */
export function countUnbackedUp(data: Dataset, meta: StoreMeta): number {
  const since = meta.lastBackupAt;
  const touched = new Set<string>();
  const real = data.candidates.filter((c) => !c.hidden && !c.id.startsWith(SAMPLE_PREFIX));
  for (const c of real) if (!since || c.updatedAt > since) touched.add(c.id);
  if (since) {
    const live = new Set(real.map((c) => c.id));
    for (const a of data.activities) if (a.at > since && live.has(a.candidateId)) touched.add(a.candidateId);
  }
  return touched.size;
}

const decimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${decimal.format(value)} ${units[i]}`;
}
