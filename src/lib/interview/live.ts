/** Buổi phỏng vấn thử đang diễn ra, giữ trên trình duyệt để tải lại trang không mất. */
export type LiveTurn = { order: number; question: string; audio_base64: string | null; audio_mime: string };
export type LiveAnswer = { question: string; transcript: string; seconds: number | null };
export type LiveSession = {
  roleName: string;
  experienceLevelName: string;
  interviewType: string;
  voice: string;
  totalTurns: number;
  /** null: đã trả lời hết, chỉ còn chờ góp ý */
  turn: LiveTurn | null;
  answers: LiveAnswer[];
  /** Khách chọn quay hình (true) hoặc chỉ ghi tiếng (false); chưa có là chưa hỏi */
  camera?: boolean;
};

const key = (id: string) => `interview:live:${id}`;

export function readLive(id: string): LiveSession | null {
  try {
    return JSON.parse(sessionStorage.getItem(key(id)) ?? "null") as LiveSession | null;
  } catch {
    return null;
  }
}

export function saveLive(id: string, session: LiveSession) {
  try {
    sessionStorage.setItem(key(id), JSON.stringify(session));
  } catch {
    // Hết chỗ lưu: buổi vẫn chạy tiếp, chỉ không mở lại được nếu tải lại trang
  }
}
