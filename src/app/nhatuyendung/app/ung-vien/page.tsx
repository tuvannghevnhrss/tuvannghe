"use client";

import Link from "next/link";
import { useState } from "react";
import CandidateTable from "@/components/recruiter/CandidateTable";
import KanbanBoard from "@/components/recruiter/KanbanBoard";
import TodoPanel from "@/components/recruiter/TodoPanel";
import { Button, Card, Field, inputClass } from "@/components/recruiter/ui";
import { ACTIVE_FILTER, DEFAULT_FILTER, filterCandidates, type CandidateFilter } from "@/lib/recruiter/candidateViews";
import { ALL_STATUSES } from "@/lib/recruiter/constants";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

export default function CandidatesPage() {
  const { data } = useRecruiterData();
  const [view, setView] = useState<"table" | "kanban">("table");
  const [filter, setFilter] = useState<CandidateFilter>(DEFAULT_FILTER);

  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const set = <K extends keyof CandidateFilter>(key: K, value: CandidateFilter[K]) => setFilter((f) => ({ ...f, [key]: value }));
  // Kanban đã chia cột theo trạng thái nên không lọc trạng thái
  const list = filterCandidates(data.candidates, view === "kanban" ? { ...filter, status: "" } : filter);
  const sources = unique([...data.settings.sources, ...data.candidates.map((c) => c.source)]);
  const owners = unique([...data.settings.staff, ...data.candidates.map((c) => c.owner)]);

  const select = (key: "jobId" | "source" | "owner", label: string, options: [string, string][]) => (
    <Field label={label}>
      <select className={inputClass} value={filter[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="">Tất cả</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Field>
  );

  return (
    <>
      <TodoPanel candidates={data.candidates} />

      <Card>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Field label="Tìm (tên, SĐT, email)" className="col-span-2 sm:col-span-1">
            <input type="search" className={inputClass} value={filter.query} onChange={(e) => set("query", e.target.value)} placeholder="Nhập để tìm..." />
          </Field>
          {select("jobId", "Vị trí", data.jobs.map((j) => [j.id, j.title]))}
          {view === "table" && (
            <Field label="Trạng thái">
              <select className={inputClass} value={filter.status} onChange={(e) => set("status", e.target.value as CandidateFilter["status"])}>
                <option value={ACTIVE_FILTER}>Đang xử lý</option>
                <option value="">Tất cả</option>
                {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          {select("source", "Nguồn", sources.map((s) => [s, s]))}
          {select("owner", "Phụ trách", owners.map((s) => [s, s]))}
          <Field label="Nhận CV từ">
            <input type="date" className={inputClass} value={filter.from} onChange={(e) => set("from", e.target.value)} />
          </Field>
          <Field label="đến">
            <input type="date" className={inputClass} value={filter.to} onChange={(e) => set("to", e.target.value)} />
          </Field>
        </div>

        <div className="my-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">{list.length} ứng viên</span>
          <Button size="sm" onClick={() => setFilter(DEFAULT_FILTER)}>Xóa bộ lọc</Button>
          <span className="flex-1" />
          <div role="group" aria-label="Chế độ xem" className="flex gap-1">
            {(["table", "kanban"] as const).map((v) => (
              <Button key={v} size="sm" variant={view === v ? "primary" : "secondary"} aria-pressed={view === v} onClick={() => setView(v)}>
                {v === "table" ? "Bảng" : "Kanban"}
              </Button>
            ))}
          </div>
        </div>

        {!data.candidates.length ? (
          <p className="text-sm text-slate-500">
            Chưa có ứng viên nào. <Link className="font-medium text-blue-700 underline" href="/nhatuyendung/app/phan-tich-cv">Tải CV để phân tích</Link>{" "}
            hoặc <Link className="font-medium text-blue-700 underline" href="/nhatuyendung/app/cai-dat#du-lieu">nhập file Excel</Link>.
          </p>
        ) : view === "kanban" ? (
          <KanbanBoard candidates={list} />
        ) : list.length ? (
          <CandidateTable candidates={list} activities={data.activities} />
        ) : (
          <p className="text-sm text-slate-500">Không có ứng viên phù hợp bộ lọc. Thử chọn trạng thái “Tất cả” hoặc bấm Xóa bộ lọc.</p>
        )}
      </Card>
    </>
  );
}
