import { createHash } from "crypto";
import { allPracticeTexts } from "@/lib/interview/practiceSet";
import { speakText, toVoice } from "../../_lib/speech";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

export const maxDuration = 60;

const BUCKET = "interview-audio";
/** Dừng trước khi máy chủ hết giờ; gọi lại thì làm tiếp phần còn thiếu */
const STOP_AFTER_MS = 30_000;

function textHash(text: string, voice: string) {
  return createHash("sha256").update(`${text}:${voice}`).digest("hex").slice(0, 16);
}

/**
 * POST /api/interview/tts/seed
 * Pre-generates TTS for all fixed questions and uploads to cache.
 * Protected by SEED_SECRET header.
 *
 * Body (optional): { voice: "shimmer" | "coral" | "alloy" }
 */
export async function POST(req: Request) {
  const secret = req.headers.get("x-seed-secret");
  if (secret !== process.env.SEED_SECRET) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return Response.json({ error: "OPENAI_API_KEY not set" }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const voice = toVoice(body?.voice);
  const startedAt = Date.now();

  const allTexts = allPracticeTexts();
  const supabase = createInterviewSupabaseClient();

  // ── Check which texts are already cached ─────────────────────────────────
  const hashes = allTexts.map((t) => textHash(t, voice));
  const { data: existing } = await supabase
    .from("interview_tts_cache")
    .select("text_hash")
    .eq("voice", voice)
    .in("text_hash", hashes);

  const cachedHashes = new Set((existing ?? []).map((r) => r.text_hash));
  const toGenerate = allTexts.filter((t) => !cachedHashes.has(textHash(t, voice)));

  if (toGenerate.length === 0) {
    return Response.json({ message: "All questions already cached", total: allTexts.length, generated: 0 });
  }

  // ── Generate missing TTS in batches of 5 ─────────────────────────────────
  const BATCH = 5;
  let generated = 0;
  const errors: string[] = [];

  for (let i = 0; i < toGenerate.length && Date.now() - startedAt < STOP_AFTER_MS; i += BATCH) {
    const batch = toGenerate.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (text) => {
        const hash = textHash(text, voice);
        const storagePath = `tts/${voice}/${hash}.wav`;
        try {
          const buf = await speakText(text, voice, { route: "interview.seed" });
          if (!buf) throw new Error("SPEECH_FAILED");
          const { error: uploadErr } = await supabase.storage
            .from(BUCKET)
            .upload(storagePath, buf, { contentType: "audio/wav", upsert: true });
          if (uploadErr) throw uploadErr;

          await supabase
            .from("interview_tts_cache")
            .upsert({ text_hash: hash, voice, storage_path: storagePath }, { onConflict: "text_hash,voice" });

          generated++;
        } catch (err) {
          errors.push(`${text.slice(0, 50)}... — ${String(err)}`);
        }
      })
    );
  }

  return Response.json({
    total: allTexts.length,
    alreadyCached: cachedHashes.size,
    generated,
    remaining: toGenerate.length - generated,
    errors: errors.length ? errors : undefined,
  });
}
