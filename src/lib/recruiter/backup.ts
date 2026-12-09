/** Trạng thái sao lưu hiển thị ở thanh trên của ứng dụng. */
import { daysBetween, formatDateTime } from "./dates";
import type { StoreMeta } from "./store/RecruiterStore";

export const BACKUP_REMINDER_DAYS = 7;

export const backupFileName = (today: string) => `DuLieuTuyenDung_${today}.xlsx`;

export function backupStatus(meta: StoreMeta, today: string) {
  const upToDate = !!meta.lastBackupAt && meta.lastBackupAt >= meta.lastChangeAt;
  const since = (meta.lastBackupAt || meta.createdAt).slice(0, 10);
  const days = Math.max(0, Math.round(daysBetween(since, today) ?? 0));
  // Chỉ nhắc khi có thay đổi chưa được sao lưu
  const overdue = !upToDate && !meta.pristine && days > BACKUP_REMINDER_DAYS;
  let label: string;
  if (upToDate) label = `Đã sao lưu lúc ${formatDateTime(meta.lastBackupAt)}`;
  else if (meta.pristine) label = "Chưa có dữ liệu cần sao lưu";
  else if (days === 0) label = "Có thay đổi chưa sao lưu";
  else label = `Chưa sao lưu ${days} ngày`;
  return { upToDate, overdue, days, label };
}
