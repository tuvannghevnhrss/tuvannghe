/** Bài Holland đang làm, lưu trên trình duyệt để tải lại trang hay đăng nhập giữa chừng không mất bài. */
import { QUESTIONS } from "@/app/holland/questions";
import type { HollandAnswers } from "@/lib/holland";

const KEY = "holland:answers:v2";

export function readHollandAnswers(): HollandAnswers {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    const answers: HollandAnswers = {};
    for (const { id } of QUESTIONS) {
      const value = raw[id];
      if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 4) answers[id] = value;
    }
    return answers;
  } catch {
    return {};
  }
}

export function writeHollandAnswers(answers: HollandAnswers) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(answers));
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn làm bài được, chỉ không giữ lại khi tải lại trang
  }
}

export function clearHollandAnswers() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // bỏ qua
  }
}

export const isHollandDone = (answers: HollandAnswers) => QUESTIONS.every(({ id }) => id in answers);
