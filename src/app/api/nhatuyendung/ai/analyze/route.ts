/** Chấm một CV theo JD bằng key của người dùng. Không lưu gì. */
import { z } from "zod";
import { callProvider } from "@/lib/recruiter/ai/callProvider";
import { AiResultError, parseAiResult } from "@/lib/recruiter/ai/parseResult";
import { buildAnalyzePrompt } from "@/lib/recruiter/ai/prompts";
import { AI_LIMITS, MODEL_PATTERN, PROVIDER_IDS } from "@/lib/recruiter/ai/providers";
import { ApiError, invalidInput, readApiKey, readJson, recruiterRoute } from "@/lib/recruiter/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  jd: z
    .object({
      title: z.string().min(1),
      department: z.string().default(""),
      description: z.string().default(""),
      requirements: z.string().default(""),
    })
    .refine((jd) => jd.title.length + jd.department.length + jd.description.length + jd.requirements.length <= AI_LIMITS.jdMaxChars),
  cvText: z.string().trim().min(1).max(AI_LIMITS.cvTextMaxChars),
  provider: z.enum(PROVIDER_IDS),
  model: z.string().regex(MODEL_PATTERN),
});

const INPUT_MESSAGES: Record<string, string> = {
  jd: "Mô tả vị trí trống hoặc dài hơn 10.000 ký tự.",
  cvText: "Nội dung CV trống hoặc dài hơn 30.000 ký tự.",
  model: "Tên model không hợp lệ.",
};

export const POST = recruiterRoute("analyze", async (req) => {
  const apiKey = readApiKey(req);
  const body = bodySchema.safeParse(await readJson(req));
  if (!body.success) throw invalidInput(INPUT_MESSAGES[String(body.error.issues[0]?.path[0])]);
  const { jd, cvText, provider, model } = body.data;

  const answer = await callProvider({ provider, model, apiKey, prompt: buildAnalyzePrompt(jd, cvText), json: true });
  try {
    return { result: parseAiResult(answer) };
  } catch (err) {
    if (err instanceof AiResultError) {
      throw new ApiError(502, "BAD_AI_RESULT", "AI trả về kết quả không đọc được. Hãy thử phân tích lại.");
    }
    throw err;
  }
});
