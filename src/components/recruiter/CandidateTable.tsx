"use client";

import { useState } from "react";
import { daysInStatus, groupByCandidate } from "@/lib/recruiter/candidateViews";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import type { Activity, Candidate } from "@/lib/recruiter/types";
import { GradeBadge, StatusBadge } from "./badges";
import { useOpenCandidate } from "./CandidateDrawer";
import { Button } from "./ui";

const PAGE_SIZE = 100;
const HEADERS = ["Họ tên", "Vị trí", "Nguồn", "Điểm", "Trạng thái", "Ở bước này", "Nhận CV", "Lịch PV", "Phụ trách"];

/** Bảng trên màn hình rộng, danh sách thẻ trên điện thoại. */
export type Selection = { ids: Set<string>; toggle: (id: string) => void };

export default function CandidateTable({ candidates, activities, selection }: { candidates: Candidate[]; activities: Activity[]; selection?: Selection }) {
  const openCandidate = useOpenCandidate();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const history = groupByCandidate(activities);
  const today = toIsoDate(new Date());
  const shown = candidates.slice(0, limit);
  const since = (c: Candidate) => {
    const days = daysInStatus(c, history.get(c.id) ?? [], today);
    return days == null ? "" : `${days} ngày`;
  };

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              {selection && <th className="w-8 p-2"><span className="sr-only">Chọn</span></th>}
              {HEADERS.map((h) => <th key={h} className="p-2 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              // bấm cả dòng để mở; bàn phím dùng nút ở cột họ tên
              <tr key={c.id} onClick={() => openCandidate(c.id)} className="cursor-pointer border-b border-slate-100 align-top hover:bg-blue-50/50">
                {selection && (
                  <td className="p-2" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Chọn ${c.fullName}`} checked={selection.ids.has(c.id)} onChange={() => selection.toggle(c.id)} />
                  </td>
                )}
                <td className="p-2">
                  <button type="button" className="text-left font-medium text-slate-900 hover:underline">{c.fullName}</button>
                  <div className="text-xs text-slate-500">{c.phone}</div>
                </td>
                <td className="p-2">{c.jobTitle}</td>
                <td className="p-2">{c.source}</td>
                <td className="p-2"><GradeBadge grade={c.aiGrade} score={c.aiScore} /></td>
                <td className="p-2"><StatusBadge status={c.status} /></td>
                <td className="whitespace-nowrap p-2 text-xs">{since(c)}</td>
                <td className="p-2">{formatDate(c.receivedDate)}</td>
                <td className="p-2">{c.interviewDate && `${formatDate(c.interviewDate)} ${c.interviewTime}`}</td>
                <td className="p-2">{c.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {shown.map((c) => (
          <li key={c.id} className="flex items-start gap-2">
            {selection && (
              <input type="checkbox" className="mt-4" aria-label={`Chọn ${c.fullName}`} checked={selection.ids.has(c.id)} onChange={() => selection.toggle(c.id)} />
            )}
            <button type="button" onClick={() => openCandidate(c.id)} className="w-full rounded-lg border border-slate-200 p-3 text-left">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words text-sm font-medium text-slate-900">{c.fullName}</span>
                <StatusBadge status={c.status} />
              </span>
              <span className="mt-1 block text-xs text-slate-500">{[c.jobTitle, c.phone, since(c)].filter(Boolean).join(" · ")}</span>
            </button>
          </li>
        ))}
      </ul>

      {candidates.length > shown.length && (
        <Button className="mt-3" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Xem thêm ({candidates.length - shown.length})
        </Button>
      )}
    </>
  );
}
