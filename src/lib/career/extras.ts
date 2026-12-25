/** Các phần của hồ sơ hướng nghiệp lưu chung trong cột career_profiles.knowdell: thẻ gợi ý, ghi chú kế hoạch, quyết định. */
import type { SupabaseClient } from "@supabase/supabase-js";

export type Suggestion = { job: string; why: string; check: string[]; start: string };
export type Suggestions = { cards: Suggestion[]; basis: string };
export type DecisionChoice = "go" | "switch" | "help";
export type Decision = { job: string; choice: DecisionChoice; reason: string; at: string };

export const DECISION_CHOICES: DecisionChoice[] = ["go", "switch", "help"];
export const MAX_NOTE = 2000;

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Đọc các thẻ nghề từ DB hoặc từ AI; thẻ thiếu tên nghề hoặc lý do bị bỏ. */
export function parseCards(raw: unknown): Suggestion[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(record)
    .map((item) => ({
      job: text(item.job, 80),
      why: text(item.why, 400),
      check: (Array.isArray(item.check) ? item.check : []).map((line) => text(line, 200)).filter(Boolean).slice(0, 2),
      start: text(item.start, 300),
    }))
    .filter((item) => item.job && item.why)
    .slice(0, 5);
}

export function parseSuggestions(raw: unknown): Suggestions | null {
  const data = record(raw);
  const cards = parseCards(data.cards);
  return cards.length ? { cards, basis: text(data.basis, 80) } : null;
}

export function parseNotes(raw: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(record(raw)).flatMap(([id, note]) => (text(note, MAX_NOTE) ? [[id, text(note, MAX_NOTE)]] : [])));
}

export function parseDecision(raw: unknown): Decision | null {
  const data = record(raw);
  const choice = DECISION_CHOICES.find((item) => item === data.choice);
  const job = text(data.job, 80);
  return choice && job ? { job, choice, reason: text(data.reason, MAX_NOTE), at: text(data.at, 40) } : null;
}

/** Sửa một phần của career_profiles.knowdell, giữ nguyên phần còn lại. Đọc lỗi thì không ghi, để khỏi xóa dữ liệu cũ. */
export async function patchKnowdell(
  supabase: SupabaseClient,
  userId: string,
  patch: (current: Record<string, unknown>) => Record<string, unknown>,
  columns: Record<string, unknown> = {},
) {
  const { data, error } = await supabase.from("career_profiles").select("knowdell").eq("user_id", userId).maybeSingle();
  if (error) return error;
  const current = record(data?.knowdell);
  const { error: saveError } = await supabase
    .from("career_profiles")
    .upsert({ user_id: userId, ...columns, knowdell: { ...current, ...patch(current) }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return saveError;
}
