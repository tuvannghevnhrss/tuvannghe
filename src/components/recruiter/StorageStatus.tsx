"use client";

import { useCallback, useEffect, useState } from "react";
import { formatBytes } from "@/lib/recruiter/onboarding";
import { Button } from "./ui";

type Info = { persisted: boolean | null; usage: number | null; quota: number | null };

/** Trình duyệt có đồng ý giữ dữ liệu lâu dài không, và đang dùng bao nhiêu dung lượng. */
export default function StorageStatus() {
  const [info, setInfo] = useState<Info | null>(null);
  const [retried, setRetried] = useState(false);

  const read = useCallback(async () => {
    const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
    const [persisted, estimate] = await Promise.all([
      storage?.persisted?.().catch(() => null) ?? null,
      storage?.estimate?.().catch(() => null) ?? null,
    ]);
    setInfo({ persisted, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null });
  }, []);

  useEffect(() => void read(), [read]);

  async function retry() {
    await navigator.storage?.persist?.().catch(() => false);
    setRetried(true);
    await read();
  }

  if (!info) return null;
  return (
    <div className="space-y-1 border-t border-slate-200 pt-3" aria-label="Trạng thái lưu trữ">
      <h3 className="font-semibold text-slate-900">Trạng thái lưu trữ của trình duyệt</h3>
      <p>
        Trình duyệt đã đồng ý giữ dữ liệu lâu dài:{" "}
        <b className={info.persisted ? "text-emerald-700" : info.persisted === false ? "text-amber-800" : "text-slate-600"}>
          {info.persisted ? "Có" : info.persisted === false ? "Không" : "Trình duyệt này không báo được"}
        </b>
        {info.usage != null && (
          <>
            {" "}· Đang dùng <b>{formatBytes(info.usage)}</b>
            {info.quota ? ` trên ${formatBytes(info.quota)} cho phép` : ""}
          </>
        )}
      </p>
      {info.persisted === false && (
        <div className="space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          <p>
            Khi máy thiếu dung lượng, trình duyệt có thể tự xóa dữ liệu của trang này. Chrome và Edge thường đồng ý khi bạn dùng trang thường
            xuyên hoặc đánh dấu trang. Dù thế nào, hãy bật liên kết file Excel hoặc sao lưu định kỳ.
          </p>
          <Button size="sm" onClick={retry}>Thử xin lại</Button>
          {retried && <span className="ml-2 text-xs">Trình duyệt vẫn chưa đồng ý.</span>}
        </div>
      )}
    </div>
  );
}
