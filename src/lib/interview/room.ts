/** Đọc các sự kiện của phòng "Phỏng vấn như thật" thành lời hai bên và số token đã dùng. */
import { addVoiceUsage, NO_VOICE_USAGE, secondsHeard, type ListenUsage, type VoiceUsage } from "@/lib/ai/models";

export type RoomLine = { id: string; role: "ai" | "user"; text: string; final: boolean };
export type RoomUsage = VoiceUsage & { heardSeconds: number };
export type RoomEvent = { type?: string; item_id?: string; delta?: string; transcript?: string; usage?: ListenUsage; response?: { usage?: unknown } };

export const NO_ROOM_USAGE: RoomUsage = { ...NO_VOICE_USAGE, heardSeconds: 0 };

function put(lines: RoomLine[], id: string, role: RoomLine["role"], change: (line: RoomLine) => RoomLine): RoomLine[] {
  return lines.some((line) => line.id === id)
    ? lines.map((line) => (line.id === id ? change(line) : line))
    : [...lines, change({ id, role, text: "", final: false })];
}

/**
 * Lời ứng viên được chép xong sau khi người phỏng vấn đã nói tiếp, nên giữ chỗ ngay
 * lúc họ dứt lời. Nếu không, câu trả lời sẽ bị ghép nhầm sang câu hỏi sau.
 */
export function applyRoomEvent(lines: RoomLine[], event: RoomEvent): RoomLine[] {
  const id = event.item_id;
  if (!id) return lines;
  switch (event.type) {
    case "input_audio_buffer.committed":
      return put(lines, id, "user", (line) => line);
    case "conversation.item.input_audio_transcription.completed":
      return put(lines, id, "user", (line) => ({ ...line, text: (event.transcript ?? "").trim(), final: true }));
    case "conversation.item.input_audio_transcription.failed":
      return lines.filter((line) => line.id !== id);
    case "response.output_audio_transcript.delta":
      return put(lines, id, "ai", (line) => ({ ...line, text: line.text + (event.delta ?? "") }));
    case "response.output_audio_transcript.done":
      return put(lines, id, "ai", (line) => ({ ...line, text: event.transcript || line.text, final: true }));
    default:
      return lines;
  }
}

export function addRoomUsage(total: RoomUsage, event: RoomEvent): RoomUsage {
  if (event.type === "response.done") return { ...addVoiceUsage(total, event.response?.usage), heardSeconds: total.heardSeconds };
  if (event.type === "conversation.item.input_audio_transcription.completed") return { ...total, heardSeconds: total.heardSeconds + (secondsHeard(event.usage) ?? 0) };
  return total;
}
