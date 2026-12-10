"use client";

/** "Kết quả liên hệ" trong ngăn chi tiết: ghi nhanh kết quả gọi, tạo việc gọi lại, gợi ý loại khi không liên lạc được. */
import { useState } from "react";
import { isTerminal } from "@/lib/recruiter/constants";
import { toIsoDate } from "@/lib/recruiter/dates";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import {
  callbackDates,
  CONTACT_RESULTS,
  contactContent,
  filterTasks,
  NEEDS_CALLBACK,
  NO_ANSWER_LIMIT,
  noAnswerStreak,
  UNREACHABLE_REASON,
  type ContactResult,
} from "@/lib/recruiter/tasks";
import type { Candidate, Dataset } from "@/lib/recruiter/types";
import { DateInput } from "./DateInput";
import { Button, Field, inputClass, useToast } from "./ui";

export default function ContactBlock({ candidate, data }: { candidate: Candidate; data: Dataset }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const me = data.settings.currentUserName;
  const today = toIsoDate(new Date());
  const [pick, setPick] = useState<ContactResult | null>(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const streak = noAnswerStreak(data.activities.filter((a) => a.candidateId === candidate.id));
  const openTasks = filterTasks(data.tasks).filter((t) => t.candidateId === candidate.id);

  async function record(result: ContactResult, due = "") {
    setBusy(true);
    try {
      await store.addActivity({ candidateId: candidate.id, type: "contact", content: contactContent(result, note) });
      // lần liên hệ mới thay cho việc gọi lại đang chờ
      // đọc lại từ kho (không dùng bản đang hiển thị, có thể chưa kịp cập nhật)
      const pending = (await store.list("tasks")).filter((t) => !t.done && t.candidateId === candidate.id && t.title.startsWith("Gọi lại"));
      for (const t of pending) await store.upsert("tasks", { id: t.id, done: true });
      if (due) {
        await store.upsert("tasks", { candidateId: candidate.id, title: `Gọi lại ${candidate.fullName}`, dueDate: due, assignee: me, createdBy: me });
      }
      toast(due ? `Đã ghi “${result}” và hẹn gọi lại` : `Đã ghi “${result}”`);
      setPick(null);
      setDate("");
      setNote("");
    } catch {
      toast("Không ghi được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function markUnreachable() {
    setBusy(true);
    try {
      const pending = (await store.list("tasks")).filter((t) => !t.done && t.candidateId === candidate.id);
      for (const t of pending) await store.upsert("tasks", { id: t.id, done: true });
      await store.upsert("candidates", { id: candidate.id, status: "Loại" }, { note: UNREACHABLE_REASON });
      toast("Đã chuyển sang Loại — không liên lạc được");
    } catch {
      toast("Không cập nhật được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  const choose = (result: ContactResult) => {
    if (NEEDS_CALLBACK.includes(result)) {
      setPick(result);
      setDate(callbackDates(today)[0].date);
    } else void record(result);
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <h3 className="text-xs font-semibold text-slate-600">Kết quả liên hệ</h3>
      <div className="flex flex-wrap gap-2">
        {CONTACT_RESULTS.map((r) => (
          <Button key={r} size="sm" disabled={busy} variant={pick === r ? "primary" : "secondary"} onClick={() => choose(r)}>{r}</Button>
        ))}
      </div>

      {pick && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
          <p className="text-xs text-slate-600">Hẹn gọi lại khi nào?</p>
          <div className="flex flex-wrap gap-2">
            {callbackDates(today).map((d) => (
              <Button key={d.label} size="sm" variant={date === d.date ? "primary" : "secondary"} onClick={() => setDate(d.date)}>{d.label}</Button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Ngày gọi lại"><DateInput value={date} onChange={setDate} /></Field>
            <Field label="Ghi chú (tùy chọn)"><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" size="sm" disabled={busy || !date} onClick={() => record(pick, date)}>Lưu &amp; tạo việc</Button>
            <Button size="sm" onClick={() => setPick(null)}>Hủy</Button>
          </div>
        </div>
      )}

      {streak > 0 && <p className="text-xs text-slate-600">Không nghe máy liên tiếp: <b>{streak}</b> lần</p>}
      {streak >= NO_ANSWER_LIMIT && !isTerminal(candidate.status) && (
        <p role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="min-w-0 flex-1">Đã {streak} lần không nghe máy. Nên chuyển hồ sơ sang “Loại”.</span>
          <Button size="sm" disabled={busy} onClick={markUnreachable}>Loại – Không liên lạc được</Button>
        </p>
      )}
      {!!openTasks.length && (
        <ul className="text-xs text-slate-600">
          {openTasks.map((t) => (
            <li key={t.id}>▸ {t.title}{t.dueDate && ` — hạn ${t.dueDate.split("-").reverse().join("/")}`}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
