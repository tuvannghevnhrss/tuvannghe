/**
 * Đồng ý xử lý dữ liệu, thời hạn lưu hồ sơ và ẩn danh hóa (hàm thuần).
 * Mọi tính toán theo "người" (personKey), kể cả hồ sơ đã bị ẩn khỏi danh sách: dữ liệu cá nhân vẫn còn trong máy.
 */
import { addDays, parseDate, toIsoDate } from "./dates";
import { personKeyOf } from "./people";
import type { Activity, Candidate, CvTextRecord, Dataset, Interview, Task } from "./types";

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
  const rest: Candidate = { ...c };
  delete rest.extra;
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
  const rest: Interview = { ...i };
  delete rest.extra;
  return { ...rest, comment: "", scores: i.scores.map((s) => ({ ...s, note: "" })), updatedAt: stamp };
}

export function anonymizeTask(t: Task, stamp: string): Task {
  const rest: Task = { ...t };
  delete rest.extra;
  return { ...rest, title: "Việc của hồ sơ ẩn danh", updatedAt: stamp };
}

/**
 * Ẩn danh hóa "dính": áp lại lên kết quả gộp / nhập. Hồ sơ đã ẩn danh ở BẤT KỲ bên nào (máy này, file, máy khác)
 * thì kết quả luôn bị xóa các trường cá nhân, dù bản kia mới hơn. Giữ các thay đổi không phải thông tin cá nhân của
 * bản mới hơn (trạng thái, ngày, người phụ trách, điểm…), nên đồng nghiệp vẫn làm việc bình thường.
 * Hàm thuần, kết quả không phụ thuộc thứ tự của `sources`.
 */
export function enforceAnonymization(data: Dataset, sources: Pick<Dataset, "candidates">[]): Dataset {
  const anon = new Map<string, { key: string; at: string }>();
  for (const source of sources) {
    for (const c of source.candidates) {
      if (!c.anonymizedAt) continue;
      const key = c.personKey.startsWith("i:anon-") ? c.personKey : `i:anon-${c.id}`;
      const known = anon.get(c.id);
      anon.set(c.id, { key: known && known.key < key ? known.key : key, at: known && known.at < c.anonymizedAt ? known.at : c.anonymizedAt });
    }
  }
  if (!anon.size) return data;

  return {
    ...data,
    candidates: data.candidates.map((c) => {
      const a = anon.get(c.id);
      // giữ updatedAt của bản thắng để không đổi thứ tự gộp
      return a ? { ...anonymizeCandidate(c, a.key, a.at), updatedAt: c.updatedAt } : c;
    }),
    interviews: data.interviews.map((i) => (anon.has(i.candidateId) ? { ...anonymizeInterview(i, i.updatedAt) } : i)),
    tasks: data.tasks.map((t) => (anon.has(t.candidateId) ? { ...anonymizeTask(t, t.updatedAt) } : t)),
    activities: data.activities.map((x) =>
      anon.has(x.candidateId) && !x.redacted && !x.content.startsWith("Ẩn danh hóa hồ sơ") ? redactActivity(x) : x,
    ),
  };
}

/**
 * Nội dung CV được phép nhập từ file sao lưu: bỏ của người đã ẩn danh trên máy này.
 * Nhận ra người đó qua hồ sơ trong file (cùng mã hồ sơ, đã ẩn danh ở máy này), nên không cần lưu số điện thoại cũ ở đâu cả.
 */
export function cvTextsToImport(cvTexts: CvTextRecord[], incoming: Candidate[], current: Candidate[]): CvTextRecord[] {
  const anonymizedHere = new Set(current.filter((c) => c.anonymizedAt).map((c) => c.id));
  const blocked = new Set(incoming.filter((c) => anonymizedHere.has(c.id)).map((c) => c.personKey || personKeyOf(c)));
  return cvTexts.filter((t) => !blocked.has(t.personKey));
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
