import type { InterviewAnswerReview } from "./types";

type FeedbackRow = {
  score?: number | string | null;
  strengths?: string[] | null;
  weaknesses?: string[] | null;
  tips?: string[] | null;
  raw_ai_json?: unknown;
};

/** Gom câu trả lời và góp ý của AI về một dạng cho trang kết quả. */
export function toAnswerReview(question: unknown, transcript: unknown, feedback?: FeedbackRow | null): InterviewAnswerReview {
  const raw = (feedback?.raw_ai_json ?? {}) as { improved_answer?: unknown };
  const improved = typeof raw.improved_answer === "string" ? raw.improved_answer.trim() : "";
  const score = feedback?.score == null ? null : Number(feedback.score);
  return {
    question: String(question ?? "").trim() || "Câu hỏi phỏng vấn",
    transcript: String(transcript ?? "").trim(),
    score: Number.isFinite(score) ? score : null,
    strengths: feedback?.strengths ?? [],
    weaknesses: feedback?.weaknesses ?? [],
    tips: feedback?.tips ?? [],
    improvedAnswer: improved || null,
  };
}

/** Câu nên luyện lại trước: điểm thấp nhất trong các câu có lời nói và có góp ý. */
export function pickFocus(answers: InterviewAnswerReview[] | undefined): InterviewAnswerReview | null {
  const usable = (answers ?? []).filter((item) => item.transcript && (item.weaknesses.length || item.improvedAnswer));
  if (!usable.length) return null;
  return usable.reduce((worst, item) => ((item.score ?? 101) < (worst.score ?? 101) ? item : worst));
}
