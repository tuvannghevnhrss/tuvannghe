import { LISTEN_MODEL, listenCost, VOICE_MODEL, voiceCost } from "@/lib/ai/models";
import { logAiUsage } from "@/lib/ai/usage";
import { NO_ROOM_USAGE, type RoomUsage } from "@/lib/interview/room";
import { DB_MODULE_TYPE } from "../../_lib/access";
import { requireInterviewUser } from "../../_lib/auth";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

const MAX_COUNT = 5_000_000;

/** Số do trình duyệt đếm, chỉ dùng để theo dõi chi phí, nên chỉ cần chặn giá trị vô lý. */
function readUsage(value: unknown): RoomUsage {
  const raw = (value ?? {}) as Record<string, unknown>;
  const count = (key: string) => Math.round(Math.min(MAX_COUNT, Math.max(0, Number(raw[key]) || 0)));
  return Object.fromEntries(Object.keys(NO_ROOM_USAGE).map((key) => [key, count(key)])) as RoomUsage;
}

/** Đóng phòng: ngắt cuộc gọi phía OpenAI và ghi chi phí, mỗi phòng một lần. */
export async function POST(req: Request) {
  const user = await requireInterviewUser().catch(() => null);
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const sessionId = String(body?.session_id ?? "");

  const db = createInterviewSupabaseClient();
  const mine = () => db.from("interview_sessions_v2");
  const { data: room, error } = await mine()
    .select("id, config, created_at")
    .eq("user_id", user.id)
    .eq("module_type", DB_MODULE_TYPE.module3)
    .eq("config->>sessionId", sessionId)
    .maybeSingle();
  if (error) {
    console.error("POST /api/interview/module-3/close:", error);
    return Response.json({ error: "CLOSE_FAILED" }, { status: 500 });
  }
  if (!room) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });

  const { data: closed, error: closeError } = await mine()
    .update({ config: { ...room.config, closed: true } })
    .eq("id", room.id)
    .is("config->>closed", null)
    .select("id");
  if (closeError) {
    console.error("POST /api/interview/module-3/close:", closeError);
    return Response.json({ error: "CLOSE_FAILED" }, { status: 500 });
  }
  if (!closed?.length) return Response.json({ ok: true });

  if (room.config?.callId) {
    // Trình duyệt thường đã ngắt trước, khi đó OpenAI báo không còn cuộc gọi
    await fetch(`https://api.openai.com/v1/realtime/calls/${encodeURIComponent(room.config.callId)}/hangup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    }).catch((hangupError) => console.error("module-3 hangup failed:", hangupError));
  }

  const usage = readUsage(body?.usage);
  const meta = { route: "interview.real", userId: user.id, sessionId, latencyMs: Math.max(0, Date.now() - Date.parse(room.created_at)) || 0, status: "ok" as const };
  await Promise.all([
    logAiUsage({ ...meta, model: VOICE_MODEL, inputTokens: usage.textIn + usage.audioIn, outputTokens: usage.textOut + usage.audioOut, costUsd: voiceCost(usage) }),
    logAiUsage({ ...meta, model: LISTEN_MODEL, inputTokens: 0, outputTokens: 0, costUsd: listenCost(usage.heardSeconds) }),
  ]);
  return Response.json({ ok: true });
}
