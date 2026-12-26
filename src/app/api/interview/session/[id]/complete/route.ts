import { requireInterviewUser } from "../../../_lib/auth";
import { completeSession } from "../../../_lib/feedbackStore";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";

/** Kết thúc một buổi luyện từng câu đã lưu. Buổi luyện thử được tổng kết ngay trên trình duyệt. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await params;
    const user = await requireInterviewUser();
    const db = createInterviewSupabaseClient();
    const { data: session, error: sessionError } = await db.from("interview_sessions_v2").select("id").eq("id", sessionId).eq("user_id", user.id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });

    const { data: answers, error: answersError } = await db.from("interview_answers").select("id").eq("session_id", sessionId);
    if (answersError) throw answersError;
    const { data: feedback, error: feedbackError } = await db
      .from("interview_answer_feedback")
      .select("score")
      .in("answer_id", (answers ?? []).map((answer) => answer.id));
    if (feedbackError) throw feedbackError;
    if (!feedback?.length) return Response.json({ error: "NO_ANSWERS" }, { status: 400 });

    await completeSession(db, sessionId, feedback.map((row) => Number(row.score ?? 0)));
    return Response.json({ result_id: sessionId });
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    console.error("POST /api/interview/session/[id]/complete:", error);
    return Response.json({ error: "COMPLETE_FAILED" }, { status: 500 });
  }
}
