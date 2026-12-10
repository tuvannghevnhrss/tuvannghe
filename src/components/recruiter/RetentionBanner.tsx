"use client";

import Link from "next/link";
import { useOverdue } from "./PrivacySettings";

/** Nhắc ở Tổng quan khi có người quá thời hạn lưu hồ sơ hoặc đã từ chối cho xử lý dữ liệu. */
export default function RetentionBanner() {
  const overdue = useOverdue();
  if (!overdue.length) return null;
  const refused = overdue.filter((p) => p.refused).length;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span className="min-w-0 flex-1">
        Có <b>{overdue.length}</b> người quá thời hạn lưu hồ sơ{refused ? ` (${refused} người không đồng ý xử lý dữ liệu)` : ""}. Hãy gia hạn hoặc ẩn danh hóa; sau đó tải lại bản sao lưu mới.
      </span>
      <Link href="/nhatuyendung/app/cai-dat#du-lieu-ca-nhan" className="rounded-lg border border-amber-400 bg-white px-3 py-1 font-medium">Xem danh sách</Link>
    </div>
  );
}
