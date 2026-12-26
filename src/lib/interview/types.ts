export type InterviewModuleId = "module-1" | "module-2" | "module-3";

/** Một ý cần có trong câu trả lời, và câu trả lời đã có ý đó chưa. */
export type AnswerPart = { title: string; ok: boolean; note: string };

export type InterviewAnswerReview = {
  question: string;
  transcript: string;
  /** Điều chính cần biết về câu trả lời. */
  headline: string | null;
  parts: AnswerPart[];
  /** Đoạn nguyên văn nên sửa. */
  quote: string | null;
  /** Gợi ý nói lại, viết từ chính câu trả lời của người dùng. */
  improvedAnswer: string | null;
  /** Giây; null nếu trả lời bằng cách gõ. */
  seconds: number | null;
  /** Góp ý dạng cũ, lưu trước khi có `parts`. */
  weaknesses: string[];
  tips: string[];
  score: number | null;
};

export type InterviewResultPayload = {
  id: string;
  /** Buổi luyện để quay lại làm tiếp; kết quả cũ không có. */
  sessionId?: string;
  moduleId: InterviewModuleId;
  role: string;
  level: string;
  createdAt?: string;
  answers?: InterviewAnswerReview[];
  /** Phỏng vấn thử: còn được quay lại mấy lần; không có thì buổi này không quay lại được. */
  retakesLeft?: number;
};

export type ProgressPayload = {
  missing: { title: string; count: number; total: number } | null;
  questions: { question: string; times: number; ready: boolean; missing: string | null }[];
  sessions: { id: string; moduleId: InterviewModuleId; role: string; level: string; createdAt: string; done: boolean; answered: number; ready: number; weak: number[] }[];
};
