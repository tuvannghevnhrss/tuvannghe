/** Quyết định hiển thị màn hình chào, cảnh báo Safari và đếm hồ sơ chưa sao lưu (hàm thuần, dễ kiểm thử). */
import type { StoreMeta } from "./store/RecruiterStore";
import type { Dataset, Settings } from "./types";

/** Lần đầu dùng (chưa có dữ liệu nào) hoặc chưa biết "Tôi là". */
export const shouldShowWelcome = (meta: StoreMeta, settings: Settings) => meta.pristine || !settings.currentUserName.trim();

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

/** Số hồ sơ mới hoặc đã sửa (kể cả chỉ thêm ghi chú, tin nhắn) kể từ lần sao lưu gần nhất. */
export function countUnbackedUp(data: Dataset, meta: StoreMeta): number {
  const since = meta.lastBackupAt;
  const touched = new Set<string>();
  for (const c of data.candidates) if (!c.hidden && (!since || c.updatedAt > since)) touched.add(c.id);
  if (since) {
    const live = new Set(data.candidates.filter((c) => !c.hidden).map((c) => c.id));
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
