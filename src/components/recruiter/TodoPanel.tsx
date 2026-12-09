"use client";

import { useState } from "react";
import { buildTodo } from "@/lib/recruiter/candidateViews";
import { toIsoDate } from "@/lib/recruiter/dates";
import type { Candidate } from "@/lib/recruiter/types";
import { useOpenCandidate } from "./CandidateDrawer";

const PREVIEW = 8;

/** "Việc cần làm": lịch PV, offer quá hạn, CV tồn, sắp nhận việc, hồ sơ bị bỏ quên. */
export default function TodoPanel({ candidates }: { candidates: Candidate[] }) {
  const openCandidate = useOpenCandidate();
  const [expanded, setExpanded] = useState("");
  const groups = buildTodo(candidates, toIsoDate(new Date()));

  return (
    <section aria-label="Việc cần làm" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {groups.map((group) => {
        const shown = expanded === group.key ? group.items : group.items.slice(0, PREVIEW);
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
              {shown.map(({ candidate, detail }) => (
                <li key={candidate.id}>
                  <button type="button" onClick={() => openCandidate(candidate.id)} className="w-full break-words py-0.5 text-left text-sm text-blue-700 hover:underline">
                    {candidate.fullName} · {detail}
                  </button>
                </li>
              ))}
            </ul>
            {group.items.length > PREVIEW && (
              <button type="button" className="text-xs text-slate-500 underline" onClick={() => setExpanded(expanded === group.key ? "" : group.key)}>
                {expanded === group.key ? "Thu gọn" : `+${group.items.length - PREVIEW} nữa`}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
