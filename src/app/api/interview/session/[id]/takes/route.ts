import { toAnswerReview } from "@/lib/interview/review";
import type { InterviewAnswerReview } from "@/lib/interview/types";
import { MAX_AUDIO_BYTES } from "../../../_lib/ai";
import { requireInterviewUser } from "../../../_lib/auth";
import { isLocalInterviewSessionId } from "../../../_lib/data";
import { createInterviewSupabaseClient } from "../../../_lib/supabase";

const SIGNED_URL_TTL_SECONDS = 3600;

/**
 * POST — persist 1 take NGAY sau khi user bấm "Dừng ghi âm" (không đợi tới
 * lúc phân tích), để recording không mất khi refresh trang.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const form = await req.formData();
    const file = form.get("audio") as File | null;
    const answerIndex = Number(form.get("answer_index") ?? 0);
    const durationSeconds = Number(form.get("duration_seconds") ?? 0);

    if (file && file.size > MAX_AUDIO_BYTES) return Response.json({ error: "AUDIO_TOO_LARGE" }, { status: 413 });
    if (!file) {
      return Response.json({ error: "AUDIO_REQUIRED" }, { status: 400 });
    }

    const user = await requireInterviewUser();
    const supabase = createInterviewSupabaseClient();

    const { data: session, error: sessionError } = await supabase
      .from("interview_sessions_v2")
      .select("id")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .single();

    if (sessionError || !session) {
      return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });
    }

    const storagePath = `${user.id}/${sessionId}/q${answerIndex}/take-${crypto.randomUUID()}.${file.type.includes("mp4") ? "mp4" : "webm"}`;
    const uploadBuffer = await file.arrayBuffer();
    const uploadRes = await supabase.storage
      .from("interview-audio")
      .upload(storagePath, uploadBuffer, {
        contentType: file.type || "audio/webm",
        upsert: false,
      });

    if (uploadRes.error) {
      throw uploadRes.error;
    }

    const { data: take, error: insertError } = await supabase
      .from("interview_answer_takes")
      .insert({
        session_id: sessionId,
        answer_index: answerIndex,
        storage_path: storagePath,
        duration_seconds: Number.isFinite(durationSeconds) ? durationSeconds : 0,
        status: "uploaded",
      })
      .select("id, created_at")
      .single();

    if (insertError || !take) {
      throw insertError ?? new Error("TAKE_INSERT_FAILED");
    }

    return Response.json({
      take_id: take.id,
      storage_path: storagePath,
      duration_seconds: durationSeconds,
      created_at: take.created_at,
    });
  } catch (error) {
    console.error("POST /api/interview/session/[id]/takes:", error);
    const status = error instanceof Error && error.message === "AUTH_REQUIRED" ? 401 : 500;
    return Response.json({ error: "TAKE_UPLOAD_FAILED" }, { status });
  }
}

/**
 * GET — câu trả lời mới nhất và góp ý của từng câu, để trang luyện hiện lại
 * đúng chỗ sau khi tải lại.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;

    if (isLocalInterviewSessionId(sessionId)) {
      return Response.json({ answers: {} });
    }

    const user = await requireInterviewUser();
    const supabase = createInterviewSupabaseClient();

    const { data: session, error: sessionError } = await supabase
      .from("interview_sessions_v2")
      .select("id")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .single();

    if (sessionError || !session) {
      return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });
    }

    const [{ data: takeRows }, { data: answerRows, error: answerRowsError }] = await Promise.all([
      supabase
        .from("interview_answer_takes")
        .select("id, storage_path")
        .eq("session_id", sessionId),
      supabase
        .from("interview_answers")
        .select("id, answer_index, selected_take_id, prompt_text, transcript, duration_seconds")
        .eq("session_id", sessionId)
        .not("id", "is", null)
        .order("updated_at", { ascending: true }),
    ]);

    if (answerRowsError) {
      throw answerRowsError;
    }

    const answerIds = (answerRows ?? []).map((a) => a.id).filter(Boolean);
    const { data: feedbackRows, error: feedbackRowsError } = answerIds.length
      ? await supabase
          .from("interview_answer_feedback")
          .select("answer_id, score, weaknesses, tips, raw_ai_json")
          .in("answer_id", answerIds)
      : { data: [], error: null };

    if (feedbackRowsError) {
      throw feedbackRowsError;
    }

    const feedbackByAnswerId = new Map((feedbackRows ?? []).map((f) => [f.answer_id, f]));

    const answers: Record<number, { review: InterviewAnswerReview; audio_url: string | null }> = {};
    for (const row of answerRows ?? []) {
      const feedback = feedbackByAnswerId.get(row.id);
      if (!feedback) continue;
      const take = (takeRows ?? []).find((item) => item.id === row.selected_take_id);
      const signed = take ? await supabase.storage.from("interview-audio").createSignedUrl(take.storage_path, SIGNED_URL_TTL_SECONDS) : null;
      answers[row.answer_index] = {
        review: toAnswerReview(row.prompt_text, row.transcript, feedback, row.duration_seconds),
        audio_url: signed?.data?.signedUrl ?? null,
      };
    }

    return Response.json({ answers });
  } catch (error) {
    console.error("GET /api/interview/session/[id]/takes:", error);
    const status = error instanceof Error && error.message === "AUTH_REQUIRED" ? 401 : 500;
    return Response.json({ error: "TAKES_LOAD_FAILED" }, { status });
  }
}
