import { MODULE_NAMES } from "@/lib/constants";
import { checkModule, moduleDenied } from "../../../_lib/access";
import { aiErrorResponse, cleanTranscript, generateLiveQuestion, LIVE_TURNS, transcribe } from "../../../_lib/ai";
import { requireInterviewUser } from "../../../_lib/auth";
import { speakText, toVoice, type Voice } from "../../../_lib/speech";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";

const MAX_TEXT = 4000;

type Turn = { question: string; transcript: string };
type InterviewType = "behavioral" | "technical" | "mixed";
type NextQuestion = Omit<Parameters<typeof generateLiveQuestion>[0], "turnNumber" | "conversationHistory"> & { voice: Voice; order: number; history: Turn[] };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const fail = (error: string, status: number) => Response.json({ error }, { status });

async function askNext({ voice, order, history, ...params }: NextQuestion) {
  const { question } = await generateLiveQuestion({ ...params, conversationHistory: history, turnNumber: order + 1 });
  const audio = await speakText(question, voice, params.meta);
  return { order, question, audio_base64: audio ? audio.toString("base64") : null, audio_mime: "audio/wav" };
}

/**
 * Nhận một lượt trả lời, nói hoặc gõ, rồi hỏi câu tiếp theo.
 * AI lỗi thì trả 503 và không ghi gì, để người dùng gửi lại đúng câu này.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await params;
    const user = await requireInterviewUser();
    const form = await req.formData();
    const audio = form.get("audio");
    const typed = field(form, "answer_text").slice(0, MAX_TEXT);
    const order = Number(form.get("turn_order") ?? 0);
    const seconds = Number(form.get("duration_seconds") ?? 0);
    if (!Number.isInteger(order) || order < 0 || order >= LIVE_TURNS) return fail("INVALID_TURN", 400);
    if (!typed && !(audio instanceof File)) return fail("ANSWER_REQUIRED", 400);
    const meta = { route: "interview.live", userId: user.id, sessionId };
    const listen = () => (typed ? cleanTranscript(typed) : transcribe(audio as File, meta));

    const db = createInterviewSupabaseClient();
    const { data: session, error: sessionError } = await db.from("interview_sessions_v2").select("*").eq("id", sessionId).eq("user_id", user.id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return fail("SESSION_NOT_FOUND", 404);
    // Buổi chỉ tính lượt từ câu trả lời đầu tiên, nên kiểm tra lượt ở đúng lúc đó
    if (session.status === "draft") {
      const access = await checkModule(user.id, "module2");
      if (access !== "ok") return moduleDenied(access, MODULE_NAMES["module-2"]);
    }

    // Mỗi câu chỉ nhận một lần trả lời; gửi lại câu cũ thì không gọi AI
    const { data: open, error: openError } = await db
      .from("interview_answers")
      .select("id")
      .eq("session_id", sessionId)
      .eq("answer_index", order)
      .is("transcript", null)
      .limit(1);
    if (openError) throw openError;
    if (!open?.length) return fail("TURN_ALREADY_ANSWERED", 409);

    const totalTurns = LIVE_TURNS;
    const isLast = order >= totalTurns - 1;
    const transcript = await listen();

    let next: Awaited<ReturnType<typeof askNext>> | null = null;
    if (!isLast) {
      const { data: previous, error } = await db
        .from("interview_answers")
        .select("answer_index, prompt_text, transcript")
        .eq("session_id", sessionId)
        .lte("answer_index", order)
        .order("answer_index", { ascending: true });
      if (error) throw error;
      next = await askNext({
        roleName: session.config?.session_meta?.roleName ?? "",
        experienceLevelName: session.config?.session_meta?.experienceLevelName ?? "",
        jobTitle: session.job_title ?? undefined,
        jobDescription: session.config?.jobDescription ?? undefined,
        candidateSummary: session.config?.candidateSummary ?? undefined,
        interviewType: session.config?.interviewType ?? "mixed",
        voice: toVoice(session.config?.voice),
        history: (previous ?? []).map((row) => ({ question: row.prompt_text ?? "", transcript: row.answer_index === order ? transcript : (row.transcript ?? "") })),
        order: order + 1,
        totalTurns,
        meta,
      });
    }

    let audioPath: string | null = null;
    if (audio instanceof File && !typed) {
      const path = `${user.id}/${sessionId}/live-t${order}-${Date.now()}.${audio.type.includes("mp4") ? "mp4" : "webm"}`;
      const { error } = await db.storage.from("interview-audio").upload(path, await audio.arrayBuffer(), { contentType: audio.type || "audio/webm" });
      // Mất bản ghi không làm hỏng buổi: lời nói đã được chép lại
      if (error) console.error("live turn audio upload failed:", error);
      else audioPath = path;
    }
    const { error: answerError } = await db
      .from("interview_answers")
      .update({ transcript, audio_url: audioPath, duration_seconds: seconds > 0 ? seconds : null })
      .eq("session_id", sessionId)
      .eq("answer_index", order);
    if (answerError) throw answerError;

    if (next) {
      const { error } = await db.from("interview_answers").insert({ id: crypto.randomUUID(), session_id: sessionId, answer_index: next.order, prompt_text: next.question });
      if (error) throw error;
    }
    const { error: statusError } = await db.from("interview_sessions_v2").update({ status: isLast ? "processing" : "recording" }).eq("id", sessionId);
    if (statusError) throw statusError;

    return Response.json({ transcript, next_turn: next, session_complete: isLast });
  } catch (error) {
    const known = aiErrorResponse(error);
    if (known) return known;
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return fail("AUTH_REQUIRED", 401);
    console.error("POST /api/interview/live/[id]/turn:", error);
    return fail("TURN_FAILED", 500);
  }
}
