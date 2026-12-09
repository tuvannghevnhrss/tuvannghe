/**
 * Cấu hình nhà cung cấp AI — nơi duy nhất khai báo tên model.
 * URL cố định ở callProvider.ts; người dùng không nhập URL (tránh SSRF).
 *
 * TODO trước khi phát hành: kiểm tra lại tên model hiện hành của từng hãng.
 * Lần đối chiếu gần nhất: 09/12/2026.
 */

// Giai đoạn sau có thể thêm "tuvannghe" (gói trả phí dùng key của hệ thống) — chưa cài đặt.
export const PROVIDER_IDS = ["anthropic", "openai", "gemini"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const PROVIDERS: Record<ProviderId, { label: string; defaultModel: string; keyPage: string }> = {
  anthropic: { label: "Anthropic (Claude)", defaultModel: "claude-haiku-5-5", keyPage: "console.anthropic.com" },
  openai: { label: "OpenAI (ChatGPT)", defaultModel: "gpt-6-luna", keyPage: "platform.openai.com" },
  gemini: { label: "Google Gemini", defaultModel: "gemini-3.5-flash-lite", keyPage: "aistudio.google.com" },
};

/** Tên model hợp lệ: không cho ký tự có thể đổi đường dẫn URL. */
export const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
/** API key: ASCII in được, không khoảng trắng (ký tự lạ làm fetch ném lỗi kèm nguyên key). */
export const API_KEY_PATTERN = /^[\x21-\x7e]{8,400}$/;
export const KEY_HEADER = "x-user-ai-key";

export const AI_LIMITS = {
  cvTextMaxChars: 30_000,
  jdMaxChars: 10_000,
  messageMaxChars: 5_000,
  /** Phần CV thực sự đưa vào prompt (như bản HTML). */
  promptCvChars: 15_000,
} as const;

/** Vercel chặn request lớn hơn khoảng 4,5 MB nên giới hạn thấp hơn cấu hình chung 5 MB. */
export const CV_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
