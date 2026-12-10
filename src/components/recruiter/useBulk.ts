"use client";

import type { BulkChange } from "@/lib/recruiter/store/RecruiterStore";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import { useToast } from "./ui";

/** Chạy một thao tác hàng loạt và báo kết quả kèm nút Hoàn tác (10 giây). */
export function useBulk() {
  const store = useRecruiterStore();
  const toast = useToast();
  return async function bulk(ids: string[], change: BulkChange, done = "Đã cập nhật") {
    try {
      const { count, undo } = await store.bulkUpdate(ids, change);
      if (!count) {
        toast("Không có hồ sơ nào cần thay đổi");
        return 0;
      }
      toast(`${done} ${count} hồ sơ`, {
        label: "Hoàn tác",
        onClick: () => {
          store.undoBulk(undo).then(() => toast("Đã hoàn tác"), () => toast("Không hoàn tác được"));
        },
      });
      return count;
    } catch {
      toast("Không cập nhật được. Dữ liệu không bị thay đổi.");
      return 0;
    }
  };
}
