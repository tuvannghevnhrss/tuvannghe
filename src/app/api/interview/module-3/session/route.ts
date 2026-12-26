import { LISTEN_MODEL, VOICE_MODEL } from "@/lib/ai/models";
import { MODULE_NAMES } from "@/lib/constants";
import { ROOM_MINUTES } from "@/lib/interview/limits";
import { JOB_TEXT_LIMIT } from "../../_lib/ai";
import { requireInterviewUser } from "../../_lib/auth";
import { checkModule, moduleDenied, DB_MODULE_TYPE } from "../../_lib/access";
import { toVoice } from "../../_lib/speech";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

const MAX_SDP = 20_000;

const INTERVIEW_TYPE_LABEL: Record<string, string> = {
  behavioral: "hành vi (câu hỏi STAR)",
  technical: "kỹ thuật chuyên môn",
  mixed: "kết hợp hành vi và kỹ thuật",
};

function buildInstructions(params: {
  roleName: string;
  experienceLevelName: string;
  interviewType: string;
  languageCode: string;
  jobTitle?: string;
  jobDescription?: string;
  candidateSummary?: string;
}): string {
  const lang = params.languageCode.startsWith("vi") ? "tiếng Việt" : "English";
  const position = params.jobTitle || params.roleName;
  const typeLabel =
    INTERVIEW_TYPE_LABEL[params.interviewType] ?? params.interviewType;

  const lines = [
    `Bạn là Alex — nhà tuyển dụng chuyên nghiệp, đang phỏng vấn ứng viên cho vị trí ${position}.`,
    `Phong cách: thân thiện, chuyên nghiệp, tự nhiên. Sử dụng ${lang}.`,
    `Cấp bậc ứng viên: ${params.experienceLevelName}.`,
    `Loại phỏng vấn: ${typeLabel}.`,
    params.jobDescription
      ? `\nMô tả công việc:\n${params.jobDescription}`
      : "",
    params.candidateSummary
      ? `\nTóm tắt CV ứng viên:\n${params.candidateSummary}`
      : "",
    `\nQuy trình buổi phỏng vấn:`,
    `1. Tự giới thiệu ngắn (tên Alex, vai trò phỏng vấn viên) và mời ứng viên giới thiệu bản thân.`,
    `2. Đặt 5–7 câu hỏi phù hợp với loại ${typeLabel} và cấp bậc ${params.experienceLevelName}.`,
    `3. Hỏi sâu (follow-up) tự nhiên dựa trên câu trả lời của ứng viên.`,
    `4. Sau 6–8 lượt, kết thúc: cảm ơn ứng viên và thông báo các bước tiếp theo.`,
    `\nLưu ý quan trọng:`,
    `- Nếu ứng viên ngắt lời, dừng ngay và lắng nghe tự nhiên.`,
    `- Mỗi câu hỏi tối đa 2 câu, ngắn gọn, không đọc như danh sách.`,
    `- Phản ứng tự nhiên với câu trả lời, dẫn dắt cuộc trò chuyện linh hoạt.`,
    `- Cả buổi dài tối đa ${ROOM_MINUTES} phút.`,
    `- Bắt đầu ngay khi kết nối được thiết lập, không chờ.`,
  ];

  return lines.filter(Boolean).join("\n");
}

export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return Response.json({ error: "OPENAI_KEY_MISSING" }, { status: 500 });
  }

  /* ── Access control: require auth + Module 3 quota ─────────────────────── */
  let userId: string;
  try {
    const user = await requireInterviewUser();
    userId = user.id;
  } catch {
    return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }

  const access = await checkModule(userId, "module3");
  if (access !== "ok") return moduleDenied(access, MODULE_NAMES["module-3"]);

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const field = (name: string, max: number) => String(body[name] ?? "").trim().slice(0, max);

  const roleName = field("role_name", 80) || "Nhà tuyển dụng";
  const experienceLevelName = field("experience_level_name", 80) || "Nhân viên";
  const interviewType = field("interview_type", 20) || "mixed";
  const offer = String(body.sdp ?? "");
  if (!offer.startsWith("v=0") || offer.length > MAX_SDP) return Response.json({ error: "INVALID_OFFER" }, { status: 400 });
  const voice = toVoice(body.voice);
  const languageCode = field("language_code", 5) || "vi";
  const jobTitle = field("job_title", 80) || undefined;
  const jobDescription = field("job_description", JOB_TEXT_LIMIT) || undefined;
  const candidateSummary = field("candidate_summary", JOB_TEXT_LIMIT) || undefined;

  const instructions = buildInstructions({
    roleName,
    experienceLevelName,
    interviewType,
    languageCode,
    jobTitle,
    jobDescription,
    candidateSummary,
  });

  const sessionId = `rt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const supabase = createInterviewSupabaseClient();
  const config = { realtime: true, sessionId };
  /* Tính lượt trước khi mở phòng (module_type 2). Không ghi được thì không mở; mở không được thì trả lại lượt. */
  const { data: usage, error: usageError } = await supabase
    .from("interview_sessions_v2")
    .insert({ user_id: userId, module_type: DB_MODULE_TYPE.module3, status: "draft", language_code: languageCode, config })
    .select("id")
    .single();
  if (usageError || !usage) {
    console.error("Module 3 usage tracking failed:", usageError?.message);
    return Response.json({ error: "SESSION_CREATE_FAILED" }, { status: 500 });
  }
  const refund = async () => {
    const { error } = await supabase.from("interview_sessions_v2").delete().eq("id", usage.id);
    if (error) console.error("Module 3 usage refund failed:", error.message);
  };

  try {
    /* Máy chủ mở cuộc gọi thay trình duyệt, nên mỗi lượt chỉ mở được đúng một cuộc gọi */
    const form = new FormData();
    form.set("sdp", offer);
    form.set(
      "session",
      JSON.stringify({
        type: "realtime",
        model: VOICE_MODEL,
        instructions,
        output_modalities: ["audio"],
        max_output_tokens: 1500,
        // Chỉ giữ phần nói gần đây, vì mỗi lượt nói đều tính tiền lại cả đoạn trước
        truncation: { type: "retention_ratio", retention_ratio: 0.8, token_limits: { post_instructions: 8000 } },
        audio: {
          input: {
            transcription: { model: LISTEN_MODEL, languages: [languageCode.startsWith("vi") ? "vi" : "en"] },
            turn_detection: { type: "server_vad", threshold: 0.5, prefix_padding_ms: 300, silence_duration_ms: 600 },
          },
          output: { voice },
        },
      })
    );
    const call = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
    });
    const answer = await call.text();
    if (!call.ok) {
      console.error("OpenAI Realtime call error:", answer);
      await refund();
      return Response.json({ error: "SESSION_CREATE_FAILED" }, { status: 502 });
    }

    const callId = call.headers.get("location")?.split("/").pop();
    const { error: callError } = await supabase.from("interview_sessions_v2").update({ config: { ...config, callId } }).eq("id", usage.id);
    if (callError) console.error("Module 3 call id not saved:", callError.message);
    return Response.json({ session_id: sessionId, sdp: answer });
  } catch (err) {
    console.error("POST /api/interview/module-3/session:", err);
    await refund();
    return Response.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
