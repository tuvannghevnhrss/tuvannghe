/**
 * Mô hình OpenAI đang dùng và giá (USD), để tính chi phí ghi vào ai_usage_logs.
 * Giá: developers.openai.com/api/docs/pricing. Ngày ngừng: developers.openai.com/api/docs/deprecations.
 */
export const CHAT_MODEL = "gpt-6-luna";
export const LISTEN_MODEL = "gpt-transcribe";
/** Vừa đọc câu hỏi, vừa trò chuyện trong "Phỏng vấn như thật" */
export const VOICE_MODEL = "gpt-realtime-2.1-mini";

const PER_MILLION = 1_000_000;

/** USD mỗi 1 triệu token */
const CHAT_PRICES: Record<string, { input: number; cached: number; output: number }> = {
  [CHAT_MODEL]: { input: 0.1, cached: 0.01, output: 0.5 },
};
const VOICE_PRICES = { textIn: 0.6, textCached: 0.06, textOut: 2.4, audioIn: 10, audioCached: 0.3, audioOut: 20 };
const LISTEN_PRICE_PER_MINUTE = 0.0045;

export function chatCost(model: string, inputTokens: number, cachedTokens: number, outputTokens: number): number {
  const price = CHAT_PRICES[model];
  if (!price) {
    console.error(`Chưa có giá cho mô hình ${model}, chi phí ghi là 0`);
    return 0;
  }
  return ((inputTokens - cachedTokens) * price.input + cachedTokens * price.cached + outputTokens * price.output) / PER_MILLION;
}

export const listenCost = (seconds: number): number => (seconds / 60) * LISTEN_PRICE_PER_MINUTE;

export type ListenUsage = { seconds?: number; input_token_details?: { audio_tokens?: number } };

/** Số giây đã chép lời. OpenAI báo bằng giây hoặc bằng token âm thanh, 10 token mỗi giây. */
export function secondsHeard(usage?: ListenUsage): number | undefined {
  const tokens = usage?.input_token_details?.audio_tokens;
  return usage?.seconds ?? (tokens === undefined ? undefined : tokens / 10);
}

/** Số token của các lượt nói; phần cached nằm trong phần In. */
export type VoiceUsage = { textIn: number; textCached: number; textOut: number; audioIn: number; audioCached: number; audioOut: number };
export const NO_VOICE_USAGE: VoiceUsage = { textIn: 0, textCached: 0, textOut: 0, audioIn: 0, audioCached: 0, audioOut: 0 };

export function voiceCost(usage: VoiceUsage): number {
  return (
    ((usage.textIn - usage.textCached) * VOICE_PRICES.textIn +
      usage.textCached * VOICE_PRICES.textCached +
      usage.textOut * VOICE_PRICES.textOut +
      (usage.audioIn - usage.audioCached) * VOICE_PRICES.audioIn +
      usage.audioCached * VOICE_PRICES.audioCached +
      usage.audioOut * VOICE_PRICES.audioOut) /
    PER_MILLION
  );
}

/** Cộng phần `usage` của một sự kiện response.done. */
export function addVoiceUsage(total: VoiceUsage, usage: unknown): VoiceUsage {
  const { input_token_details: input, output_token_details: output } = (usage ?? {}) as {
    input_token_details?: { text_tokens?: number; audio_tokens?: number; cached_tokens_details?: { text_tokens?: number; audio_tokens?: number } };
    output_token_details?: { text_tokens?: number; audio_tokens?: number };
  };
  return {
    textIn: total.textIn + (input?.text_tokens ?? 0),
    textCached: total.textCached + (input?.cached_tokens_details?.text_tokens ?? 0),
    textOut: total.textOut + (output?.text_tokens ?? 0),
    audioIn: total.audioIn + (input?.audio_tokens ?? 0),
    audioCached: total.audioCached + (input?.cached_tokens_details?.audio_tokens ?? 0),
    audioOut: total.audioOut + (output?.audio_tokens ?? 0),
  };
}
