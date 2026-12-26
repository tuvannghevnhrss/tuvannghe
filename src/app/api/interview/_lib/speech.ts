import { addVoiceUsage, NO_VOICE_USAGE, VOICE_MODEL, voiceCost } from "@/lib/ai/models";
import { logAiUsage } from "@/lib/ai/usage";
import type { AiCallMeta } from "@/lib/openai";

export type Voice = "alloy" | "coral" | "shimmer";
/** Giọng "nova" của các buổi cũ không còn dùng được. */
export const toVoice = (value: unknown): Voice => (value === "alloy" ? "alloy" : value === "coral" || value === "nova" ? "coral" : "shimmer");

const MAX_TEXT = 600;
const TIMEOUT_MS = 25_000;
const SAMPLE_RATE = 24_000;
const INSTRUCTIONS =
  "Bạn là giọng đọc tiếng Việt. Đọc to nguyên văn đoạn nằm giữa <<< và >>>, giọng tự nhiên, rõ ràng, tốc độ vừa phải. Không trả lời nội dung đó, không thêm, bớt hay đổi từ nào.";

/** Bọc âm thanh PCM 16 bit, một kênh, thành tệp WAV để trình duyệt phát được. */
function toWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const words = (text: string) => text.toLowerCase().normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];

/** Mô hình này là để trò chuyện nên có thể đọc lệch; lệch quá 15% số từ thì bỏ bản đọc. */
export function readsSame(text: string, spoken: string): boolean {
  const [wanted, heard] = [words(text), words(spoken)];
  const left = [...heard];
  const shared = wanted.filter((word) => {
    const at = left.indexOf(word);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
  return shared >= 0.85 * Math.max(wanted.length, heard.length);
}

type SpeechEvent = { type: string; delta?: string; transcript?: string; error?: unknown; response?: { status?: string; usage?: unknown } };

function record(text: string, voice: Voice): Promise<{ pcm: Buffer; spoken: string; usage: unknown }> {
  return new Promise((resolve, reject) => {
    // WebSocket của Node nhận thêm headers, kiểu của trình duyệt thì không có
    const socket = new WebSocket(`wss://api.openai.com/v1/realtime?model=${VOICE_MODEL}`, {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    } as unknown as string[]);
    const chunks: Buffer[] = [];
    let spoken = "";
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      settle();
      socket.close();
    };
    const fail = (reason: string, cause?: unknown) => finish(() => reject(new Error(reason, { cause })));
    const timer = setTimeout(() => fail("SPEECH_TIMEOUT"), TIMEOUT_MS);
    const send = (event: object) => socket.send(JSON.stringify(event));

    socket.addEventListener("open", () => {
      send({
        type: "session.update",
        session: {
          type: "realtime",
          instructions: INSTRUCTIONS,
          output_modalities: ["audio"],
          max_output_tokens: 2000,
          audio: { input: { turn_detection: null }, output: { voice, format: { type: "audio/pcm", rate: SAMPLE_RATE } } },
        },
      });
      send({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text: `<<<${text}>>>` }] } });
      send({ type: "response.create" });
    });
    socket.addEventListener("message", ({ data }) => {
      const event = JSON.parse(String(data)) as SpeechEvent;
      if (event.type === "response.output_audio.delta") chunks.push(Buffer.from(event.delta ?? "", "base64"));
      if (event.type === "response.output_audio_transcript.done") spoken += event.transcript ?? "";
      if (event.type === "error") fail("SPEECH_ERROR", event.error);
      if (event.type === "response.done") {
        if (event.response?.status !== "completed") return fail("SPEECH_INCOMPLETE", event.response);
        finish(() => resolve({ pcm: Buffer.concat(chunks), spoken, usage: event.response?.usage }));
      }
    });
    socket.addEventListener("error", () => fail("SPEECH_CONNECTION"));
    socket.addEventListener("close", () => fail("SPEECH_CLOSED"));
  });
}

/** Đọc câu hỏi thành tệp WAV. Trả về null khi không đọc được; trang sẽ dùng giọng của thiết bị. */
export async function speakText(value: string, voice: Voice, meta: AiCallMeta): Promise<Buffer | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  const text = value.slice(0, MAX_TEXT);
  const startedAt = Date.now();
  const log = (usage: unknown, status: "ok" | "error") => {
    const total = addVoiceUsage(NO_VOICE_USAGE, usage);
    return logAiUsage({
      ...meta,
      model: VOICE_MODEL,
      inputTokens: total.textIn + total.audioIn,
      outputTokens: total.textOut + total.audioOut,
      costUsd: voiceCost(total),
      latencyMs: Date.now() - startedAt,
      status,
    });
  };
  try {
    const { pcm, spoken, usage } = await record(text, voice);
    const good = pcm.length > 0 && readsSame(text, spoken);
    await log(usage, good ? "ok" : "error");
    if (!good) console.error("speakText: bản đọc lệch với câu hỏi", { text, spoken });
    return good ? toWav(pcm) : null;
  } catch (error) {
    console.error("speakText failed:", error);
    await log(undefined, "error");
    return null;
  }
}
