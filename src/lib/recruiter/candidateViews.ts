/** Hàm thuần cho trang Ứng viên: lọc danh sách, "Việc cần làm", số ngày ở bước hiện tại. */
import { liveActivities, probationEndOf } from "./candidates";
import { DEFAULT_PROBATION_DAYS, isActiveStatus } from "./constants";
import { addDays, daysBetween, formatDate } from "./dates";
import { normalizePhone } from "./pii";
import type { Activity, Candidate, Status } from "./types";

export const ACTIVE_FILTER = "active";
/** Đã nhận việc, chưa có kết quả thử việc. */
export const PROBATION_FILTER = "probation";

export type CandidateFilter = {
  query: string;
  jobId: string;
  /** ACTIVE_FILTER = đang xử lý; "" = tất cả; còn lại là một trạng thái. */
  status: Status | typeof ACTIVE_FILTER | typeof PROBATION_FILTER | "";
  source: string;
  owner: string;
  from: string;
  to: string;
};

export const DEFAULT_FILTER: CandidateFilter = {
  query: "",
  jobId: "",
  status: ACTIVE_FILTER,
  source: "",
  owner: "",
  from: "",
  to: "",
};

/** Lọc và xếp theo lần cập nhật mới nhất. */
export function filterCandidates(candidates: Candidate[], filter: CandidateFilter): Candidate[] {
  const query = filter.query.trim().toLowerCase();
  const digits = /^[\d\s.+()-]+$/.test(query) ? normalizePhone(query) : "";
  return candidates
    .filter(
      (c) =>
        (!filter.jobId || c.jobId === filter.jobId) &&
        (!filter.source || c.source === filter.source) &&
        (!filter.owner || c.owner === filter.owner) &&
        (!filter.from || c.receivedDate >= filter.from) &&
        (!filter.to || c.receivedDate <= filter.to) &&
        (filter.status === ACTIVE_FILTER
          ? isActiveStatus(c.status)
          : filter.status === PROBATION_FILTER
            ? c.status === "Đã nhận việc"
            : !filter.status || c.status === filter.status) &&
        (!query ||
          [c.fullName, c.phone, c.email, c.id, c.skills].join(" ").toLowerCase().includes(query) ||
          (!!digits && normalizePhone(c.phone).includes(digits))),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export type TodoGroup = { key: string; title: string; items: { candidate: Candidate; detail: string }[] };

export function buildTodo(candidates: Candidate[], today: string, probationDays = DEFAULT_PROBATION_DAYS): TodoGroup[] {
  const tomorrow = addDays(today, 1);
  const group = (
    key: string,
    title: string,
    match: (c: Candidate) => boolean,
    detail: (c: Candidate) => string,
    order: (c: Candidate) => string,
  ): TodoGroup => ({
    key,
    title,
    items: candidates
      .filter((c) => !c.hidden && match(c))
      .sort((a, b) => order(a).localeCompare(order(b)))
      .map((candidate) => ({ candidate, detail: detail(candidate) })),
  });

  return [
    group(
      "interview",
      "Phỏng vấn hôm nay / mai",
      (c) => c.status === "Hẹn PV" && (c.interviewDate === today || c.interviewDate === tomorrow),
      (c) => `${c.interviewDate === today ? "Hôm nay" : "Mai"} ${c.interviewTime}`.trim(),
      (c) => c.interviewDate + c.interviewTime,
    ),
    group(
      "offer",
      "Offer đến / quá hạn phản hồi",
      (c) => c.status === "Gửi offer" && !!c.offerDeadline && c.offerDeadline <= today,
      (c) => `hạn ${formatDate(c.offerDeadline)}`,
      (c) => c.offerDeadline,
    ),
    group(
      "stale",
      "CV mới tồn từ 2 ngày",
      (c) => c.status === "Mới" && !!c.receivedDate && c.receivedDate <= addDays(today, -2),
      (c) => `nhận ${formatDate(c.receivedDate)}`,
      (c) => c.receivedDate,
    ),
    group(
      "starting",
      "Sắp nhận việc (7 ngày)",
      (c) => c.status === "Nhận offer" && c.startDate >= today && c.startDate <= addDays(today, 7),
      (c) => formatDate(c.startDate),
      (c) => c.startDate,
    ),
    group(
      "probationEnding",
      "Sắp hết thử việc (7 ngày tới)",
      (c) => c.status === "Đã nhận việc" && !!probationEndOf(c, probationDays) && probationEndOf(c, probationDays) >= today && probationEndOf(c, probationDays) <= addDays(today, 7),
      (c) => `hết ${formatDate(probationEndOf(c, probationDays))}`,
      (c) => probationEndOf(c, probationDays),
    ),
    group(
      "probationOverdue",
      "Đã hết thử việc chưa có kết quả",
      (c) => c.status === "Đã nhận việc" && !!probationEndOf(c, probationDays) && probationEndOf(c, probationDays) < today,
      (c) => `hết ${formatDate(probationEndOf(c, probationDays))}`,
      (c) => probationEndOf(c, probationDays),
    ),
    group(
      "idle",
      "Không cập nhật từ 7 ngày",
      (c) => isActiveStatus(c.status) && c.status !== "Mới" && !!c.updatedAt && c.updatedAt.slice(0, 10) <= addDays(today, -7),
      (c) => c.status,
      (c) => c.updatedAt,
    ),
  ];
}

/** Số ngày ứng viên đã ở trạng thái hiện tại. history phải sắp theo thời gian. */
export function daysInStatus(candidate: Candidate, history: Activity[], today: string): number | null {
  let since = candidate.receivedDate;
  for (const a of history) if (a.toStatus === candidate.status) since = a.at.slice(0, 10);
  const days = daysBetween(since, today);
  return days == null ? null : Math.max(0, Math.round(days));
}

export function groupByCandidate(activities: Activity[]): Map<string, Activity[]> {
  const map = new Map<string, Activity[]>();
  for (const a of liveActivities(activities)) {
    const list = map.get(a.candidateId);
    if (list) list.push(a);
    else map.set(a.candidateId, [a]);
  }
  return map;
}

/** Chỉ cho mở link http/https, chặn "javascript:" và các giao thức khác. */
export function safeLink(url: string): string {
  const value = url.trim();
  return /^https?:\/\//i.test(value) ? value : "";
}
