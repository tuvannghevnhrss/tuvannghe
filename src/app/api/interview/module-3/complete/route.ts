import { hasReview, toAnswerReview } from "@/lib/interview/review";
import { AiUnavailableError, createAnswerFeedback } from "../../_lib/ai";
import { DB_MODULE_TYPE } from "../../_lib/access";
import { requireInterviewUser } from "../../_lib/auth";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

type TranscriptEntry = { role?: string; text?: string };

const MAX_ANSWERS = 10;

/** Ghép lời AI và lời ứng viên thành từng cặp hỏi đáp; nhiều đoạn nói liền nhau là một câu trả lời. */
function toAnswers(entries: TranscriptEntry[]) {
  const answers: { question: string; transcript: string }[] = [];
  let question = "";
  let open = false;
  for (const entry of entries) {
    const text = String(entry?.text ?? "").trim();
    if (!text) continue;
    if (entry.role === "ai") {
      question = text;
      open = false;
    } else if (open) {
      answers[answers.length - 1].transcript += ` ${text}`;
    } else if (question) {
      answers.push({ question, transcript: text });
      open = true;
    }
  }
  return answers.filter((answer) => answer.transcript.split(/\s+/).length > 2).slice(0, MAX_ANSWERS);
}

export async function POST(req: Request) {
  // Mở phòng đã cần đăng nhập, nên góp ý cuối buổi cũng vậy
  const user = await requireInterviewUser().catch(() => null);
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const answers = toAnswers(Array.isArray(body?.transcript) ? body.transcript : []);
  if (!answers.length) return Response.json({ error: "NO_ANSWERS" }, { status: 400 });

  // Mỗi phòng đã mở chỉ được góp ý một lần
  const id = String(body?.session_id ?? "");
  const db = createInterviewSupabaseClient();
  const { data: claimed, error: claimError } = await db
    .from("interview_sessions_v2")
    .update({ status: "processing" })
    .eq("user_id", user.id)
    .eq("module_type", DB_MODULE_TYPE.module3)
    .eq("config->>sessionId", id)
    .eq("status", "draft")
    .select("id");
  if (claimError) {
    console.error("POST /api/interview/module-3/complete:", claimError);
    return Response.json({ error: "COMPLETE_FAILED" }, { status: 500 });
  }
  if (!claimed?.length) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });

  const role = String(body?.role_name ?? "");
  const level = String(body?.experience_level_name ?? "");
  // Lời nói chỉ có ở lần gửi này, nên câu nào AI chưa góp ý được vẫn trả về để không mất
  const reviews = await Promise.all(
    answers.map(async ({ question, transcript }) => {
      try {
        return toAnswerReview(question, transcript, await createAnswerFeedback({ question, transcript, kind: "general", roleName: role, experienceLevelName: level, meta: { route: "interview.real", userId: user.id, sessionId: id } }));
      } catch (error) {
        if (!(error instanceof AiUnavailableError)) throw error;
        console.error("module-3 feedback unavailable:", error.cause);
        return toAnswerReview(question, transcript);
      }
    })
  );

  const { error: statusError } = await db
    .from("interview_sessions_v2")
    .update({ status: reviews.some(hasReview) ? "completed" : "draft" }) // AI lỗi hết thì cho gửi lại
    .eq("id", claimed[0].id);
  if (statusError) console.error("module-3 status update failed:", statusError.message);
  return Response.json({ result: { id, moduleId: "module-3", role, level, createdAt: new Date().toISOString(), answers: reviews } });
}
