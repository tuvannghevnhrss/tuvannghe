/**
 * Cấu hình nhà cung cấp AI — nơi duy nhất khai báo tên model.
 * URL cố định ở callProvider.ts; người dùng không nhập URL (tránh SSRF).
 *
 * Ngày đối chiếu tên model: 09/12/2026, theo tài liệu chính thức:
 *  - OpenAI:    https://developers.openai.com/api/docs/models (gpt-6-luna, gpt-6.2-sol: Chat Completions "Supported")
 *  - Anthropic: https://platform.claude.com/docs/en/about-claude/models/overview
 *  - Google:    https://aistudio.google.com/docs/models (badge Stable)
 * `gpt-6.2-astra` chưa đưa vào vì chưa xác nhận được hỗ trợ Chat Completions.
 * TODO trước mỗi lần phát hành: đối chiếu lại các tên này.
 */

// Giai đoạn sau có thể thêm "tuvannghe" (gói trả phí dùng key của hệ thống) — chưa cài đặt.
export const PROVIDER_IDS = ["anthropic", "openai", "gemini"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export type ModelOption = { id: string; label: string; hint: string };

/** Model đầu tiên của mỗi hãng là mặc định (rẻ, nhanh, đủ cho chấm CV). */
export const PROVIDERS: Record<ProviderId, { label: string; keyPage: string; models: ModelOption[] }> = {
  anthropic: {
    label: "Anthropic (Claude)",
    keyPage: "console.anthropic.com",
    models: [
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", hint: "Nhanh, rẻ" },
      { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", hint: "Chất lượng cao" },
    ],
  },
  openai: {
    label: "OpenAI (ChatGPT)",
    keyPage: "platform.openai.com",
    models: [
      { id: "gpt-6-luna", label: "GPT-6 Luna", hint: "Nhanh, rẻ" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", hint: "Chất lượng cao" },
    ],
  },
  gemini: {
    label: "Google Gemini",
    keyPage: "aistudio.google.com",
    models: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", hint: "Nhanh, rẻ" },
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", hint: "Chất lượng cao" },
    ],
  },
};

export const defaultModelOf = (provider: ProviderId) => PROVIDERS[provider].models[0].id;

/** Tên model hợp lệ: không cho ký tự có thể đổi đường dẫn URL. */
export const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
/** API key: ASCII in được, không khoảng trắng (ký tự lạ làm fetch ném lỗi kèm nguyên key). */
export const API_KEY_PATTERN = /^[\x21-\x7e]{8,400}$/;
export const KEY_HEADER = "x-user-ai-key";

export const AI_LIMITS = {
  cvTextMaxChars: 30_000,
  jdMaxChars: 10_000,
  messageMaxChars: 5_000,
  /** Mô tả ngắn người dùng nhập khi nhờ AI soạn JD. */
  jdBriefMaxChars: 3_000,
  /** Phần CV thực sự đưa vào prompt (như bản HTML). */
  promptCvChars: 15_000,
} as const;

/** Vercel chặn request lớn hơn khoảng 4,5 MB nên giới hạn thấp hơn cấu hình chung 5 MB. */
export const CV_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
