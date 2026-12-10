"use client";

/** Việc cần làm: ô "hôm nay / quá hạn" trong TodoPanel, và thẻ tạo việc + danh sách theo người ở trang Tổng quan. */
import { useState } from "react";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import { dueTasks, filterTasks } from "@/lib/recruiter/tasks";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, Task } from "@/lib/recruiter/types";
import { useOpenCandidate } from "./CandidateDrawer";
import { DateInput, TimeInput } from "./DateInput";
import { Button, Card, Field, inputClass, useToast } from "./ui";

const BOX_MAX_ROWS = 6;

function useCompleteTask() {
  const store = useRecruiterStore();
  const toast = useToast();
  return (task: Task, done: boolean) =>
    store.upsert("tasks", { id: task.id, done }).catch(() => toast("Không cập nhật được việc này"));
}

function TaskRow({ task, candidates, compact }: { task: Task; candidates: Candidate[]; compact?: boolean }) {
  const complete = useCompleteTask();
  const openCandidate = useOpenCandidate();
  const who = candidates.find((c) => c.id === task.candidateId);
  const today = toIsoDate(new Date());
  const late = !task.done && !!task.dueDate && task.dueDate < today;
  return (
    <li className="flex items-start gap-2 py-1">
      <input type="checkbox" className="mt-1" aria-label={`Hoàn thành: ${task.title}`} checked={task.done} onChange={(e) => void complete(task, e.target.checked)} />
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${task.done ? "text-slate-400 line-through" : "text-slate-900"} ${compact ? "truncate" : ""}`}>{task.title}</span>
        <span className="block truncate text-xs text-slate-500">
          {late && <b className="text-red-700">Quá hạn · </b>}
          {task.dueDate ? `${formatDate(task.dueDate)}${task.dueTime ? ` ${task.dueTime}` : ""}` : "Không có hạn"}
          {!compact && task.assignee && ` · ${task.assignee}`}
          {who && (
            <>
              {" · "}
              <button type="button" className="text-blue-700 hover:underline" onClick={() => openCandidate(who.id)}>{who.fullName}</button>
            </>
          )}
        </span>
      </span>
    </li>
  );
}

/** Ô trong TodoPanel: việc của "Tôi là" đến hạn hôm nay hoặc quá hạn. */
export function TaskBox({ tasks, user, candidates }: { tasks: Task[]; user: string; candidates: Candidate[] }) {
  const { overdue, today } = dueTasks(tasks, user, toIsoDate(new Date()));
  const list = [...overdue, ...today];
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
      <h3 className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-900">
        Việc hôm nay / quá hạn
        <span className={`rounded-full px-2 ${list.length ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-500"}`}>{list.length}</span>
      </h3>
      {!user && <p className="mt-1 text-xs text-slate-500">Chọn “Tôi là” ở Cài đặt để thấy việc của bạn.</p>}
      {!!user && !list.length && <p className="mt-1 text-xs text-slate-500">Không có</p>}
      <ul className="mt-1">
        {list.slice(0, BOX_MAX_ROWS).map((t) => <TaskRow key={t.id} task={t} candidates={candidates} compact />)}
      </ul>
      {list.length > BOX_MAX_ROWS && <p className="text-xs text-slate-500">+{list.length - BOX_MAX_ROWS} việc nữa (xem ở thẻ “Việc cần làm” bên dưới)</p>}
    </div>
  );
}

/** Tạo việc tự do (có hoặc không gắn ứng viên) và xem việc chưa xong theo người. */
export default function TasksCard({ tasks, candidates, staff, user }: { tasks: Task[]; candidates: Candidate[]; staff: string[]; user: string }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [assignee, setAssignee] = useState(user);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);

  const people = [...new Set([user, ...staff, ...tasks.map((t) => t.assignee)].filter(Boolean))];
  const list = filterTasks(tasks, { assignee: filter });
  const options = [...candidates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 300);

  async function add() {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await store.upsert("tasks", { title: title.trim(), candidateId, dueDate, dueTime, assignee: assignee || user });
      setTitle("");
      setCandidateId("");
      setDueDate("");
      setDueTime("");
      toast("Đã thêm việc");
    } catch {
      toast("Không thêm được việc. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Việc cần làm của nhóm">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Field label="Nội dung việc" className="sm:col-span-2">
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void add()} placeholder="vd: Gửi bảng lương cho chị Lan" />
        </Field>
        <Field label="Ứng viên (tùy chọn)">
          <select className={inputClass} value={candidateId} onChange={(e) => setCandidateId(e.target.value)}>
            <option value="">— không gắn —</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
          </select>
        </Field>
        <Field label="Hạn"><DateInput value={dueDate} onChange={setDueDate} /></Field>
        <Field label="Giờ"><TimeInput value={dueTime} onChange={setDueTime} /></Field>
        <Field label="Người thực hiện">
          <input className={inputClass} list="task-people" value={assignee} onChange={(e) => setAssignee(e.target.value)} />
          <datalist id="task-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Button variant="primary" onClick={add} disabled={busy || !title.trim()}>Thêm việc</Button>
        <span className="flex-1" />
        <Field label="Xem việc của">
          <select className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Mọi người</option>
            {people.map((p) => <option key={p}>{p}</option>)}
          </select>
        </Field>
      </div>
      {list.length ? (
        <ul className="mt-2 divide-y divide-slate-100">
          {list.map((t) => <TaskRow key={t.id} task={t} candidates={candidates} />)}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Chưa có việc nào đang chờ.</p>
      )}
    </Card>
  );
}
