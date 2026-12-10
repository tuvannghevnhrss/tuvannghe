/**
 * Đồng ý xử lý dữ liệu, thời hạn lưu hồ sơ và ẩn danh hóa (hàm thuần).
 * Mọi tính toán theo "người" (personKey), kể cả hồ sơ đã bị ẩn khỏi danh sách: dữ liệu cá nhân vẫn còn trong máy.
 */
import { addDays, parseDate, toIsoDate } from "./dates";
import { personKeyOf } from "./people";
import type { Activity, Candidate, Dataset, Interview, Task } from "./types";

export const ANON_PREFIX = "Ứng viên ẩn danh #";

/** Cộng tháng theo lịch (31/01 + 1 tháng = 28/02). */
export function addMonths(iso: string, months: number): string {
  const d = parseDate(iso);
  if (!d) return "";
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toIsoDate(d);
}

export const isAnonymized = (c: Pick<Candidate, "anonymizedAt">) => !!c.anonymizedAt;

/** Nhãn ẩn danh ổn định theo mã hồ sơ: "Ứng viên ẩn danh #AB12". */
export const anonLabel = (id: string) => `${ANON_PREFIX}${id.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase().padStart(4, "0")}`;

export type PersonRetention = {
  key: string;
  name: string;
  candidates: Candidate[];
  /** Ngày hoạt động gần nhất của người này (YYYY-MM-DD). */
  lastActivity: string;
  /** Ngày hết hạn lưu: hoạt động cuối + số tháng quy định, hoặc ngày gia hạn nếu muộn hơn. */
  expiresOn: string;
  refused: boolean;
  /** Mọi hồ sơ của người này đều đã ẩn danh. */
  anonymized: boolean;
  /** Chỉ còn các hồ sơ đã ẩn khỏi danh sách. */
  hiddenOnly: boolean;
};

export function groupPersons(data: Pick<Dataset, "candidates" | "activities">, months: number): PersonRetention[] {
  const lastAt = new Map<string, string>();
  for (const a of data.activities) if (a.at > (lastAt.get(a.candidateId) ?? "")) lastAt.set(a.candidateId, a.at);

  const groups = new Map<string, Candidate[]>();
  for (const c of data.candidates) {
    const key = c.personKey || personKeyOf(c);
    const list = groups.get(key);
    if (list) list.push(c);
    else groups.set(key, [c]);
  }

  return [...groups].map(([key, candidates]) => {
    const live = candidates.filter((c) => !isAnonymized(c));
    const stamps = candidates.flatMap((c) => [c.updatedAt, lastAt.get(c.id) ?? ""]).filter(Boolean).sort();
    const lastActivity = (stamps.at(-1) ?? "").slice(0, 10);
    const extended = candidates.map((c) => c.retentionUntil).filter(Boolean).sort().at(-1) ?? "";
    const byPolicy = lastActivity ? addMonths(lastActivity, months) : "";
    return {
      key,
      name: candidates.find((c) => c.fullName.trim())?.fullName ?? "",
      candidates,
      lastActivity,
      expiresOn: extended > byPolicy ? extended : byPolicy,
      refused: live.some((c) => c.consentStatus === "Từ chối"),
      anonymized: !live.length,
      hiddenOnly: live.length > 0 && live.every((c) => c.hidden),
    };
  });
}

/** Người cần xử lý: quá thời hạn lưu, hoặc đã từ chối cho xử lý dữ liệu. Chưa ẩn danh. Sớm hết hạn lên trước. */
export function overduePersons(data: Pick<Dataset, "candidates" | "activities">, months: number, today: string): PersonRetention[] {
  return groupPersons(data, months)
    .filter((p) => !p.anonymized && (p.refused || (!!p.expiresOn && p.expiresOn < today)))
    .sort((a, b) => Number(b.refused) - Number(a.refused) || a.expiresOn.localeCompare(b.expiresOn));
}

/* ------------------------------ Ẩn danh hóa ------------------------------ */

/**
 * Xóa mọi thông tin nhận ra người (họ tên, SĐT, email, link/tên file CV, ghi chú tự do, nội dung AI viết từ CV, khóa người).
 * GIỮ vị trí, nguồn, người phụ trách, trạng thái, ngày, điểm, lý do loại và mức lương để báo cáo không đổi số liệu.
 */
export function anonymizeCandidate(c: Candidate, anonKey: string, stamp: string): Candidate {
  const { extra: _extra, ...rest } = c;
  return {
    ...rest,
    fullName: anonLabel(c.id),
    phone: "",
    email: "",
    cvLink: "",
    cvFileName: "",
    personKey: anonKey,
    recentCompany: "",
    aiSummary: "",
    strengths: "",
    toClarify: "",
    requirementCheck: "",
    interviewQuestions: "",
    hrNote: "",
    note: "",
    interviewResult: "",
    probationNote: "",
    consentNote: "",
    anonymizedAt: stamp,
    updatedAt: stamp,
  };
}

/** Bỏ nội dung dòng nhật ký (có thể chứa tên, nội dung tin nhắn…) nhưng giữ thời điểm, loại và chuyển trạng thái. */
export const redactActivity = (a: Activity): Activity => ({ ...a, content: "", redacted: true });

/** Bỏ câu trả lời / nhận xét phỏng vấn; giữ điểm số, kết luận và lịch. */
export function anonymizeInterview(i: Interview, stamp: string): Interview {
  const { extra: _extra, ...rest } = i;
  return { ...rest, comment: "", scores: i.scores.map((s) => ({ ...s, note: "" })), updatedAt: stamp };
}

export function anonymizeTask(t: Task, stamp: string): Task {
  const { extra: _extra, ...rest } = t;
  return { ...rest, title: "Việc của hồ sơ ẩn danh", updatedAt: stamp };
}

export const ANON_REASONS = {
  expired: "hết thời hạn lưu",
  refused: "ứng viên không đồng ý",
  requested: "theo yêu cầu của ứng viên",
} as const;
export type AnonReason = keyof typeof ANON_REASONS;

export function retentionLabel(until: string) {
  return until ? until.split("-").reverse().join("/") : "";
}

export { addDays };
