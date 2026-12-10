"use client";

import { useMemo, useState } from "react";
import { useOpenCandidate } from "@/components/recruiter/CandidateDrawer";
import { Button, Card, Field, inputClass } from "@/components/recruiter/ui";
import { addDays, formatWeekdayDate, toIsoDate } from "@/lib/recruiter/dates";
import { endMinutes, findConflicts, isLive, toMinutes, weekDays, weekStart } from "@/lib/recruiter/interviews";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";
import type { Interview } from "@/lib/recruiter/types";

const FIRST_HOUR = 7;
const LAST_HOUR = 20;
const SPAN = (LAST_HOUR - FIRST_HOUR) * 60;
const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);

const KIND_CLASS: Record<Interview["kind"], string> = {
  "HR": "border-blue-300 bg-blue-100 text-blue-900",
  "Chuyên môn": "border-emerald-300 bg-emerald-100 text-emerald-900",
  "Quản lý": "border-violet-300 bg-violet-100 text-violet-900",
  "Khác": "border-slate-300 bg-slate-100 text-slate-800",
};

const DAY_NAMES = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];

export default function InterviewCalendarPage() {
  const { data } = useRecruiterData();
  const openCandidate = useOpenCandidate();
  const today = toIsoDate(new Date());
  const [start, setStart] = useState(() => weekStart(today));
  const [person, setPerson] = useState("");
  const [jobId, setJobId] = useState("");

  const candidates = useMemo(() => new Map((data?.candidates ?? []).map((c) => [c.id, c])), [data]);
  const all = useMemo(() => (data?.interviews ?? []).filter((i) => isLive(i) && candidates.has(i.candidateId)), [data, candidates]);
  const people = useMemo(() => [...new Set(all.flatMap((i) => i.interviewers).map((n) => n.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")), [all]);
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const days = weekDays(start);
  const shown = all.filter(
    (i) =>
      days.includes(i.date) &&
      (!person || i.interviewers.some((n) => n.trim() === person)) &&
      (!jobId || candidates.get(i.candidateId)?.jobId === jobId),
  );
  // trùng giờ: xét trên toàn bộ vòng của tuần (không phụ thuộc bộ lọc) để không bỏ sót
  const conflicts = findConflicts(all.filter((i) => days.includes(i.date)));
  const conflicted = new Set(conflicts.flatMap((c) => [c.a.id, c.b.id]));
  const nameOf = (i: Interview) => candidates.get(i.candidateId)?.fullName ?? "";
  const label = (i: Interview) => `${i.time} ${nameOf(i)} · vòng ${i.round}`;

  return (
    <>
      <Card title="Lịch phỏng vấn">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setStart(addDays(start, -7))} aria-label="Tuần trước">← Tuần trước</Button>
            <Button size="sm" onClick={() => setStart(weekStart(today))}>Tuần này</Button>
            <Button size="sm" onClick={() => setStart(addDays(start, 7))} aria-label="Tuần sau">Tuần sau →</Button>
          </div>
          <span className="text-sm font-medium text-slate-800">{formatWeekdayDate(days[0])} – {formatWeekdayDate(days[6])}</span>
          <span className="flex-1" />
          <Field label="Người phỏng vấn">
            <select className={inputClass} value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="">Tất cả</option>
              {people.map((p) => <option key={p}>{p}</option>)}
            </select>
          </Field>
          <Field label="Vị trí">
            <select className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)}>
              <option value="">Tất cả</option>
              {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </Field>
        </div>

        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {(Object.keys(KIND_CLASS) as Interview["kind"][]).map((k) => (
            <span key={k} className={`rounded-full border px-2 py-0.5 ${KIND_CLASS[k]}`}>{k}</span>
          ))}
        </div>

        {!!conflicts.length && (
          <div role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            <b>⚠ Trùng giờ phỏng vấn trong tuần này:</b>
            <ul className="mt-1 list-disc pl-5">
              {conflicts.map((c) => (
                <li key={`${c.a.id}-${c.b.id}`}>
                  {c.person}: {formatWeekdayDate(c.a.date)} — {label(c.a)} và {label(c.b)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* màn hình rộng: lưới tuần 7h–20h */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <div className="grid min-w-[760px] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <div />
          {days.map((d, i) => (
            <div key={d} className={`border-l border-slate-200 p-2 text-center text-xs font-semibold ${d === today ? "bg-blue-50 text-blue-800" : "text-slate-700"}`}>
              {DAY_NAMES[i]}<br /><span className="font-normal">{d.split("-").reverse().slice(0, 2).join("/")}</span>
            </div>
          ))}
          <div className="relative" style={{ height: `${HOURS.length * 3.5}rem` }}>
            {HOURS.map((h, i) => <span key={h} className="absolute right-1 -translate-y-1/2 text-[10px] text-slate-500" style={{ top: `${(i / HOURS.length) * 100}%` }}>{h}:00</span>)}
          </div>
          {days.map((d) => (
            <div key={d} className="relative border-l border-slate-200" style={{ height: `${HOURS.length * 3.5}rem` }}>
              {HOURS.map((h, i) => <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: `${(i / HOURS.length) * 100}%` }} />)}
              {shown.filter((i) => i.date === d && toMinutes(i.time) != null).map((i) => {
                const from = Math.max(0, toMinutes(i.time)! - FIRST_HOUR * 60);
                const to = Math.min(SPAN, (endMinutes(i) ?? 0) - FIRST_HOUR * 60);
                if (to <= 0 || from >= SPAN) return null;
                return (
                  <button key={i.id} type="button" onClick={() => openCandidate(i.candidateId)}
                    title={`${label(i)} · ${i.interviewers.join(", ")}`}
                    className={`absolute inset-x-0.5 overflow-hidden rounded border px-1 text-left text-[11px] leading-tight ${KIND_CLASS[i.kind]} ${conflicted.has(i.id) ? "ring-2 ring-red-500" : ""}`}
                    style={{ top: `${(from / SPAN) * 100}%`, height: `${Math.max(((to - from) / SPAN) * 100, 3)}%` }}>
                    {conflicted.has(i.id) && "⚠ "}<b>{i.time}</b> {nameOf(i)}
                    <span className="block truncate opacity-80">{i.interviewers.join(", ")}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* điện thoại (và vòng chưa có giờ): danh sách theo ngày */}
      <div className="space-y-3 md:hidden">
        {days.map((d, idx) => {
          const items = shown.filter((i) => i.date === d).sort((a, b) => a.time.localeCompare(b.time));
          return (
            <section key={d} className="rounded-xl border border-slate-200 bg-white p-3">
              <h3 className={`text-sm font-semibold ${d === today ? "text-blue-800" : "text-slate-900"}`}>{DAY_NAMES[idx]} {d.split("-").reverse().slice(0, 2).join("/")}</h3>
              {!items.length && <p className="text-xs text-slate-500">Không có lịch</p>}
              <ul className="mt-1 space-y-1">
                {items.map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => openCandidate(i.candidateId)} className={`w-full rounded border px-2 py-1 text-left text-sm ${KIND_CLASS[i.kind]} ${conflicted.has(i.id) ? "ring-2 ring-red-500" : ""}`}>
                      {conflicted.has(i.id) && "⚠ "}<b>{i.time || "chưa có giờ"}</b> {nameOf(i)} · vòng {i.round} ({i.kind})
                      <span className="block text-xs opacity-80">{[i.interviewers.join(", "), i.place].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {shown.some((i) => toMinutes(i.time) == null) && (
        <Card title="Chưa có giờ cụ thể">
          <ul className="space-y-1 text-sm">
            {shown.filter((i) => toMinutes(i.time) == null).map((i) => (
              <li key={i.id}>
                {formatWeekdayDate(i.date)} —{" "}
                <button type="button" className="text-blue-700 underline" onClick={() => openCandidate(i.candidateId)}>{nameOf(i)}</button> · vòng {i.round}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!shown.length && <p className="text-sm text-slate-500">Tuần này chưa có lịch phỏng vấn. Thêm vòng trong hồ sơ ứng viên, mục “Phỏng vấn”.</p>}
    </>
  );
}
