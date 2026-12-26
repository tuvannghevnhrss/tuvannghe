import { RETAKES_PER_SESSION } from "@/lib/interview/limits";
import type { createInterviewSupabaseClient } from "./supabase";

type Db = ReturnType<typeof createInterviewSupabaseClient>;
/** `calls` tính cả những lần không góp ý được; `rev` đổi sau mỗi lần ghi để hai lời gọi cùng lúc không ghi đè nhau. */
type Retakes = { used: number; calls: number; rev: number };

/** Chặn việc gửi mãi bản ghi trống, vì mỗi lần nghe vẫn tốn tiền. */
const MAX_CALLS = RETAKES_PER_SESSION * 4;
const REV = "config->retakes->>rev";

export class RetakeLimitError extends Error {
  constructor() {
    super("RETAKE_LIMIT");
  }
}

function readRetakes(config: unknown): Retakes {
  const saved = (config as { retakes?: Partial<Retakes> } | null)?.retakes;
  return { used: Number(saved?.used) || 0, calls: Number(saved?.calls) || 0, rev: Number(saved?.rev) || 0 };
}

export function retakesLeft(config: unknown): number {
  const { used, calls } = readRetakes(config);
  return calls >= MAX_CALLS ? 0 : Math.max(0, RETAKES_PER_SESSION - used);
}

/** Đọc rồi ghi, chỉ ghi khi chưa có ai ghi chen vào; có thì đọc lại và làm lại. */
async function change(db: Db, sessionId: string, next: (now: Retakes) => Omit<Retakes, "rev">): Promise<number> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await db.from("interview_sessions_v2").select("config").eq("id", sessionId).single();
    if (error) throw error;
    const now = readRetakes(data.config);
    const config = { ...data.config, retakes: { ...next(now), rev: now.rev + 1 } };
    const update = db.from("interview_sessions_v2").update({ config }).eq("id", sessionId);
    const { data: saved, error: saveError } = await (now.rev ? update.eq(REV, String(now.rev)) : update.is(REV, null)).select("id");
    if (saveError) throw saveError;
    if (saved?.length) return retakesLeft(config);
  }
  throw new Error("RETAKE_COUNT_BUSY");
}

/** Trừ một lần quay lại rồi mới gọi AI. Không góp ý được thì trả lại lần đó. */
export async function withRetake<T>(db: Db, sessionId: string, run: () => Promise<T>): Promise<{ value: T; left: number }> {
  const left = await change(db, sessionId, (now) => {
    if (now.used >= RETAKES_PER_SESSION || now.calls >= MAX_CALLS) throw new RetakeLimitError();
    return { used: now.used + 1, calls: now.calls + 1 };
  });
  try {
    return { value: await run(), left };
  } catch (runError) {
    await change(db, sessionId, (now) => ({ used: Math.max(0, now.used - 1), calls: now.calls })).catch((error) => console.error("retake refund failed:", error));
    throw runError;
  }
}
