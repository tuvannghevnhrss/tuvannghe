import type { AiGrade, Status } from "@/lib/recruiter/types";

export const GRADE_CLASS: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800",
  B: "bg-amber-100 text-amber-900",
  C: "bg-red-100 text-red-800",
};

// PV = xanh dương, offer = cam, nhận việc = xanh lá, loại/từ chối = đỏ, pool = tím
const STATUS_CLASS: Record<Status, string> = {
  "Mới": "bg-slate-100 text-slate-700",
  "Đạt sàng lọc": "bg-slate-100 text-slate-700",
  "Đã liên hệ": "bg-slate-100 text-slate-700",
  "Hẹn PV": "bg-blue-100 text-blue-800",
  "Đã PV": "bg-blue-100 text-blue-800",
  "Gửi offer": "bg-orange-100 text-orange-800",
  "Nhận offer": "bg-orange-100 text-orange-800",
  "Đã nhận việc": "bg-emerald-100 text-emerald-800",
  "Qua thử việc": "bg-emerald-200 text-emerald-900",
  "Loại": "bg-red-100 text-red-800",
  "Lưu pool": "bg-violet-100 text-violet-800",
  "Từ chối offer": "bg-red-100 text-red-800",
  "Không nhận việc": "bg-red-100 text-red-800",
  "Không qua thử việc": "bg-red-100 text-red-800",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${STATUS_CLASS[status]}`}>{status}</span>;
}

export function GradeBadge({ grade, score }: { grade: AiGrade; score: number | null }) {
  if (!grade && score == null) return <span className="text-slate-400">—</span>;
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${GRADE_CLASS[grade] ?? "bg-slate-100 text-slate-700"}`}>
      {[grade, score].filter((x) => x !== "" && x != null).join(" · ")}
    </span>
  );
}
