/** Viết lại một tin nhắn tuyển dụng bằng key của người dùng. Không lưu gì. */
import { z } from "zod";
import { callProvider } from "@/lib/recruiter/ai/callProvider";
import { buildRewritePrompt } from "@/lib/recruiter/ai/prompts";
import { AI_LIMITS, MODEL_PATTERN, PROVIDER_IDS } from "@/lib/recruiter/ai/providers";
import { invalidInput, readApiKey, readJson, recruiterRoute } from "@/lib/recruiter/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  text: z.string().trim().min(1).max(AI_LIMITS.messageMaxChars),
  provider: z.enum(PROVIDER_IDS),
  model: z.string().regex(MODEL_PATTERN),
});

export const POST = recruiterRoute("rewrite", async (req) => {
  const apiKey = readApiKey(req);
  const body = bodySchema.safeParse(await readJson(req));
  if (!body.success) throw invalidInput("Tin nhắn trống, dài hơn 5.000 ký tự, hoặc tên model không hợp lệ.");
  const { text, provider, model } = body.data;
  const answer = await callProvider({ provider, model, apiKey, prompt: buildRewritePrompt(text), json: false });
  return { text: answer.trim() };
});
