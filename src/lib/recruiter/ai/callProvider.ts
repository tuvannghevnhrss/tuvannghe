/**
 * CHỈ CHẠY TRÊN SERVER. Chuyển tiếp một lời gọi tới nhà cung cấp AI bằng key của người dùng.
 * Không lưu, không log prompt / kết quả / key; thông báo lỗi do mình viết, không chép lại lỗi gốc.
 */
import type { ProviderId } from "./providers";

export const PROVIDER_TIMEOUT_MS = 45_000;
// đủ cho cả phần "suy nghĩ" của model và câu trả lời
const MAX_OUTPUT_TOKENS = 8_000;

export type ProviderErrorCode = "KEY_INVALID" | "QUOTA" | "MODEL_NOT_FOUND" | "TIMEOUT" | "PROVIDER_ERROR";

const MESSAGES: Record<ProviderErrorCode, string> = {
  KEY_INVALID: "API key không hợp lệ.",
  QUOTA: "Tài khoản AI đã hết hạn mức hoặc bị giới hạn tốc độ.",
  MODEL_NOT_FOUND: "Không tìm thấy model. Hãy kiểm tra ô Tên model trong Cài đặt.",
  TIMEOUT: "Nhà cung cấp AI phản hồi quá lâu. Hãy thử lại.",
  PROVIDER_ERROR: "Không gọi được AI. Hãy thử lại sau.",
};

const HTTP_STATUS: Record<ProviderErrorCode, number> = {
  KEY_INVALID: 400, // không dùng 401 để khỏi lẫn với hết phiên đăng nhập
  QUOTA: 429,
  MODEL_NOT_FOUND: 400,
  TIMEOUT: 504,
  PROVIDER_ERROR: 502,
};

export class ProviderError extends Error {
  readonly status: number;
  constructor(public readonly code: ProviderErrorCode) {
    super(MESSAGES[code]);
    this.status = HTTP_STATUS[code];
  }
}

export type ProviderCall = { provider: ProviderId; model: string; apiKey: string; prompt: string; json: boolean };

type Request = { url: string; headers: Record<string, string>; body: unknown; read: (data: unknown) => string };

type Part = { text?: string; type?: string; thought?: boolean };

function buildRequest({ provider, model, apiKey, prompt, json }: ProviderCall): Request {
  if (provider === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: { model, max_tokens: MAX_OUTPUT_TOKENS, messages: [{ role: "user", content: prompt }] },
      read: (data) =>
        ((data as { content?: Part[] }).content ?? [])
          .filter((p) => p.type === "text")
          .map((p) => p.text ?? "")
          .join(""),
    };
  }
  if (provider === "gemini") {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      headers: { "x-goog-api-key": apiKey },
      body: {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: json ? { responseMimeType: "application/json" } : {},
      },
      read: (data) =>
        ((data as { candidates?: { content?: { parts?: Part[] } }[] }).candidates?.[0]?.content?.parts ?? [])
          .filter((p) => !p.thought)
          .map((p) => p.text ?? "")
          .join(""),
    };
  }
  return {
    url: "https://api.openai.com/v1/chat/completions",
    headers: { authorization: `Bearer ${apiKey}` },
    body: {
      model,
      messages: [{ role: "user", content: prompt }],
      ...(json ? { response_format: { type: "json_object" } } : {}),
    },
    read: (data) => (data as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? "",
  };
}

function errorCodeFor(status: number, body: string): ProviderErrorCode {
  // Gemini trả 400 khi key sai
  if (status === 401 || status === 403 || (status === 400 && body.includes("API_KEY_INVALID"))) return "KEY_INVALID";
  if (status === 429) return "QUOTA";
  if (status === 404) return "MODEL_NOT_FOUND";
  return "PROVIDER_ERROR";
}

export async function callProvider(call: ProviderCall): Promise<string> {
  const request = buildRequest(call);
  let text: string;
  try {
    const response = await fetch(request.url, {
      method: "POST",
      headers: { "content-type": "application/json", ...request.headers },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      redirect: "error", // không để key đi theo chuyển hướng
      cache: "no-store",
    });
    if (!response.ok) throw new ProviderError(errorCodeFor(response.status, await response.text().catch(() => "")));
    text = request.read(await response.json());
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    const name = err instanceof Error ? err.name : "";
    throw new ProviderError(name === "TimeoutError" || name === "AbortError" ? "TIMEOUT" : "PROVIDER_ERROR");
  }
  if (!text.trim()) throw new ProviderError("PROVIDER_ERROR");
  return text;
}
