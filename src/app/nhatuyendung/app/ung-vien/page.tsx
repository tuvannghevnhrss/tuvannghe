"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import BulkActions from "@/components/recruiter/BulkActions";
import CandidateTable from "@/components/recruiter/CandidateTable";
import { DateInput } from "@/components/recruiter/DateInput";
import KanbanBoard from "@/components/recruiter/KanbanBoard";
import TodoPanel from "@/components/recruiter/TodoPanel";
import { Button, Card, Field, inputClass } from "@/components/recruiter/ui";
import { ACTIVE_FILTER, buildTodo, DEFAULT_FILTER, filterCandidates, PROBATION_FILTER, type CandidateFilter } from "@/lib/recruiter/candidateViews";
import { ALL_STATUSES } from "@/lib/recruiter/constants";
import { toIsoDate } from "@/lib/recruiter/dates";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

function Candidates() {
  const todoKey = useSearchParams().get("todo");
  const { data } = useRecruiterData();
  const [view, setView] = useState<"table" | "kanban">("table");
  const [filter, setFilter] = useState<CandidateFilter>(DEFAULT_FILTER);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const set = <K extends keyof CandidateFilter>(key: K, value: CandidateFilter[K]) => setFilter((f) => ({ ...f, [key]: value }));
  // Kanban đã chia cột theo trạng thái nên không lọc trạng thái
  // mở từ "+N nữa" của một ô Việc cần làm: hiện đúng nhóm đó, bỏ qua bộ lọc
  const todo = todoKey ? buildTodo(data.candidates, toIsoDate(new Date()), data.settings.probationDays).find((g) => g.key === todoKey) : undefined;
  const list = todo
    ? todo.items.map((i) => i.candidate)
    : filterCandidates(data.candidates, view === "kanban" ? { ...filter, status: "" } : filter);
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // chỉ tính các hồ sơ còn tồn tại (có thể đã bị ẩn từ nơi khác)
  const chosen = data.candidates.filter((c) => selected.has(c.id));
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
      <TodoPanel candidates={data.candidates} tasks={data.tasks} user={data.settings.currentUserName} probationDays={data.settings.probationDays} />

      <Card>
        {todo ? (
          <p className="flex flex-wrap items-center gap-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-900">
            <span className="min-w-0 flex-1">
              Đang xem việc cần làm: <b>{todo.title}</b> ({todo.items.length})
            </span>
            <Link href="/nhatuyendung/app/ung-vien" className="rounded-lg border border-orange-300 bg-white px-3 py-1 font-medium">
              Bỏ lọc
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Field label="Tìm (tên, SĐT, email)" className="col-span-2 sm:col-span-1">
              <input type="search" className={inputClass} value={filter.query} onChange={(e) => set("query", e.target.value)} placeholder="Nhập để tìm..." />
            </Field>
            {select("jobId", "Vị trí", data.jobs.map((j) => [j.id, j.title]))}
            {view === "table" && (
              <Field label="Trạng thái">
                <select className={inputClass} value={filter.status} onChange={(e) => set("status", e.target.value as CandidateFilter["status"])}>
                  <option value={ACTIVE_FILTER}>Đang xử lý</option>
                  <option value={PROBATION_FILTER}>Đang thử việc</option>
                  <option value="">Tất cả</option>
                  {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
            )}
            {select("source", "Nguồn", sources.map((s) => [s, s]))}
            {select("owner", "Phụ trách", owners.map((s) => [s, s]))}
            <Field label="Nhận CV từ">
              <DateInput value={filter.from} onChange={(v) => set("from", v)} />
            </Field>
            <Field label="đến">
              <DateInput value={filter.to} onChange={(v) => set("to", v)} />
            </Field>
          </div>
        )}

        <div className="my-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">{list.length} ứng viên</span>
          {view === "table" && !!list.length && (
            <Button size="sm" onClick={() => setSelected(new Set(list.map((c) => c.id)))}>Chọn tất cả {list.length} ứng viên đang lọc</Button>
          )}
          {!todo && <Button size="sm" onClick={() => setFilter(DEFAULT_FILTER)}>Xóa bộ lọc</Button>}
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
          <CandidateTable candidates={list} activities={data.activities} selection={{ ids: selected, toggle }} />
        ) : (
          <p className="text-sm text-slate-500">Không có ứng viên phù hợp bộ lọc. Thử chọn trạng thái “Tất cả” hoặc bấm Xóa bộ lọc.</p>
        )}
      </Card>
      <BulkActions chosen={chosen} data={data} onClear={() => setSelected(new Set())} />
    </>
  );
}

export default function CandidatesPage() {
  return (
    <Suspense fallback={null}>
      <Candidates />
    </Suspense>
  );
}
