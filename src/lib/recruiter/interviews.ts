/** Phỏng vấn nhiều vòng: tiêu chí, đồng bộ trường cũ trên hồ sơ, di chuyển dữ liệu cũ, trùng giờ, tuần lịch. */
import { INTERVIEW_COMMON_CRITERIA } from "./constants";
import { addDays, parseDate } from "./dates";
import type { Candidate, Dataset, Interview, Job } from "./types";

export const DEFAULT_DURATION_MIN = 60;

/** Vòng còn hiệu lực: chưa ẩn, chưa hủy. */
export const isLive = (i: Pick<Interview, "hidden" | "status">) => !i.hidden && i.status !== "Hủy";

/** "HH:mm" → số phút từ 0h; null nếu trống / sai. */
export function toMinutes(time: string): number | null {
  const m = time.match(/^(\d{1,2}):(\d{2})$/);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

export const endMinutes = (i: Pick<Interview, "time" | "durationMin">): number | null => {
  const start = toMinutes(i.time);
  return start == null ? null : start + (i.durationMin > 0 ? i.durationMin : DEFAULT_DURATION_MIN);
};

/* ------------------------------ Tiêu chí ------------------------------ */

/** Các dòng thuộc mục "BẮT BUỘC" trong yêu cầu của vị trí (đến khi gặp mục khác như "ƯU TIÊN"). */
export function requiredCriteria(requirements: string): string[] {
  const items: string[] = [];
  let inRequired = false;
  for (const raw of requirements.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const required = line.match(/^(bắt buộc|bat buoc)\s*:?\s*(.*)$/i);
    if (required) {
      inRequired = true;
      if (required[2].trim()) items.push(required[2].trim());
      continue;
    }
    if (/^(ưu tiên|uu tien|quyền lợi|quyen loi|mô tả|mo ta)\b/i.test(line)) {
      inRequired = false;
      continue;
    }
    const item = line.replace(/^[-•*·\d.)\s]+/, "").trim();
    if (inRequired && item) items.push(item);
  }
  return items;
}

/** Tiêu chí chấm của vị trí: danh sách đã sửa, nếu không thì yêu cầu bắt buộc + 3 tiêu chí chung. */
export function criteriaFor(job: Pick<Job, "interviewCriteria" | "requirements"> | undefined): string[] {
  const custom = (job?.interviewCriteria ?? []).map((c) => c.trim()).filter(Boolean);
  if (custom.length) return custom;
  return [...new Set([...requiredCriteria(job?.requirements ?? "").slice(0, 12), ...INTERVIEW_COMMON_CRITERIA])];
}

/** Điểm trung bình các tiêu chí đã chấm (1 chữ số thập phân); null nếu chưa chấm. */
export function averageScore(interview: Pick<Interview, "scores">): number | null {
  const scored = interview.scores.map((s) => s.score).filter((s): s is number => s != null);
  return scored.length ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10 : null;
}

/* ------------------------------ Đồng bộ trường cũ ------------------------------ */

const sortKey = (i: Interview) => `${i.date} ${i.time}`;

/** Vòng được dùng để hiển thị trên hồ sơ: vòng sắp tới gần nhất, nếu không có thì vòng cuối. */
export function featuredInterview(list: Interview[], today: string): Interview | undefined {
  const mine = list.filter(isLive);
  const upcoming = mine.filter((i) => i.status === "Đã hẹn" && i.date >= today).sort((a, b) => sortKey(a).localeCompare(sortKey(b)))[0];
  return upcoming ?? [...mine].sort((a, b) => b.round - a.round || sortKey(b).localeCompare(sortKey(a)))[0];
}

export const resultText = (i: Interview) =>
  i.status === "Ứng viên không đến" ? "Ứng viên không đến" : [i.recommendation, i.comment.trim()].filter(Boolean).join(": ");

type LegacyFields = Pick<Candidate, "interviewDate" | "interviewTime" | "interviewPlace" | "interviewer" | "interviewResult">;

/**
 * Giá trị các trường PV cũ trên hồ sơ theo danh sách vòng. null nếu hồ sơ chưa từng có vòng nào (giữ nguyên phần nhập tay);
 * nếu mọi vòng đều đã hủy / xóa thì xóa trắng, để lịch đã hủy không còn hiện ở việc cần làm.
 */
export function legacyFields(list: Interview[], today: string): LegacyFields | null {
  if (!list.length) return null;
  const pick = featuredInterview(list, today);
  if (!pick) return { interviewDate: "", interviewTime: "", interviewPlace: "", interviewer: "", interviewResult: "" };
  return {
    interviewDate: pick.date,
    interviewTime: pick.time,
    interviewPlace: pick.place,
    interviewer: pick.interviewers.join(", "),
    interviewResult: resultText(pick),
  };
}

const AFTER_INTERVIEW = new Set(["Đã PV", "Gửi offer", "Nhận offer", "Đã nhận việc", "Từ chối offer", "Không nhận việc"]);

/**
 * Hồ sơ cũ có ngày PV mà chưa có vòng nào → tạo vòng 1 tương ứng. Mã vòng cố định theo hồ sơ nên chạy lại
 * (hoặc gộp với file đã chạy rồi) không tạo trùng.
 */
export function fillInterviews(data: Dataset): Dataset {
  const have = new Set(data.interviews.map((i) => i.candidateId));
  const added: Interview[] = data.candidates
    .filter((c) => c.interviewDate && !have.has(c.id))
    .map((c) => ({
      id: `pv-${c.id}-1`,
      candidateId: c.id,
      round: 1,
      kind: "HR",
      date: c.interviewDate,
      time: c.interviewTime,
      durationMin: DEFAULT_DURATION_MIN,
      place: c.interviewPlace,
      interviewers: c.interviewer.split(/[,;]/).map((n) => n.trim()).filter(Boolean),
      status: c.interviewResult.trim() || AFTER_INTERVIEW.has(c.status) ? "Đã PV" : "Đã hẹn",
      scores: [],
      overall: null,
      recommendation: "",
      comment: c.interviewResult,
      sequence: 0,
      hidden: c.hidden,
      updatedAt: c.updatedAt,
    }));
  return added.length ? { ...data, interviews: [...data.interviews, ...added] } : data;
}

/* ------------------------------ Nhật ký ------------------------------ */

const fmt = (d: string) => (d ? d.split("-").reverse().join("/") : "chưa có ngày");

export function scheduleLabel(i: Pick<Interview, "round" | "kind" | "date" | "time">) {
  return `vòng ${i.round} (${i.kind}) ${fmt(i.date)}${i.time ? ` ${i.time}` : ""}`;
}

/** Nội dung dòng nhật ký khi tạo hoặc đổi trạng thái / lịch một vòng; "" nếu không có gì đáng ghi. */
export function interviewLog(before: Interview | undefined, after: Interview): string {
  if (!before) return `Hẹn phỏng vấn ${scheduleLabel(after)}`;
  if (after.status !== before.status) {
    if (after.status === "Đã PV") {
      const avg = averageScore(after);
      return `Hoàn tất ${scheduleLabel(after)}${after.recommendation ? `: ${after.recommendation}` : ""}${avg != null ? `, điểm TB ${avg}` : ""}`;
    }
    if (after.status === "Hủy") return `Hủy ${scheduleLabel(after)}`;
    if (after.status === "Ứng viên không đến") return `Ứng viên không đến ${scheduleLabel(after)}`;
    return `Đặt lại ${scheduleLabel(after)}`;
  }
  const moved = before.date !== after.date || before.time !== after.time || before.place !== after.place;
  return moved ? `Đổi lịch ${scheduleLabel(after)}` : "";
}

/** Lịch (ngày, giờ, địa điểm, thời lượng, người PV) có đổi không — dùng để tăng SEQUENCE của file .ics. */
export function scheduleChanged(a: Interview, b: Interview): boolean {
  return (
    a.date !== b.date || a.time !== b.time || a.place !== b.place || a.durationMin !== b.durationMin ||
    a.status !== b.status || a.interviewers.join("|") !== b.interviewers.join("|")
  );
}

/* ------------------------------ Lịch tuần ------------------------------ */

/** Thứ Hai của tuần chứa ngày này. */
export function weekStart(iso: string): string {
  const day = parseDate(iso)?.getDay() ?? 1;
  return addDays(iso, -((day + 6) % 7));
}

export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export type Conflict = { a: Interview; b: Interview; person: string };

/** Hai vòng chồng giờ trong cùng ngày có chung một người phỏng vấn (bỏ vòng đã hủy / không có giờ). */
export function findConflicts(list: Interview[]): Conflict[] {
  const timed = list.filter((i) => isLive(i) && i.date && toMinutes(i.time) != null);
  const out: Conflict[] = [];
  for (let x = 0; x < timed.length; x++) {
    for (let y = x + 1; y < timed.length; y++) {
      const a = timed[x];
      const b = timed[y];
      if (a.date !== b.date) continue;
      const overlap = toMinutes(a.time)! < endMinutes(b)! && toMinutes(b.time)! < endMinutes(a)!;
      if (!overlap) continue;
      const names = new Set(a.interviewers.map((n) => n.trim().toLowerCase()).filter(Boolean));
      const shared = b.interviewers.find((n) => names.has(n.trim().toLowerCase()));
      if (shared) out.push({ a, b, person: shared.trim() });
    }
  }
  return out;
}
