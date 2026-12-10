"use client";

import Link from "next/link";
import { useState, type DragEvent } from "react";
import { useAiConfig } from "@/components/recruiter/AiConfigContext";
import { DateInput } from "@/components/recruiter/DateInput";
import { GRADE_CLASS } from "@/components/recruiter/badges";
import CvReview from "@/components/recruiter/CvReview";
import ImportSheet from "@/components/recruiter/ImportSheet";
import { QUEUE_LABELS, useCvQueue, type QueueContextInfo, type QueueStatus } from "@/components/recruiter/cvQueue";
import { Button, Card, Field, inputClass, useToast } from "@/components/recruiter/ui";
import { modelOf } from "@/lib/recruiter/ai/config";
import { PROVIDERS } from "@/lib/recruiter/ai/providers";
import { toIsoDate } from "@/lib/recruiter/dates";
import { staleItems } from "@/lib/recruiter/queue";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

const STATUS_CLASS: Record<QueueStatus, string> = {
  reading: "bg-slate-100 text-slate-600",
  waiting: "bg-slate-100 text-slate-700",
  analyzing: "bg-amber-100 text-amber-900",
  done: "bg-blue-100 text-blue-800",
  error: "bg-red-100 text-red-800",
  saved: "bg-emerald-100 text-emerald-800",
};

export default function CvAnalysisPage() {
  const { data } = useRecruiterData();
  const { config } = useAiConfig();
  const queue = useCvQueue();
  const toast = useToast();
  const [jobId, setJobId] = useState("");
  const [source, setSource] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [dragging, setDragging] = useState(false);
  const [keepStale, setKeepStale] = useState(false);
  const [tab, setTab] = useState<"cv" | "excel">("cv");

  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const openJobs = data.jobs.filter((j) => j.status !== "Đã đóng");
  const selectedSource = source || data.settings.sources[0] || "";
  const selectedOwner = owner ?? data.settings.currentUserName;
  const staff = [...new Set([...data.settings.staff, data.settings.currentUserName].filter(Boolean))];

  function context(): QueueContextInfo | null {
    if (!openJobs.some((j) => j.id === jobId)) {
      toast("Hãy chọn vị trí tuyển (JD) trước");
      return null;
    }
    return { jobId, source: selectedSource, owner: selectedOwner, receivedDate: date || toIsoDate(new Date()) };
  }

  function addFiles(list: FileList | null) {
    const info = list?.length ? context() : null;
    if (info) void queue.addFiles(Array.from(list!), info);
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  const stale = staleItems(queue.items, Date.now());
  const unsaved = queue.items.filter((i) => i.status !== "saved").length;
  const waiting = queue.items.filter((i) => i.status === "waiting" && i.text.trim()).length;

  return (
    <>
      <div role="tablist" aria-label="Cách thêm ứng viên" className="flex gap-2">
        {([["cv", "Tải CV"], ["excel", "Nhập từ Excel"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? "bg-blue-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:border-blue-600"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "excel" && <ImportSheet data={data} />}
      {tab === "cv" && <Card>
        {!openJobs.length && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Chưa có vị trí đang tuyển. <Link className="font-semibold underline" href="/nhatuyendung/app/vi-tri">Tạo vị trí tuyển</Link> trước khi tải CV.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Vị trí tuyển (JD) *">
            <select className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)}>
              <option value="">— Chọn vị trí —</option>
              {openJobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </Field>
          <Field label="Nguồn CV">
            <select className={inputClass} value={selectedSource} onChange={(e) => setSource(e.target.value)}>
              {data.settings.sources.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Người phụ trách">
            <select className={inputClass} value={selectedOwner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">—</option>
              {staff.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Ngày nhận CV">
            <DateInput value={date} onChange={setDate} />
          </Field>
        </div>

        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          className={`mt-3 block cursor-pointer rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm focus-within:border-blue-600 ${
            dragging ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-slate-50 text-slate-600"
          }`}
        >
          <b>Kéo thả CV vào đây</b> hoặc bấm để chọn file (PDF, Word .docx — tối đa 4 MB mỗi file, chọn được nhiều file)
          <input type="file" multiple accept=".pdf,.docx" className="sr-only"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => { const info = context(); if (info) queue.addPasted(info); }}>+ Dán nội dung CV thủ công</Button>
          <span className="flex-1" />
          <span className="text-xs text-slate-500">
            AI: {config.mode === "api" ? `tự động — ${PROVIDERS[config.provider].label}, ${modelOf(config)}` : "miễn phí (copy-dán)"} ·{" "}
            <Link className="underline" href="/nhatuyendung/app/cai-dat#ai">đổi</Link>
          </span>
          {config.mode === "api" && (
            <Button variant="primary" disabled={!!queue.batch || !waiting}
              onClick={() => queue.analyzeAll(config, data.jobs, toast)}>
              {queue.batch ? `Đang phân tích ${queue.batch.done}/${queue.batch.total}…` : `Phân tích tất cả${waiting ? ` (${waiting})` : ""}`}
            </Button>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Hàng chờ được lưu trong trình duyệt này (nội dung chữ đã đọc, không lưu file gốc), nên tải lại trang vẫn còn. CV đã lưu thành hồ sơ tự rời hàng chờ sau 24 giờ.
        </p>
      </Card>}

      {!keepStale && !!stale.length && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="min-w-0 flex-1">Có {stale.length} CV chưa lưu nằm trong hàng chờ quá 7 ngày. Bạn có muốn xóa không?</span>
          <Button size="sm" variant="danger" onClick={() => queue.removeStale()}>Xóa các CV này</Button>
          <Button size="sm" onClick={() => setKeepStale(true)}>Giữ lại</Button>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <Card title={`Hàng chờ (${queue.items.length})`}>
          {!queue.items.length ? (
            <p className="text-sm text-slate-500">Chưa có CV nào.</p>
          ) : (
            <>
            <div className="mb-2 flex justify-end">
              <Button
                size="sm"
                variant="danger"
                disabled={!!queue.batch}
                onClick={() => {
                  const warning = unsaved ? `${unsaved} CV chưa lưu sẽ mất.` : "";
                  if (confirm(`Xóa toàn bộ hàng chờ? ${warning}`.trim())) void queue.clearAll();
                }}
              >
                Xóa hàng chờ
              </Button>
            </div>
            <ul className="max-h-[70vh] space-y-2 overflow-y-auto">
              {queue.items.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => queue.select(item.id)} aria-current={queue.selected?.id === item.id}
                    className={`w-full rounded-lg border p-2 text-left ${
                      queue.selected?.id === item.id ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-blue-300"
                    }`}>
                    <span className="block break-all text-sm font-medium text-slate-900">{item.form?.fullName || item.fileName}</span>
                    <span className="block text-xs text-slate-500">{data.jobs.find((j) => j.id === item.jobId)?.title}</span>
                    <span className="mt-1 flex items-center gap-2 text-xs">
                      <span className={`rounded-full px-2 py-0.5 ${STATUS_CLASS[item.status]}`}>{QUEUE_LABELS[item.status]}</span>
                      {item.result && (
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${GRADE_CLASS[item.result.xep_loai]}`}>
                          {item.result.xep_loai} · {item.result.diem_phu_hop}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            </>
          )}
        </Card>
        {queue.selected ? (
          <CvReview key={queue.selected.id} item={queue.selected} data={data} />
        ) : (
          <Card><p className="text-sm text-slate-500">Tải CV lên hoặc chọn một CV ở hàng chờ để phân tích và duyệt.</p></Card>
        )}
      </div>
    </>
  );
}
