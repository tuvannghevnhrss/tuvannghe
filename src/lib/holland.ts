/** Tính điểm và đọc kết quả trắc nghiệm Holland. Dùng chung cho bài làm, trang kết quả và API lưu kết quả. */
import type { HollandType } from "@/lib/hollandDescriptions";
import { QUESTIONS } from "@/app/holland/questions";

export const HOLLAND_TYPES: HollandType[] = ["R", "I", "A", "S", "E", "C"];

export const HOLLAND_NAMES: Record<HollandType, string> = {
  R: "Kỹ thuật",
  I: "Nghiên cứu",
  A: "Nghệ thuật",
  S: "Xã hội",
  E: "Quản lý",
  C: "Nghiệp vụ",
};

/** Mỗi nhóm 9 câu, mỗi câu 0–4 điểm. */
export const HOLLAND_MAX = 36;

/** Các nhóm chênh nhau từ mức này trở xuống được coi là gần bằng nhau (ngưỡng tạm, xem lại khi có dữ liệu thật). */
const FLAT_SPREAD = 4;

/** Nhóm cao nhất từ mức này trở xuống nghĩa là trung bình mỗi câu chỉ ở "Không thích": chưa có nhóm nào để gợi ý. */
const LOW_TOP = 9;

/** Mức thích bằng chữ, dễ hiểu hơn con số. Trả lời toàn "Bình thường" (18 điểm) là "Vừa". */
export function interestLevel(points: number): "Cao" | "Vừa" | "Thấp" {
  const ratio = points / HOLLAND_MAX;
  return ratio >= 0.65 ? "Cao" : ratio >= 0.4 ? "Vừa" : "Thấp";
}

export type HollandScore = Record<HollandType, number>;
export type HollandAnswers = Record<number, number>;

export function scoreAnswers(answers: HollandAnswers): HollandScore {
  const score: HollandScore = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  for (const question of QUESTIONS) score[question.trait] += answers[question.id] ?? 0;
  return score;
}

export function isHollandScore(value: unknown): value is HollandScore {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return HOLLAND_TYPES.every((type) => {
    const points = record[type];
    return typeof points === "number" && Number.isInteger(points) && points >= 0 && points <= HOLLAND_MAX;
  });
}

export function readHolland(score: HollandScore) {
  const ranked = HOLLAND_TYPES.map((type) => ({ type, points: score[type] })).sort((a, b) => b.points - a.points);
  const third = ranked[2].points;
  const leading = ranked.filter((item) => item.points >= third);
  // Nói "nghiêng về" một nhóm có mức thích "Thấp" là tự mâu thuẫn, trừ khi mọi nhóm đều thấp
  const liked = leading.filter((item) => interestLevel(item.points) !== "Thấp");
  const top = (liked.length ? liked : leading).map((item) => item.type);
  return {
    ranked,
    /** Tối đa ba nhóm đứng đầu, kèm mọi nhóm bằng điểm với nhóm thứ ba để không loại nhóm nào một cách tùy tiện. */
    top,
    tied: top.length > 3,
    low: ranked[0].points <= LOW_TOP,
    flat: ranked[0].points - ranked[5].points <= FLAT_SPREAD,
    /** Mã ba chữ lưu trong hồ sơ. */
    code: ranked.slice(0, 3).map((item) => item.type).join(""),
  };
}
