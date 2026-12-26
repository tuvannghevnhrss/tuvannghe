import { aiErrorResponse, createAnswerFeedback, LIVE_TURNS, liveKindAt } from "../../../_lib/ai";
import { requireInterviewUser } from "../../../_lib/auth";
import { completeSession, saveAnswerFeedback } from "../../../_lib/feedbackStore";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";


type TurnEntry = { question: string; transcript: string };

/** Góp ý cả buổi. AI lỗi thì trả 503, câu trả lời vẫn còn để thử lại. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await params;
    const user = await requireInterviewUser();
    const reviewAll = (turns: TurnEntry[], roleName: string, experienceLevelName: string) =>
      Promise.all(turns.map((turn, index) => createAnswerFeedback({ question: turn.question, transcript: turn.transcript, kind: liveKindAt(index), roleName, experienceLevelName, meta: { route: "interview.live", userId: user.id, sessionId } })));

    const db = createInterviewSupabaseClient();
    const { data: session, error: sessionError } = await db.from("interview_sessions_v2").select("id, status, config").eq("id", sessionId).eq("user_id", user.id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });
    // Đã góp ý rồi thì mở lại kết quả cũ, không gọi AI lần nữa
    if (session.status === "completed") return Response.json({ result_id: sessionId });

    const { data: rows, error: rowsError } = await db
      .from("interview_answers")
      .select("id, prompt_text, transcript")
      .eq("session_id", sessionId)
      .not("transcript", "is", null)
      .order("answer_index", { ascending: true })
      .limit(LIVE_TURNS);
    if (rowsError) throw rowsError;
    if (!rows?.length) return Response.json({ error: "NO_ANSWERS" }, { status: 400 });

    const meta = session.config?.session_meta ?? {};
    const feedback = await reviewAll(
      rows.map((row) => ({ question: row.prompt_text ?? "", transcript: row.transcript ?? "" })),
      meta.roleName ?? "",
      meta.experienceLevelName ?? ""
    );
    for (const [index, row] of rows.entries()) await saveAnswerFeedback(db, row.id, feedback[index]);
    await completeSession(db, sessionId, feedback.map((item) => item.score));
    return Response.json({ result_id: sessionId });
  } catch (error) {
    const known = aiErrorResponse(error);
    if (known) return known;
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    console.error("POST /api/interview/live/[id]/complete:", error);
    return Response.json({ error: "COMPLETE_FAILED" }, { status: 500 });
  }
}
