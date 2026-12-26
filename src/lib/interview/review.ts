import type { AnswerPart, InterviewAnswerReview } from "./types";

type FeedbackRow = {
  score?: number | string | null;
  strengths?: string[] | null;
  weaknesses?: string[] | null;
  tips?: string[] | null;
  raw_ai_json?: unknown;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function readParts(value: unknown): AnswerPart[] {
  if (!Array.isArray(value)) return [];
  return value.filter((part) => text(part?.title)).map((part) => ({ title: text(part.title), ok: part.ok === true, note: text(part.note) }));
}

/** Bản dự phòng cũ lưu nhận xét viết sẵn khi AI lỗi; không coi đó là góp ý. */
const isFake = (raw: unknown) => (raw as { fallback?: unknown } | null)?.fallback === true;

/** Gom câu trả lời và góp ý của AI về một dạng cho mọi trang. */
export function toAnswerReview(question: unknown, transcript: unknown, row?: FeedbackRow | null, seconds?: unknown): InterviewAnswerReview {
  const feedback = isFake(row?.raw_ai_json) ? null : row;
  const raw = (feedback?.raw_ai_json ?? {}) as Record<string, unknown>;
  const score = feedback?.score == null ? null : Number(feedback.score);
  const duration = Number(seconds);
  return {
    question: text(question) || "Câu hỏi phỏng vấn",
    transcript: text(transcript),
    headline: text(raw.headline) || feedback?.weaknesses?.[0] || null,
    parts: readParts(raw.parts),
    quote: text(raw.quote) || null,
    improvedAnswer: text(raw.improved_answer) || null,
    seconds: duration > 0 ? Math.round(duration) : null,
    weaknesses: feedback?.weaknesses ?? [],
    tips: feedback?.tips ?? [],
    score: Number.isFinite(score) ? score : null,
  };
}

export const hasReview = (answer: InterviewAnswerReview) => answer.parts.length > 0 || answer.weaknesses.length > 0 || answer.score !== null;

/** Sẵn sàng: đủ mọi ý. Góp ý cũ không có từng ý thì dựa vào điểm. */
export const isReady = (answer: InterviewAnswerReview) =>
  answer.parts.length > 0 ? answer.parts.every((part) => part.ok) : hasReview(answer) && (answer.score ?? 0) >= 80;

export const missingParts = (answer: InterviewAnswerReview) => answer.parts.filter((part) => !part.ok);

/** Các ý lần trước chưa có mà lần này đã có. */
export function gainedParts(before: InterviewAnswerReview, after: InterviewAnswerReview): string[] {
  const had = new Set(before.parts.filter((part) => part.ok).map((part) => part.title));
  return after.parts.filter((part) => part.ok && !had.has(part.title)).map((part) => part.title);
}

/** Ý hay thiếu nhất; chỉ nêu khi lặp lại ở ít nhất hai câu. */
export function commonMissing(answers: InterviewAnswerReview[]): { title: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const answer of answers) for (const part of missingParts(answer)) counts.set(part.title, (counts.get(part.title) ?? 0) + 1);
  const [top] = [...counts].sort((a, b) => b[1] - a[1]);
  return top && top[1] > 1 ? { title: top[0], count: top[1] } : null;
}

/** Câu nên sửa trước: thiếu nhiều ý nhất, bằng nhau thì câu hỏi trước. Mọi câu đã đủ ý thì trả về -1. */
export function weakest(answers: InterviewAnswerReview[]): number {
  const counts = answers.map((answer) => missingParts(answer).length);
  const most = Math.max(0, ...counts);
  return most ? counts.indexOf(most) : -1;
}
