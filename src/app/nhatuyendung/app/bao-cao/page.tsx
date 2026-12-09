"use client";

import { useMemo, useRef, useState } from "react";
import CompareView from "@/components/recruiter/CompareView";
import PivotView from "@/components/recruiter/PivotView";
import ReportView from "@/components/recruiter/ReportView";
import SampleData from "@/components/recruiter/SampleData";
import TrendCard from "@/components/recruiter/TrendCard";
import { Button, Card, Field, inputClass, useToast } from "@/components/recruiter/ui";
import { downloadFile } from "@/components/recruiter/useBackup";
import { formatDate, formatDateTime, toIsoDate, toTimestamp } from "@/lib/recruiter/dates";
import { computeReport, type ReportFilter } from "@/lib/recruiter/report";
import { buildReportDocument, defaultRange, quickRange, REPORT_CSS, reportFileName, type QuickRange } from "@/lib/recruiter/reportExport";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Job } from "@/lib/recruiter/types";

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

const QUICK: [QuickRange, string][] = [
  ["month", "Tháng này"],
  ["quarter", "Quý này"],
  ["year", "Năm nay"],
];

const TABS = [
  ["summary", "Tổng hợp"],
  ["pivot", "Tự dựng bảng"],
  ["compare", "So sánh kỳ"],
] as const;

export default function ReportsPage() {
  const { data } = useRecruiterData();
  const store = useRecruiterStore();
  const toast = useToast();
  const [filter, setFilter] = useState<ReportFilter>(() => defaultRange(toIsoDate(new Date())));
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("summary");
  const view = useRef<HTMLDivElement>(null);

  const today = toIsoDate(new Date());
  // chỉ tính khi đang ở tab Tổng hợp, và không tính lại nếu dữ liệu, bộ lọc không đổi
  const report = useMemo(
    () => (data && tab === "summary" ? computeReport(data, filter, today) : null),
    [data, tab, filter, today],
  );

  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const set = (key: keyof ReportFilter, value: string) => setFilter((f) => ({ ...f, [key]: value }));
  const jobTitle = data.jobs.find((j) => j.id === filter.jobId)?.title;
  const title = `Báo cáo tuyển dụng — ${data.settings.companyName || "Công ty"}`;
  const subtitle = [
    `CV nhận từ ${formatDate(filter.from) || "đầu"} đến ${formatDate(filter.to) || "nay"}`,
    jobTitle && `Vị trí: ${jobTitle}`,
    filter.source && `Nguồn: ${filter.source}`,
    filter.owner && `Phụ trách: ${filter.owner}`,
    `Lập lúc ${formatDateTime(toTimestamp(new Date()))}`,
    data.settings.currentUserName && `Người lập: ${data.settings.currentUserName}`,
  ]
    .filter(Boolean)
    .join(" · ");

  async function closeJob(job: Job) {
    if (!confirm(`Đóng vị trí "${job.title}"? Bạn vẫn xem được hồ sơ và báo cáo của vị trí này.`)) return;
    await store.upsert("jobs", { id: job.id, status: "Đã đóng" });
    toast("Đã đóng vị trí");
  }

  /** Chụp đúng nội dung đang hiển thị thành một file HTML độc lập. */
  function exportHtml() {
    if (!view.current) return;
    const copy = view.current.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".recharts-tooltip-wrapper, .rp-action, script, style").forEach((node) => node.remove());
    downloadFile(
      buildReportDocument(`Báo cáo tuyển dụng ${formatDate(today)}`, copy.outerHTML),
      reportFileName(today),
      "text/html;charset=utf-8",
    );
    toast("Đã xuất file báo cáo");
  }

  const select = (key: "jobId" | "source" | "owner", label: string, options: [string, string][]) => (
    <Field label={label}>
      <select className={inputClass} value={filter[key] ?? ""} onChange={(e) => set(key, e.target.value)}>
        <option value="">Tất cả</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Field>
  );

  return (
    <>
      <style>{REPORT_CSS}</style>
      <SampleData />
      <Card className="print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field label="Nhận CV từ ngày">
            <input type="date" className={inputClass} value={filter.from ?? ""} onChange={(e) => set("from", e.target.value)} />
          </Field>
          <Field label="đến ngày">
            <input type="date" className={inputClass} value={filter.to ?? ""} onChange={(e) => set("to", e.target.value)} />
          </Field>
          {select("jobId", "Vị trí", data.jobs.map((j) => [j.id, j.title]))}
          {select("source", "Nguồn", unique([...data.settings.sources, ...data.candidates.map((c) => c.source)]).map((s) => [s, s]))}
          {select("owner", "Phụ trách", unique([...data.settings.staff, ...data.candidates.map((c) => c.owner)]).map((s) => [s, s]))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {QUICK.map(([kind, label]) => (
            <Button key={kind} size="sm" onClick={() => setFilter((f) => ({ ...f, ...quickRange(kind, today) }))}>{label}</Button>
          ))}
          <span className="flex-1" />
          <Button variant="primary" onClick={exportHtml}>Xuất báo cáo HTML</Button>
          <Button onClick={() => window.print()}>In / PDF</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Báo cáo tính theo nhóm ứng viên có ngày nhận CV trong khoảng đã chọn, theo dõi họ đi được đến bước nào.
        </p>
      </Card>

      <div role="tablist" aria-label="Loại báo cáo" className="flex flex-wrap gap-2 print:hidden">
        {TABS.map(([key, label]) => (
          <Button key={key} role="tab" aria-selected={tab === key} variant={tab === key ? "primary" : "secondary"} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {/* view trỏ tới tab đang mở, dùng khi xuất HTML */}
      {report && (
        <div ref={view} className="rp">
          <ReportView report={report} title={title} subtitle={subtitle} trend={<TrendCard report={report} />} onCloseJob={closeJob} />
        </div>
      )}
      {tab === "pivot" && <PivotView data={data} filter={filter} viewRef={view} />}
      {tab === "compare" && <CompareView data={data} filter={filter} viewRef={view} />}
    </>
  );
}
