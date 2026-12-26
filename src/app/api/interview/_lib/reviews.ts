import { toAnswerReview } from "@/lib/interview/review";
import type { InterviewAnswerReview } from "@/lib/interview/types";
import type { createInterviewSupabaseClient } from "./supabase";

type SavedReview = { index: number; review: InterviewAnswerReview };

/** Câu trả lời kèm góp ý của nhiều buổi, theo mã buổi và đúng thứ tự câu. */
export async function loadReviews(db: ReturnType<typeof createInterviewSupabaseClient>, sessionIds: string[]): Promise<Map<string, SavedReview[]>> {
  const bySession = new Map<string, SavedReview[]>(sessionIds.map((id) => [id, []]));
  if (!sessionIds.length) return bySession;

  const { data: answers, error } = await db
    .from("interview_answers")
    .select("id, session_id, answer_index, prompt_text, transcript, duration_seconds")
    .in("session_id", sessionIds)
    .not("id", "is", null)
    .order("answer_index", { ascending: true });
  if (error) throw error;
  if (!answers?.length) return bySession;

  const { data: feedback, error: feedbackError } = await db
    .from("interview_answer_feedback")
    .select("answer_id, score, weaknesses, tips, raw_ai_json")
    .in("answer_id", answers.map((answer) => answer.id));
  if (feedbackError) throw feedbackError;
  const byAnswer = new Map((feedback ?? []).map((row) => [row.answer_id, row]));

  for (const answer of answers) {
    bySession.get(answer.session_id)?.push({
      index: answer.answer_index,
      review: toAnswerReview(answer.prompt_text, answer.transcript, byAnswer.get(answer.id), answer.duration_seconds),
    });
  }
  return bySession;
}
