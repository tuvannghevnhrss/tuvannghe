"use client";

import Link from "next/link";
import { buildTodo } from "@/lib/recruiter/candidateViews";
import { toIsoDate } from "@/lib/recruiter/dates";
import type { Candidate, Task } from "@/lib/recruiter/types";
import { useOpenCandidate } from "./CandidateDrawer";
import { TaskBox } from "./TasksCard";

/** Mỗi ô chỉ hiện số dòng này; còn lại mở sang danh sách Ứng viên đã lọc sẵn. */
export const TODO_MAX_ROWS = 5;

export const todoListHref = (key: string) => `/nhatuyendung/app/ung-vien?todo=${encodeURIComponent(key)}`;

/** "Việc cần làm": lịch PV, offer quá hạn, CV tồn, sắp nhận việc, hồ sơ bị bỏ quên. */
export default function TodoPanel({ candidates, tasks, user = "", probationDays }: { candidates: Candidate[]; tasks?: Task[]; user?: string; probationDays?: number }) {
  const openCandidate = useOpenCandidate();
  const groups = buildTodo(candidates, toIsoDate(new Date()), probationDays);

  return (
    <section aria-label="Việc cần làm" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {tasks && <TaskBox tasks={tasks} user={user} candidates={candidates} />}
      {groups.map((group) => {
        const more = group.items.length - TODO_MAX_ROWS;
        return (
          <div key={group.key} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
            <h3 className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-900">
              {group.title}
              <span className={`rounded-full px-2 ${group.items.length ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-500"}`}>
                {group.items.length}
              </span>
            </h3>
            {!group.items.length && <p className="mt-1 text-xs text-slate-500">Không có</p>}
            <ul className="mt-1">
              {group.items.slice(0, TODO_MAX_ROWS).map(({ candidate, detail }) => (
                <li key={candidate.id} className="min-w-0">
                  {/* tên cắt bằng dấu ba chấm; thông tin phụ nằm dòng riêng nên không bị ngắt giữa chừng */}
                  <button
                    type="button"
                    title={candidate.fullName}
                    onClick={() => openCandidate(candidate.id)}
                    className="block w-full min-w-0 py-1 text-left hover:underline"
                  >
                    <span className="block truncate text-sm font-medium text-blue-700">{candidate.fullName}</span>
                    <span className="block truncate text-xs text-slate-500">{detail}</span>
                  </button>
                </li>
              ))}
            </ul>
            {more > 0 && (
              <Link href={todoListHref(group.key)} className="mt-1 inline-block text-xs text-slate-600 underline hover:text-blue-700">
                +{more} nữa
              </Link>
            )}
          </div>
        );
      })}
    </section>
  );
}
