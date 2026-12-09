"use client";

/** Nạp / gỡ dữ liệu mẫu. Chỉ hiện khi chạy trên máy phát triển (localhost). */
import { useEffect, useState } from "react";
import { toIsoDate } from "@/lib/recruiter/dates";
import { hasSampleData, withoutSample, withSample } from "@/lib/recruiter/sampleData";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import { useFileLink } from "./FileLinkContext";
import { Button, useToast } from "./ui";

export default function SampleData() {
  const store = useRecruiterStore();
  const toast = useToast();
  const { data } = useRecruiterData();
  const fileLink = useFileLink();
  const [local, setLocal] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setLocal(["localhost", "127.0.0.1"].includes(window.location.hostname)), []);
  if (!local || !data) return null;

  async function apply(load: boolean) {
    // không để dữ liệu giả lọt vào file Excel dùng chung
    if (load && fileLink.status !== "off") return toast("Hãy gỡ liên kết file Excel trước khi nạp dữ liệu mẫu");
    setBusy(true);
    try {
      const all = await store.exportAll();
      await store.importAll(load ? withSample(all, toIsoDate(new Date())) : withoutSample(all), "replace");
      toast(load ? "Đã nạp dữ liệu mẫu" : "Đã gỡ dữ liệu mẫu");
    } catch {
      toast("Không thực hiện được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  const loaded = hasSampleData(data);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50 px-4 py-3 text-sm text-violet-900 print:hidden">
      <span className="min-w-0 flex-1">
        <b>Chạy thử (chỉ hiện trên localhost):</b>{" "}
        {loaded ? "đang có dữ liệu mẫu. Gỡ ra không ảnh hưởng dữ liệu bạn tự nhập." : "nạp khoảng 300 hồ sơ giả trải 15 tháng để xem báo cáo."}
      </span>
      <Button size="sm" onClick={() => apply(!loaded)} disabled={busy}>
        {busy ? "Đang xử lý…" : loaded ? "Gỡ dữ liệu mẫu" : "Nạp dữ liệu mẫu"}
      </Button>
    </div>
  );
}
