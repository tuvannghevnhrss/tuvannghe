import { toKind, type PracticeQuestion } from "@/lib/interview/guides";
import { getFallbackQuestions } from "./data";

type SessionConfig = {
  questions?: { content?: unknown; kind?: unknown }[];
  session_meta?: { roleId?: number; difficultyLevelId?: number; experienceLevelId?: number };
} | null;

/** Câu hỏi của một buổi đã lưu. Buổi mở trước khi có bộ 5 câu vẫn dùng ngân hàng cũ. */
export function sessionQuestions(config: SessionConfig): PracticeQuestion[] {
  if (config?.questions?.length) return config.questions.map((item) => ({ content: String(item.content ?? ""), kind: toKind(item.kind) }));
  const meta = config?.session_meta ?? {};
  return getFallbackQuestions(meta.roleId ?? 1, meta.difficultyLevelId ?? 2, meta.experienceLevelId ?? 3)
    .slice(0, 8)
    .map((item) => ({ content: item.content, kind: "general" }));
}
