import { toAnswerReview } from "@/lib/interview/review";
import { aiErrorResponse, createAnswerFeedback, liveKindAt, MAX_AUDIO_BYTES, transcribe } from "../../../_lib/ai";
import { requireInterviewUser } from "../../../_lib/auth";
import { saveAnswerFeedback, saveOverallScore } from "../../../_lib/feedbackStore";
import { RetakeLimitError, withRetake } from "../../../_lib/retakes";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Trả lời lại một câu sau khi buổi phỏng vấn thử đã có góp ý. Chỉ nhận phần tiếng; video ở lại trên máy khách.
 * Không tính thêm lượt trong gói, nhưng mỗi buổi chỉ có một số lần quay lại (RETAKES_PER_SESSION).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await params;
    const user = await requireInterviewUser();
    const form = await req.formData();
    const audio = form.get("audio");
    const index = Number(form.get("answer_index") || NaN);
    const seconds = Number(form.get("duration_seconds")) || null;
    if (!(audio instanceof File)) return fail("ANSWER_REQUIRED", 400);
    if (audio.size > MAX_AUDIO_BYTES) return fail("AUDIO_TOO_LARGE", 413);

    const db = createInterviewSupabaseClient();
    const { data: session, error: sessionError } = await db
      .from("interview_sessions_v2")
      .select("id, status, module_type, config")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .eq("module_type", 3)
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return fail("SESSION_NOT_FOUND", 404);
    if (session.status !== "completed") return fail("SESSION_NOT_FINISHED", 409);

    const { data: answers, error: answersError } = await db
      .from("interview_answers")
      .select("id, answer_index, prompt_text")
      .eq("session_id", sessionId)
      .not("transcript", "is", null);
    if (answersError) throw answersError;
    const answer = answers?.find((row) => row.answer_index === index);
    if (!answer) return fail("QUESTION_NOT_FOUND", 400);

    const about = session.config?.session_meta ?? {};
    const meta = { route: "interview.live", userId: user.id, sessionId };
    const { value, left } = await withRetake(db, sessionId, async () => {
      const transcript = await transcribe(audio, meta);
      const feedback = await createAnswerFeedback({
        question: answer.prompt_text ?? "",
        kind: liveKindAt(index),
        transcript,
        roleName: about.roleName,
        experienceLevelName: about.experienceLevelName,
        meta,
      });
      return { transcript, feedback };
    });

    /* Mỗi câu chỉ giữ lần trả lời mới nhất, giống luyện từng câu */
    const { error: saveError } = await db.from("interview_answers").update({ transcript: value.transcript, duration_seconds: seconds, audio_url: null }).eq("id", answer.id);
    if (saveError) throw saveError;
    await saveAnswerFeedback(db, answer.id, value.feedback);
    const { data: scores, error: scoresError } = await db.from("interview_answer_feedback").select("score").in("answer_id", (answers ?? []).map((row) => row.id));
    if (scoresError) throw scoresError;
    await saveOverallScore(db, sessionId, (scores ?? []).map((row) => Number(row.score ?? 0)));

    return Response.json({ review: toAnswerReview(answer.prompt_text, value.transcript, value.feedback, seconds), retakes_left: left });
  } catch (error) {
    const known = aiErrorResponse(error);
    if (known) return known;
    if (error instanceof RetakeLimitError) return fail("RETAKE_LIMIT", 429);
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return fail("AUTH_REQUIRED", 401);
    console.error("POST /api/interview/live/[id]/retake:", error);
    return fail("RETAKE_FAILED", 500);
  }
}
