"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { ExcelImportError, MAX_IMPORT_BYTES, xlsxToDataset } from "@/lib/recruiter/excel";
import type { ImportMode } from "@/lib/recruiter/store/RecruiterStore";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Dataset } from "@/lib/recruiter/types";
import { useFileLink } from "./FileLinkContext";
import { useCvQueue } from "./cvQueue";
import FileLinkSettings from "./FileLinkSettings";
import StorageStatus from "./StorageStatus";
import { cvTextsToImport } from "@/lib/recruiter/privacy";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";
import type { CvTextRecord } from "@/lib/recruiter/types";
import { Button, Card, useToast } from "./ui";
import { useBackup } from "./useBackup";

/** anonymizedHere: số người trong file đã được ẩn danh hóa trên máy này (file còn giữ dữ liệu cá nhân của họ). */
type Preview = { fileName: string; data: Dataset; warnings: string[]; cvTexts: CvTextRecord[]; anonymizedHere: number };

/** Sao lưu, khôi phục / nhập từ Excel. */
export default function DataSettings() {
  const store = useRecruiterStore();
  const toast = useToast();
  const [withCv, setWithCv] = useState(false);
  const { backup, busy } = useBackup({ withCvText: withCv });
  const { data } = useRecruiterData();
  const [cvCount, setCvCount] = useState(0);
  // đếm lại khi dữ liệu đổi (lưu CV mới, đổi khóa người…)
  useEffect(() => {
    let alive = true;
    store.cvTexts.list().then((l) => alive && setCvCount(l.length)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [store, data]);
  const fileLink = useFileLink();
  const queue = useCvQueue();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [restoreAnon, setRestoreAnon] = useState(false);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ""; // cho phép chọn lại cùng một file
    if (!file) return;
    setError("");
    setPreview(null);
    if (file.size > MAX_IMPORT_BYTES) return setError("File lớn hơn 10 MB.");
    setWorking(true);
    try {
      const parsed = await xlsxToDataset(await file.arrayBuffer());
      const here = new Set((await store.exportAll()).candidates.filter((c) => c.anonymizedAt).map((c) => c.id));
      setRestoreAnon(false);
      setPreview({ fileName: file.name, ...parsed, anonymizedHere: parsed.data.candidates.filter((c) => here.has(c.id) && !c.anonymizedAt).length });
    } catch (err) {
      setError(err instanceof ExcelImportError ? err.message : "File có dữ liệu không đọc được.");
    } finally {
      setWorking(false);
    }
  }

  async function apply(mode: ImportMode) {
    if (!preview) return;
    const linked = fileLink.status !== "off";
    // file đang liên kết mà còn giữ thì lần tự lưu sau sẽ gộp dữ liệu cũ trở lại
    const note = linked ? `

Liên kết với file ${fileLink.fileName} sẽ được gỡ, để dữ liệu cũ trong đó không bị gộp trở lại.` : "";
    const queueNote = queue.items.length ? `\n\nHàng chờ phân tích CV (${queue.items.length} CV) cũng sẽ bị xóa.` : "";
    if (mode === "replace" && !confirm(`Thay thế toàn bộ dữ liệu trên máy này bằng dữ liệu trong file? Thao tác này không hoàn tác được.${note}${queueNote}`)) return;
    const restore = mode === "replace" && restoreAnon && preview.anonymizedHere > 0;
    if (restore && !confirm(`CẢNH BÁO: bạn đang khôi phục họ tên, SĐT, email… của ${preview.anonymizedHere} người đã được ẩn danh hóa (có thể vì họ yêu cầu xóa dữ liệu). Chỉ làm khi chắc chắn được phép. Tiếp tục?`)) return;
    if (restore && !confirm("Xác nhận lần hai: khôi phục dữ liệu cá nhân từ file cũ?")) return;
    setWorking(true);
    try {
      if (mode === "replace" && linked) await fileLink.unlink();
      const before = (await store.exportAll()).candidates;
      await store.importAll(preview.data, mode, { restoreAnonymized: restore });
      if (mode === "replace") await store.cvTexts.clear();
      // không nhập lại nội dung CV của người đã ẩn danh trên máy này
      const allowed = restore ? preview.cvTexts : cvTextsToImport(preview.cvTexts, preview.data.candidates, before);
      for (const cv of allowed) {
        if (mode === "replace" || !(await store.cvTexts.get(cv.personKey))) await store.cvTexts.put(cv);
      }
      setCvCount((await store.cvTexts.list()).length);
      // hàng chờ thuộc về dữ liệu cũ: thay thế dữ liệu thì bỏ luôn
      if (mode === "replace") await queue.clearAll();
      setPreview(null);
      toast(mode === "merge" ? "Đã gộp dữ liệu từ file" : "Đã thay thế bằng dữ liệu trong file");
    } catch {
      setError("Không nhập được dữ liệu. Dữ liệu hiện tại không bị thay đổi.");
    } finally {
      setWorking(false);
    }
  }

  const counts = preview && [
    ["Vị trí", preview.data.jobs.filter((r) => !r.hidden).length],
    ["Ứng viên", preview.data.candidates.filter((r) => !r.hidden).length],
    ["Dòng lịch sử", preview.data.activities.length],
    ["Mẫu tin", preview.data.templates.filter((r) => !r.hidden).length],
    ...(preview.cvTexts.length ? [["Nội dung CV", preview.cvTexts.length] as [string, number]] : []),
  ];

  return (
    <Card title="Dữ liệu: sao lưu & khôi phục">
      <div id="du-lieu" className="space-y-3 text-sm text-slate-700">
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
          Dữ liệu nằm trong trình duyệt của <b>máy này</b>. Xóa dữ liệu trình duyệt sẽ mất toàn bộ nếu chưa sao lưu.
        </p>
        <p>File sao lưu chứa thông tin cá nhân của ứng viên. Chỉ lưu và chia sẻ trong nhóm tuyển dụng.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={backup} disabled={busy}>Tải bản sao lưu Excel</Button>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={withCv} onChange={(e) => setWithCv(e.target.checked)} />
            Kèm nội dung CV đã lưu ({cvCount}) — file sẽ chứa toàn văn CV
          </label>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium focus-within:ring-2 focus-within:ring-blue-300 hover:border-blue-600 hover:text-blue-700">
            Khôi phục / nhập từ Excel
            <input type="file" accept=".xlsx" className="sr-only" onChange={choose} disabled={working} />
          </label>
          {working && <span className="text-slate-500">Đang xử lý…</span>}
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}

        {preview && counts && (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="break-all font-medium text-slate-900">{preview.fileName}</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {counts.map(([label, n]) => (
                <li key={label}>{label}: <b>{n}</b></li>
              ))}
            </ul>
            {!!preview.warnings.length && (
              <details className="text-amber-900">
                <summary className="cursor-pointer">{preview.warnings.length} cảnh báo khi đọc file</summary>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                  {preview.warnings.slice(0, 100).map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </details>
            )}
            {preview.anonymizedHere > 0 && (
              <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                <p>
                  File này còn dữ liệu cá nhân của <b>{preview.anonymizedHere}</b> người đã được ẩn danh hóa trên máy này. Mặc định các hồ sơ đó <b>vẫn giữ ẩn danh</b> (cả khi Gộp lẫn Thay thế); nội dung CV của họ cũng không được nhập lại.
                </p>
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" className="mt-0.5" checked={restoreAnon} onChange={(e) => setRestoreAnon(e.target.checked)} />
                  <span>Chỉ với “Thay thế”: khôi phục cả dữ liệu cá nhân của họ từ file này (không nên; sẽ hỏi xác nhận hai lần)</span>
                </label>
              </div>
            )}
            <p className="text-xs text-slate-500">
              <b>Gộp</b>: giữ cả hai, hồ sơ trùng mã lấy bản cập nhật mới hơn. <b>Thay thế</b>: xóa dữ liệu trên máy rồi dùng dữ liệu trong file.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => apply("merge")} disabled={working}>Gộp</Button>
              <Button variant="danger" onClick={() => apply("replace")} disabled={working}>Thay thế</Button>
              <Button onClick={() => setPreview(null)} disabled={working}>Hủy</Button>
            </div>
          </div>
        )}
        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-slate-900">Nội dung CV lưu trong kho ứng viên</h3>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={data?.settings.saveCvText ?? true} onChange={(e) => void store.saveSettings({ saveCvText: e.target.checked })} />
            Lưu nội dung chữ của CV sau khi duyệt, để chấm lại cho vị trí khác
          </label>
          <p className="text-xs text-slate-500">
            Chỉ lưu chữ đã đọc từ CV (không lưu file gốc), chỉ nằm trong trình duyệt này. Hiện có <b>{cvCount}</b> CV.
          </p>
          <Button variant="danger" disabled={!cvCount} onClick={async () => {
            if (!confirm(`Xóa nội dung chữ của ${cvCount} CV đã lưu? Hồ sơ ứng viên không bị ảnh hưởng.`)) return;
            await store.cvTexts.clear();
            setCvCount(0);
            toast("Đã xóa nội dung CV đã lưu");
          }}>Xóa toàn bộ nội dung CV đã lưu</Button>
        </div>
        <FileLinkSettings />
        <StorageStatus />
      </div>
    </Card>
  );
}
