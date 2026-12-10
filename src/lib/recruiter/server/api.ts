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

type Bucket = "extract" | "analyze" | "rewrite" | "jd" | "test";
type Window = "hour" | "day";

/** Số lượt tối đa mỗi người dùng theo giờ và theo ngày (ngày tính theo giờ Việt Nam). */
export const RATE_LIMITS: Record<Bucket, Partial<Record<Window, number>>> = {
  extract: { hour: 200, day: 500 },
  analyze: { hour: 60, day: 300 },
  rewrite: { hour: 60 },
  jd: { hour: 30 },
  test: { hour: 20 },
};

const WINDOW_MS: Record<Window, number> = { hour: 3_600_000, day: 86_400_000 };

class RateLimitError extends ApiError {
  constructor(
    public readonly retryAfter: number,
    window: Window,
  ) {
    const wait = window === "day" ? `${Math.ceil(retryAfter / 3600)} giờ` : `${Math.ceil(retryAfter / 60)} phút`;
    super(429, "RATE_LIMIT", `Bạn đã dùng hết lượt ${window === "day" ? "trong ngày hôm nay" : "trong giờ này"}. Hãy thử lại sau ${wait}.`);
  }
}

type RouteClient = Awaited<ReturnType<typeof createSupabaseRouteServerClient>>;

/** Gọi hàm Postgres recruiter_hit (xem supabase/migrations/20261209_recruiter_rate_limits.sql). null nếu không dùng được. */
async function hitDatabase(supabase: RouteClient, bucket: Bucket, limit: number, window: Window) {
  try {
    const { data, error } = await supabase.rpc("recruiter_hit", { p_bucket: bucket, p_limit: limit, p_window: window });
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row || typeof row.allowed !== "boolean") return null;
    return { allowed: row.allowed, retryAfter: Number(row.retry_after_seconds) || 60 };
  } catch {
    return null;
  }
}

// Lớp dự phòng khi database lỗi hoặc chưa chạy migration. Bộ nhớ riêng từng instance serverless nên chỉ có tác dụng tương đối.
const memoryHits = new Map<string, number[]>();
let warned = false;

export function resetRateLimits() {
  memoryHits.clear();
  warned = false;
}

function hitMemory(userId: string, bucket: Bucket, window: Window, limit: number, now = Date.now()) {
  const key = `${bucket}:${window}:${userId}`;
  const recent = (memoryHits.get(key) ?? []).filter((t) => now - t < WINDOW_MS[window]);
  if (recent.length >= limit) {
    memoryHits.set(key, recent);
    throw new RateLimitError(Math.ceil((recent[0] + WINDOW_MS[window] - now) / 1000), window);
  }
  recent.push(now);
  memoryHits.set(key, recent);
}

async function checkRateLimit(supabase: RouteClient, userId: string, bucket: Bucket) {
  for (const window of ["hour", "day"] as const) {
    const limit = RATE_LIMITS[bucket][window];
    if (!limit) continue;
    const verdict = await hitDatabase(supabase, bucket, limit, window);
    if (!verdict) {
      // database tạm lỗi thì vẫn cho dùng, nhưng áp giới hạn trong bộ nhớ
      if (!warned) {
        warned = true;
        console.warn("[nhatuyendung] Không gọi được recruiter_hit, dùng giới hạn dự phòng trong bộ nhớ.");
      }
      hitMemory(userId, bucket, window, limit);
    } else if (!verdict.allowed) {
      throw new RateLimitError(verdict.retryAfter, window);
    }
  }
}

/** Bọc một route: bắt buộc đăng nhập, giới hạn lượt, đổi mọi lỗi thành thông báo an toàn. */
export function recruiterRoute(bucket: Bucket, handler: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      const supabase = await createSupabaseRouteServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new ApiError(401, "AUTH_REQUIRED", "Vui lòng đăng nhập.");
      await checkRateLimit(supabase, user.id, bucket);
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
