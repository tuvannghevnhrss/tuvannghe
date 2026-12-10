/** Tách JSON khỏi câu trả lời của AI rồi kiểm tra bằng zod. */
import { aiResultSchema, jdResultSchema, type AiResult, type JdResult } from "../schema";

export class AiResultError extends Error {}

const BAD_JSON = "Kết quả không đúng định dạng JSON. Hãy copy toàn bộ câu trả lời của AI.";

export function extractJson(text: string): unknown {
  const body = text.replace(/```json|```/gi, "");
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new AiResultError("Không tìm thấy JSON trong kết quả.");
  const json = body.slice(start, end + 1);
  try {
    return JSON.parse(json);
  } catch {
    try {
      // lỗi hay gặp khi copy từ khung chat: dấu phẩy thừa, ngoặc kép cong
      return JSON.parse(json.replace(/,\s*([}\]])/g, "$1").replace(/[“”]/g, '"'));
    } catch {
      throw new AiResultError(BAD_JSON);
    }
  }
}

const REQUIRED = [
  ["diem_phu_hop", "điểm phù hợp"],
  ["tom_tat", "tóm tắt"],
] as const;

export function parseJdResult(text: string): JdResult {
  const raw = extractJson(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new AiResultError(BAD_JSON);
  const parsed = jdResultSchema.safeParse(raw);
  if (!parsed.success) throw new AiResultError(BAD_JSON);
  const jd = parsed.data;
  if (!jd.title.trim()) throw new AiResultError("Kết quả thiếu tên vị trí (title).");
  if (!jd.requirements_required.length && !jd.summary.trim()) throw new AiResultError("Kết quả không có nội dung JD (thiếu yêu cầu bắt buộc và tóm tắt).");
  return jd;
}

export function parseAiResult(text: string): AiResult {
  const raw = extractJson(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new AiResultError(BAD_JSON);
  const record = raw as Record<string, unknown>;
  const missing = REQUIRED.filter(([key]) => record[key] === undefined || record[key] === null || record[key] === "");
  if (missing.length) {
    throw new AiResultError(`Kết quả thiếu trường: ${missing.map(([key, label]) => `${label} (${key})`).join(", ")}.`);
  }
  const parsed = aiResultSchema.safeParse(record);
  if (!parsed.success) throw new AiResultError("Điểm phù hợp (diem_phu_hop) phải là số từ 0 đến 100.");
  return parsed.data;
}
