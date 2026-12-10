/** Soạn JD từ vài dòng mô tả bằng key của người dùng. Không lưu gì. */
import { z } from "zod";
import { callProvider } from "@/lib/recruiter/ai/callProvider";
import { AiResultError, parseJdResult } from "@/lib/recruiter/ai/parseResult";
import { buildJdPrompt } from "@/lib/recruiter/ai/prompts";
import { AI_LIMITS, MODEL_PATTERN, PROVIDER_IDS } from "@/lib/recruiter/ai/providers";
import { ApiError, invalidInput, readApiKey, readJson, recruiterRoute } from "@/lib/recruiter/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const short = z.string().trim().max(200).default("");

const bodySchema = z.object({
  input: z.object({
    title: z.string().trim().min(1).max(200),
    department: short,
    level: short,
    location: short,
    salary: short,
    brief: z.string().trim().max(AI_LIMITS.jdBriefMaxChars).default(""),
  }),
  provider: z.enum(PROVIDER_IDS),
  model: z.string().regex(MODEL_PATTERN),
});

const INPUT_MESSAGES: Record<string, string> = {
  input: "Thiếu tên vị trí, hoặc mô tả dài hơn 3.000 ký tự.",
  model: "Tên model không hợp lệ.",
};

export const POST = recruiterRoute("jd", async (req) => {
  const apiKey = readApiKey(req);
  const body = bodySchema.safeParse(await readJson(req));
  if (!body.success) throw invalidInput(INPUT_MESSAGES[String(body.error.issues[0]?.path[0])]);
  const { input, provider, model } = body.data;

  const answer = await callProvider({ provider, model, apiKey, prompt: buildJdPrompt(input), json: true });
  try {
    return { result: parseJdResult(answer) };
  } catch (err) {
    if (err instanceof AiResultError) {
      throw new ApiError(502, "BAD_AI_RESULT", "AI trả về kết quả không đọc được. Hãy thử soạn lại.");
    }
    throw err;
  }
});
