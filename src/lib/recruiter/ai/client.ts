/** Gọi các API /api/nhatuyendung/* từ trình duyệt. */
import type { AiResult, JdResult } from "../schema";
import { keyOf, modelOf, type AiConfig } from "./config";
import type { JdInput, JobBrief } from "./prompts";
import { KEY_HEADER } from "./providers";

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Lỗi mà các CV còn lại chắc chắn cũng gặp → dừng "Phân tích tất cả". */
export const STOP_BATCH_CODES = new Set(["KEY_INVALID", "QUOTA", "MODEL_NOT_FOUND", "RATE_LIMIT", "AUTH_REQUIRED"]);

async function post<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", ...init });
  } catch {
    throw new ApiClientError("NETWORK", "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string; message?: string }) | null;
  if (response.ok && data) return data;
  if (response.status === 413) throw new ApiClientError("FILE_TOO_LARGE", "File vượt quá 4 MB.");
  throw new ApiClientError(data?.error ?? "SERVER_ERROR", data?.message ?? "Máy chủ gặp lỗi. Hãy thử lại.");
}

export function extractCv(file: File) {
  const form = new FormData();
  form.set("file", file);
  return post<{ text: string; email: string; phone: string }>("/api/nhatuyendung/extract", { body: form });
}

function aiRequest(config: AiConfig, body: Record<string, unknown>): RequestInit {
  const apiKey = keyOf(config);
  if (!apiKey) throw new ApiClientError("KEY_INVALID", "Chưa nhập API key (Cài đặt → AI).");
  return {
    headers: { "content-type": "application/json", [KEY_HEADER]: apiKey },
    body: JSON.stringify({ ...body, provider: config.provider, model: modelOf(config) }),
  };
}

export async function analyzeCv(config: AiConfig, jd: JobBrief, cvText: string): Promise<AiResult> {
  const { result } = await post<{ result: AiResult }>("/api/nhatuyendung/ai/analyze", aiRequest(config, { jd, cvText }));
  return result;
}

export async function generateJd(config: AiConfig, input: JdInput): Promise<JdResult> {
  const { result } = await post<{ result: JdResult }>("/api/nhatuyendung/ai/jd", aiRequest(config, { input }));
  return result;
}

export async function rewriteMessage(config: AiConfig, text: string): Promise<string> {
  return (await post<{ text: string }>("/api/nhatuyendung/ai/rewrite", aiRequest(config, { text }))).text;
}

export async function testAiKey(config: AiConfig): Promise<void> {
  await post("/api/nhatuyendung/ai/test", aiRequest(config, {}));
}
