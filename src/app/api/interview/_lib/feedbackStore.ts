import type { AnswerFeedback } from "./ai";
import type { createInterviewSupabaseClient } from "./supabase";

type Db = ReturnType<typeof createInterviewSupabaseClient>;

/** Ghi một hàng theo khóa. Không dùng upsert(onConflict) vì DB thật không có ràng buộc UNIQUE trên các cột này. */
async function saveByKey(db: Db, table: string, key: string, row: Record<string, unknown>) {
  const { data: rows, error: readError } = await db.from(table).select(key).eq(key, row[key]).limit(1);
  if (readError) throw readError;
  const { error } = rows?.length ? await db.from(table).update(row).eq(key, row[key]) : await db.from(table).insert(row);
  if (error) throw error;
}

export const saveAnswerFeedback = (db: Db, answerId: string, feedback: AnswerFeedback) =>
  saveByKey(db, "interview_answer_feedback", "answer_id", { answer_id: answerId, ...feedback });

export function saveOverallScore(db: Db, sessionId: string, scores: number[]) {
  const average = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
  return saveByKey(db, "interview_session_feedback", "session_id", { session_id: sessionId, overall_score: average });
}

/** Tổng kết buổi tính từ góp ý từng câu, không hỏi AI thêm lần nữa. */
export async function completeSession(db: Db, sessionId: string, scores: number[]) {
  await saveOverallScore(db, sessionId, scores);
  const { error } = await db.from("interview_sessions_v2").update({ status: "completed", ended_at: new Date().toISOString() }).eq("id", sessionId);
  if (error) throw error;
}
