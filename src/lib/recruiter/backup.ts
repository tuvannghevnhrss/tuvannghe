/** Trạng thái sao lưu hiển thị ở thanh trên của ứng dụng. */
import { daysBetween, formatDateTime } from "./dates";
import type { StoreMeta } from "./store/RecruiterStore";

export const BACKUP_REMINDER_DAYS = 7;
/** Nhắc sao lưu khi có nhiều hơn số hồ sơ mới/sửa này kể từ lần sao lưu cuối. */
export const BACKUP_REMINDER_RECORDS = 20;

export const backupFileName = (today: string) => `DuLieuTuyenDung_${today}.xlsx`;

/** @param changed số hồ sơ mới/sửa chưa sao lưu (xem countUnbackedUp) */
export function backupStatus(meta: StoreMeta, today: string, changed = 0) {
  const upToDate = !!meta.lastBackupAt && meta.lastBackupAt >= meta.lastChangeAt;
  const since = (meta.lastBackupAt || meta.createdAt).slice(0, 10);
  const days = Math.max(0, Math.round(daysBetween(since, today) ?? 0));
  // Chỉ nhắc khi có thay đổi chưa được sao lưu
  const pending = !upToDate && !meta.pristine;
  const reason = !pending ? null : changed > BACKUP_REMINDER_RECORDS ? "count" : days > BACKUP_REMINDER_DAYS ? "days" : null;
  let label: string;
  if (upToDate) label = `Đã sao lưu lúc ${formatDateTime(meta.lastBackupAt)}`;
  else if (meta.pristine) label = "Chưa có dữ liệu cần sao lưu";
  else if (days === 0) label = "Có thay đổi chưa sao lưu";
  else label = `Chưa sao lưu ${days} ngày`;
  return { upToDate, overdue: reason !== null, reason, days, changed, label };
}
