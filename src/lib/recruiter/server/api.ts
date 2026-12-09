/**
 * CHỈ CHẠY TRÊN SERVER. Phần chung của các route /api/nhatuyendung/*:
 * kiểm tra đăng nhập, giới hạn lượt gọi, phản hồi không cache.
 * Cố ý không ghi log gì: request chứa CV và API key.
 */
import { NextResponse } from "next/server";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";
import { ProviderError } from "../ai/callProvider";
import { API_KEY_PATTERN, KEY_HEADER } from "../ai/providers";

export function reply(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const invalidInput = (message = "Dữ liệu gửi lên không hợp lệ.") => new ApiError(400, "INVALID_INPUT", message);

const HOUR = 3_600_000;
export const RATE_LIMITS = { extract: 200, analyze: 60, rewrite: 60, test: 20 } as const;

// TODO giai đoạn 2: chuyển sang Supabase/Upstash — bộ nhớ này riêng cho từng instance serverless.
const hits = new Map<string, number[]>();

export function resetRateLimits() {
  hits.clear();
}

function checkRateLimit(userId: string, bucket: keyof typeof RATE_LIMITS, now = Date.now()) {
  const key = `${bucket}:${userId}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= RATE_LIMITS[bucket]) {
    hits.set(key, recent);
    const wait = Math.ceil((recent[0] + HOUR - now) / 1000);
    throw new RateLimitError(wait);
  }
  recent.push(now);
  hits.set(key, recent);
}

class RateLimitError extends ApiError {
  constructor(public readonly retryAfter: number) {
    super(429, "RATE_LIMIT", `Bạn đã dùng hết lượt trong giờ này. Hãy thử lại sau ${Math.ceil(retryAfter / 60)} phút.`);
  }
}

/** Bọc một route: bắt buộc đăng nhập, giới hạn lượt, đổi mọi lỗi thành thông báo an toàn. */
export function recruiterRoute(bucket: keyof typeof RATE_LIMITS, handler: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      const supabase = await createSupabaseRouteServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new ApiError(401, "AUTH_REQUIRED", "Vui lòng đăng nhập.");
      checkRateLimit(user.id, bucket);
      return reply(await handler(req));
    } catch (err) {
      if (err instanceof RateLimitError) {
        return reply({ error: err.code, message: err.message }, err.status, { "Retry-After": String(err.retryAfter) });
      }
      if (err instanceof ApiError || err instanceof ProviderError) {
        return reply({ error: err.code, message: err.message }, err.status);
      }
      return reply({ error: "SERVER_ERROR", message: "Máy chủ gặp lỗi. Hãy thử lại." }, 500);
    }
  };
}

export function readApiKey(req: Request): string {
  const key = req.headers.get(KEY_HEADER)?.trim() ?? "";
  if (!key) throw invalidInput("Chưa nhập API key (Cài đặt → AI).");
  if (!API_KEY_PATTERN.test(key)) throw new ApiError(400, "KEY_INVALID", "API key không hợp lệ.");
  return key;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw invalidInput();
  }
}
