import OpenAI from "openai";
import { chatCost } from "@/lib/ai/models";
import { logAiUsage } from "@/lib/ai/usage";

export const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export type ChatCompletionMessage = { role: "system" | "user" | "assistant"; content: string };
export type ChatCompletionParams = {
  model: string;
  messages: ChatCompletionMessage[];
  [key: string]: unknown;
};

export type AiCallMeta = {
  route: string;
  userId?: string | null;
  sessionId?: string | null;
  promptKey?: string | null;
  promptVersion?: number | null;
};

/**
 * Wrapper quanh openai.chat.completions.create — đo latency/token/chi phí,
 * ghi vào ai_usage_logs (lib/ai/usage.ts). Chờ ghi xong vì máy chủ có thể
 * dừng ngay sau khi trả lời. Lỗi ghi log không làm vỡ lời gọi
 * AI chính; lỗi lời gọi AI vẫn được ghi lại (status "error") rồi ném tiếp ra
 * ngoài cho caller tự xử lý như cũ.
 */
export async function createChatCompletion(params: ChatCompletionParams, meta: AiCallMeta) {
  const startedAt = Date.now();
  try {
    const completion = await openai.chat.completions.create(params as Parameters<typeof openai.chat.completions.create>[0]);
    const latencyMs = Date.now() - startedAt;
    const usage = (completion as { usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } }).usage ?? {};
    const inputTokens = usage.prompt_tokens ?? 0;
    const outputTokens = usage.completion_tokens ?? 0;

    await logAiUsage({
      ...meta,
      model: params.model,
      provider: "openai",
      inputTokens,
      outputTokens,
      costUsd: chatCost(params.model, inputTokens, usage.prompt_tokens_details?.cached_tokens ?? 0, outputTokens),
      latencyMs,
      status: "ok",
    });

    return completion as OpenAI.Chat.Completions.ChatCompletion;
  } catch (err) {
    await logAiUsage({
      ...meta,
      model: params.model,
      provider: "openai",
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      latencyMs: Date.now() - startedAt,
      status: "error",
    });
    throw err;
  }
}
