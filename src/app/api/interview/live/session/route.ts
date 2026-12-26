import { MODULE_NAMES } from "@/lib/constants";
import { requireInterviewUser } from "../../_lib/auth";
import { checkModule, moduleDenied, tooManyDrafts } from "../../_lib/access";
import { createInterviewSupabaseClient } from "../../_lib/supabase";
import { aiErrorResponse, generateLiveQuestion, JOB_TEXT_LIMIT, LIVE_TURNS } from "../../_lib/ai";
import { speakText, toVoice } from "../../_lib/speech";
import { fallbackRoles, fallbackExperienceLevels, normalizeVietnameseInterviewLabel } from "../../_lib/data";

const VALID_INTERVIEW_TYPES = ["behavioral", "technical", "mixed"] as const;

type InterviewType = (typeof VALID_INTERVIEW_TYPES)[number];

export async function POST(req: Request) {
  const user = await requireInterviewUser().catch(() => null);
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  const userId = user.id;
  const access = await checkModule(userId, "module2");
  if (access !== "ok") return moduleDenied(access, MODULE_NAMES["module-2"]);
  if (await tooManyDrafts(userId, "module2")) return Response.json({ error: "TOO_MANY_DRAFTS" }, { status: 429 });

  const body = await req.json().catch(() => ({}));

  // Accept string (UUID) or number IDs — never force Number() conversion
  const roleId = body?.role_id ?? null;
  const experienceLevelId = body?.experience_level_id ?? null;
  const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max) || null;
  const jobTitle = text(body?.job_title, 80);
  const jobDescription = text(body?.job_description, JOB_TEXT_LIMIT);
  const candidateSummary = text(body?.candidate_summary, JOB_TEXT_LIMIT);
  const languageCode = String(body?.language_code ?? "vi").trim();
  const interviewType: InterviewType = VALID_INTERVIEW_TYPES.includes(body?.interview_type)
    ? (body.interview_type as InterviewType)
    : "mixed";
  const voice = toVoice(body?.voice);
  const totalTurns = LIVE_TURNS;

  // ── Resolve names passed from frontend ──────────────────────────────────
  // Frontend now sends roleName + experienceLevelName directly in body
  const roleName = normalizeVietnameseInterviewLabel(
    String(body?.role_name ?? "").trim() ||
    fallbackRoles.find((r) => String(r.id) === String(roleId))?.name ||
    "Unknown"
  );
  const experienceLevelName = normalizeVietnameseInterviewLabel(
    String(body?.experience_level_name ?? "").trim() ||
    fallbackExperienceLevels.find((e) => String(e.id) === String(experienceLevelId))?.name ||
    "Unknown"
  );

  // ── Generate opener + TTS ────────────────────────────────────────────────
  // AI lỗi thì báo ngay, chưa mở buổi nào nên người dùng không mất lượt
  const sessionId = crypto.randomUUID();
  const meta = { route: "interview.live", userId, sessionId };
  const opener = await generateLiveQuestion({
    roleName,
    experienceLevelName,
    jobTitle: jobTitle ?? undefined,
    jobDescription: jobDescription ?? undefined,
    candidateSummary: candidateSummary ?? undefined,
    interviewType,
    conversationHistory: [],
    turnNumber: 1,
    totalTurns,
    languageCode,
    meta,
  }).catch((error: unknown) => aiErrorResponse(error) ?? Promise.reject(error));
  if (opener instanceof Response) return opener;
  const openerQuestion = opener.question;

  const audioBuffer = await speakText(openerQuestion, voice, meta);

  const turnPayload = {
    order: 0,
    question: openerQuestion,
    audio_base64: audioBuffer ? audioBuffer.toString("base64") : null,
    audio_mime: "audio/wav",
  };

  const sessionMetaConfig = {
    roleName,
    experienceLevelName,
    roleId,
    experienceLevelId,
  };

  // ── Write to DB ─────────────────────────────────────
  try {
    const supabase = createInterviewSupabaseClient();

    // Ensure profiles row exists (interview_sessions_v2.user_id FK references profiles)
    await supabase.from("profiles").upsert({ user_id: userId }, { onConflict: "user_id" });

    const { data: session, error: sessionError } = await supabase
      .from("interview_sessions_v2")
      .insert({
        id: sessionId,
        user_id: userId,
        module_type: 3,
        role_id: null,
        difficulty_level_id: null,
        experience_level_id: null,
        job_title: jobTitle,
        language_code: languageCode,
        status: "draft",
        config: {
          session_meta: sessionMetaConfig,
          totalTurns,
          interviewType,
          voice,
          jobDescription,
          candidateSummary,
        },
      })
      .select()
      .single();

    if (sessionError || !session) {
      throw sessionError ?? new Error("SESSION_CREATE_FAILED");
    }

    await supabase.from("interview_answers").insert({
      id: crypto.randomUUID(),
      session_id: session.id,
      answer_index: 0,
      prompt_text: openerQuestion,
    });

    return Response.json({
      session_id: session.id,
      turn: turnPayload,
      total_turns: totalTurns,
    });
  } catch (error) {
    console.error("POST /api/interview/live/session DB error:", error);
    return Response.json({ error: "SESSION_CREATE_FAILED" }, { status: 500 });
  }
}
