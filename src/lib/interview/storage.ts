/** Dữ liệu luyện phỏng vấn nằm trên trình duyệt: lựa chọn gần nhất, buổi luyện thử đang làm và kết quả luyện thử. */
import { fallbackExperienceLevels, fallbackRoles } from "@/app/api/interview/_lib/data";
import type { PracticeQuestion } from "./guides";
import type { InterviewAnswerReview, InterviewResultPayload } from "./types";

const RESULT_PREFIX = "interview-local-result:";
const CHOICE_KEY = "interview:choice";
const SET_KEY = "interview:set";
const sessionKey = (id: string) => `interview:session:${id}`;

function read<T>(storage: Storage, key: string): T | null {
  try {
    return JSON.parse(storage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function write(storage: Storage, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn hoặc hết chỗ lưu: buổi luyện vẫn chạy, chỉ không giữ lại được
  }
}

/* ---------- Ngành và cấp bậc đã chọn, dùng chung cho cả ba cách luyện ---------- */
export type Choice = { roleId: number; experienceId: number };
export const DEFAULT_CHOICE: Choice = { roleId: 4, experienceId: 2 };

export function readChoice(): Choice {
  const saved = read<Choice>(localStorage, CHOICE_KEY);
  const valid = fallbackRoles.some((item) => item.id === saved?.roleId) && fallbackExperienceLevels.some((item) => item.id === saved?.experienceId);
  return valid && saved ? saved : DEFAULT_CHOICE;
}
export const saveChoice = (choice: Choice) => write(localStorage, CHOICE_KEY, choice);

/* ---------- Bộ câu tiếp theo, để mỗi buổi khác nhau ---------- */
export const readNextSet = () => Number(read<number>(localStorage, SET_KEY)) || 1;
export const advanceSet = () => write(localStorage, SET_KEY, readNextSet() + 1);

/* ---------- Buổi luyện đang làm ---------- */
export type StoredSession = {
  role: string;
  level: string;
  questions: PracticeQuestion[];
  /** Vì sao không dùng tin tuyển dụng đã dán */
  jobNotice?: "package" | "failed" | null;
  /** Câu đã gõ trước khi đăng nhập */
  draft?: { index: number; text: string };
  /** Các lần trả lời của từng câu, chỉ dùng cho buổi luyện thử */
  attempts?: Record<number, InterviewAnswerReview[]>;
};
export const readSession = (id: string) => read<StoredSession>(sessionStorage, sessionKey(id));
export const saveSession = (id: string, session: StoredSession) => write(sessionStorage, sessionKey(id), session);

/* ---------- Kết quả luyện thử ---------- */
/** Nhận xét viết sẵn mà bản cũ hiện khi AI lỗi. */
const OLD_FAKE_NOTE = "Can them so lieu va ket qua do luong";

/** Kết quả lưu từ bản cũ thiếu vài trường, và có thể là góp ý giả. */
function normalise(result: InterviewResultPayload): InterviewResultPayload {
  return {
    ...result,
    answers: (result.answers ?? []).map((answer) => {
      const fake = answer.weaknesses?.includes(OLD_FAKE_NOTE);
      const weaknesses = fake ? [] : (answer.weaknesses ?? []);
      return {
        ...answer,
        weaknesses,
        tips: fake ? [] : (answer.tips ?? []),
        score: fake ? null : (answer.score ?? null),
        parts: answer.parts ?? [],
        headline: answer.headline ?? weaknesses[0] ?? null,
        quote: answer.quote ?? null,
        improvedAnswer: answer.improvedAnswer ?? null,
        seconds: answer.seconds ?? null,
      };
    }),
  };
}

export const saveLocalInterviewResult = (result: InterviewResultPayload) => write(localStorage, `${RESULT_PREFIX}${result.id}`, result);

export function readLocalInterviewResult(id: string): InterviewResultPayload | null {
  const result = read<InterviewResultPayload>(localStorage, `${RESULT_PREFIX}${id}`);
  return result && normalise(result);
}

export function listLocalInterviewResults(): InterviewResultPayload[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(RESULT_PREFIX))
    .map((key) => readLocalInterviewResult(key.slice(RESULT_PREFIX.length)))
    .filter((result): result is InterviewResultPayload => Boolean(result?.answers?.length))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}
