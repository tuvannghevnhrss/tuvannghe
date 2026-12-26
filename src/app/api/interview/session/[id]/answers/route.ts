import { MODULE_NAMES } from "@/lib/constants";
import { toKind } from "@/lib/interview/guides";
import { REVIEWS_PER_SESSION } from "@/lib/interview/limits";
import { toAnswerReview } from "@/lib/interview/review";
import { checkModule, moduleDenied } from "../../../_lib/access";
import { aiErrorResponse, cleanTranscript, createAnswerFeedback, transcribe } from "../../../_lib/ai";
import { requireInterviewUser } from "../../../_lib/auth";
import { isLocalInterviewSessionId } from "../../../_lib/data";
import { saveAnswerFeedback } from "../../../_lib/feedbackStore";
import { sessionQuestions } from "../../../_lib/sessionQuestions";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";
import { TrialUsedError, withTrial } from "../../../_lib/trial";

const MAX_TEXT = 4000;
const MAX_QUESTION = 400;
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Góp ý một câu trả lời, nói (audio hoặc take_id) hoặc gõ (answer_text).
 * AI lỗi thì trả 503 và không lưu góp ý nào; bản ghi vẫn còn để thử lại.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await params;
    const user = await requireInterviewUser();
    const form = await req.formData();
    const typed = field(form, "answer_text").slice(0, MAX_TEXT);
    const meta = { route: "interview.practice", userId: user.id, sessionId };

    /* Luyện thử: câu hỏi do trình duyệt gửi lên, mỗi lần góp ý trừ một lượt thử của tài khoản */
    if (isLocalInterviewSessionId(sessionId)) {
      const trialMeta = { ...meta, route: "interview.trial" };
      const audio = form.get("audio");
      const question = field(form, "question").slice(0, MAX_QUESTION);
      if (!question || (!typed && !(audio instanceof File))) return fail("ANSWER_REQUIRED", 400);

      const typedAnswer = typed && cleanTranscript(typed); // quá ngắn thì báo ngay, chưa trừ lượt
      const { value: review, left } = await withTrial(user.id, async () => {
        const transcript = typedAnswer || (await transcribe(audio as File, trialMeta));
        const feedback = await createAnswerFeedback({
          question,
          kind: toKind(field(form, "kind")),
          transcript,
          roleName: field(form, "role"),
          experienceLevelName: field(form, "level"),
          meta: trialMeta,
        });
        return toAnswerReview(question, transcript, feedback, typedAnswer ? null : field(form, "seconds"));
      });
      return Response.json({ review, trial_left: left });
    }

    /* Buổi đã lưu */
    const db = createInterviewSupabaseClient();
    const { data: session, error: sessionError } = await db
      .from("interview_sessions_v2")
      .select("id, status, config")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return fail("SESSION_NOT_FOUND", 404);

    const answerIndex = Number(form.get("answer_index"));
    const question = sessionQuestions(session.config)[answerIndex];
    if (!question) return fail("QUESTION_NOT_FOUND", 400);

    // Buổi chỉ tính lượt từ câu đầu tiên có góp ý, nên kiểm tra lượt ở đúng lúc đó
    if (session.status === "draft") {
      const access = await checkModule(user.id, "module1");
      if (access !== "ok") return moduleDenied(access, MODULE_NAMES["module-1"]);
    }

    const reviews = Number(session.config?.review_count) || 0;
    if (reviews >= REVIEWS_PER_SESSION) return fail("REVIEW_LIMIT", 429);

    let take: { id: string; storage_path: string; duration_seconds: number | null } | null = null;
    let transcript: string;
    if (typed) {
      transcript = cleanTranscript(typed);
    } else {
      const { data, error } = await db
        .from("interview_answer_takes")
        .select("id, storage_path, duration_seconds")
        .eq("id", field(form, "take_id"))
        .eq("session_id", sessionId)
        .maybeSingle();
      if (error || !data) return fail("TAKE_NOT_FOUND", 404);
      take = data;
      const { data: blob, error: downloadError } = await db.storage.from("interview-audio").download(data.storage_path);
      if (downloadError || !blob) throw downloadError ?? new Error("AUDIO_DOWNLOAD_FAILED");
      const type = blob.type || "audio/webm";
      transcript = await transcribe(new File([blob], type.includes("mp4") ? "take.mp4" : "take.webm", { type }), meta);
    }

    const about = session.config?.session_meta ?? {};
    const feedback = await createAnswerFeedback({
      question: question.content,
      kind: question.kind,
      transcript,
      roleName: about.roleName,
      experienceLevelName: about.experienceLevelName,
      meta,
    });

    /* Mỗi câu hỏi chỉ có một hàng, luôn là lần trả lời mới nhất */
    const { data: old, error: oldError } = await db
      .from("interview_answers")
      .select("id")
      .eq("session_id", sessionId)
      .eq("answer_index", answerIndex)
      .limit(1);
    if (oldError) throw oldError;
    const answerId: string = old?.[0]?.id ?? crypto.randomUUID();
    const row = {
      prompt_text: question.content,
      transcript,
      selected_take_id: take?.id ?? null,
      audio_url: take?.storage_path ?? null,
      duration_seconds: take?.duration_seconds ?? null,
      status: "completed",
    };
    const { error: saveError } = old?.length
      ? await db.from("interview_answers").update({ ...row, updated_at: new Date().toISOString() }).eq("id", answerId)
      : await db.from("interview_answers").insert({ id: answerId, session_id: sessionId, answer_index: answerIndex, ...row });
    if (saveError) throw saveError;
    await saveAnswerFeedback(db, answerId, feedback);

    const { error: sessionSaveError } = await db
      .from("interview_sessions_v2")
      .update({ config: { ...session.config, review_count: reviews + 1 }, ...(session.status === "draft" && { status: "recording" }) })
      .eq("id", sessionId);
    if (sessionSaveError) throw sessionSaveError;
    return Response.json({ review: toAnswerReview(question.content, transcript, feedback, take?.duration_seconds) });
  } catch (error) {
    const known = aiErrorResponse(error);
    if (known) return known;
    if (error instanceof TrialUsedError) return fail("TRIAL_USED", 403);
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return fail("AUTH_REQUIRED", 401);
    console.error("POST /api/interview/session/[id]/answers:", error);
    return fail("ANSWER_FAILED", 500);
  }
}
