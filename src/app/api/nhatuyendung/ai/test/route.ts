/** Kiểm tra API key + tên model. */
import { z } from "zod";
import { callProvider } from "@/lib/recruiter/ai/callProvider";
import { MODEL_PATTERN, PROVIDER_IDS } from "@/lib/recruiter/ai/providers";
import { invalidInput, readApiKey, readJson, recruiterRoute } from "@/lib/recruiter/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bodySchema = z.object({ provider: z.enum(PROVIDER_IDS), model: z.string().regex(MODEL_PATTERN) });

export const POST = recruiterRoute("test", async (req) => {
  const apiKey = readApiKey(req);
  const body = bodySchema.safeParse(await readJson(req));
  if (!body.success) throw invalidInput("Nhà cung cấp hoặc tên model không hợp lệ.");
  await callProvider({ ...body.data, apiKey, prompt: "Trả lời đúng một từ: OK", json: false });
  return { ok: true };
});
