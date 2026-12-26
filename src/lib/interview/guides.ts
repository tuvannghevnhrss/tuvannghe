/** Mỗi loại câu hỏi có điều người phỏng vấn muốn biết và các ý nên có. Dùng để gợi ý trước khi nói và để góp ý sau khi nói. */
export type QuestionKind = "intro" | "motive" | "weakness" | "story" | "case" | "ask" | "general";

export type PracticeQuestion = { content: string; kind: QuestionKind };

export type Guide = {
  wants: string;
  ideas: { title: string; hint: string }[];
  /** Độ dài nên nói, tính bằng giây */
  target: [number, number];
};

export const GUIDES: Record<QuestionKind, Guide> = {
  intro: {
    wants: "Bạn là ai và vì sao hợp với vị trí này. Họ không cần nghe lại toàn bộ CV.",
    ideas: [
      { title: "Bạn đang làm hoặc học gì", hint: "Một câu ngắn là đủ." },
      { title: "Kinh nghiệm gần nhất", hint: "Chọn một việc sát với vị trí này." },
      { title: "Điểm mạnh kèm bằng chứng", hint: "Nói một việc cho thấy điểm mạnh đó." },
      { title: "Vì sao bạn ở đây", hint: "Nối sang vị trí đang ứng tuyển." },
    ],
    target: [45, 75],
  },
  motive: {
    wants: "Bạn có tìm hiểu công việc này không, và bạn có định gắn bó không.",
    ideas: [
      { title: "Điều bạn thích ở công việc", hint: "Nói về việc làm hằng ngày." },
      { title: "Điều bạn biết về nơi này", hint: "Một chi tiết cho thấy bạn đã tìm hiểu." },
      { title: "Bạn mang lại điều gì", hint: "Một kỹ năng hoặc việc bạn đã làm được." },
      { title: "Bạn muốn phát triển thế nào", hint: "Nói về một, hai năm tới." },
    ],
    target: [45, 75],
  },
  weakness: {
    wants: "Bạn có hiểu mình không, và có thật sự sửa điều chưa tốt không.",
    ideas: [
      { title: "Một điểm mạnh", hint: "Chọn điểm mạnh công việc này cần." },
      { title: "Ví dụ cho điểm mạnh", hint: "Một việc bạn đã làm." },
      { title: "Một điểm yếu thật", hint: "Tránh nói “tôi quá cầu toàn”." },
      { title: "Bạn đang sửa thế nào", hint: "Kể việc đang làm và thay đổi đã thấy." },
    ],
    target: [60, 90],
  },
  story: {
    wants: "Bạn thật sự làm được gì, và bạn có hiểu việc mình làm tạo ra điều gì không.",
    ideas: [
      { title: "Bối cảnh", hint: "Việc đó diễn ra ở đâu, khi nào?" },
      { title: "Phần của bạn", hint: "Bạn chịu trách nhiệm điều gì?" },
      { title: "Bạn đã làm gì", hint: "Kể hai hoặc ba việc cụ thể." },
      { title: "Kết quả", hint: "Điều gì thay đổi? Có con số càng tốt." },
    ],
    target: [60, 90],
  },
  case: {
    wants: "Cách bạn suy nghĩ khi gặp việc khó. Không cần đúng ngay, nhưng cần có thứ tự.",
    ideas: [
      { title: "Hỏi lại để hiểu rõ", hint: "Bạn cần biết thêm điều gì?" },
      { title: "Việc làm đầu tiên", hint: "Bạn bắt đầu từ đâu và vì sao?" },
      { title: "Các bước tiếp theo", hint: "Nói hai hoặc ba bước, có người liên quan." },
      { title: "Biết là đã ổn", hint: "Bạn kiểm tra kết quả bằng cách nào?" },
    ],
    target: [60, 90],
  },
  ask: {
    wants: "Bạn quan tâm thật đến công việc hay chỉ cần một chỗ làm.",
    ideas: [
      { title: "Hỏi về công việc", hint: "Ví dụ: tháng đầu tiên tôi sẽ làm gì?" },
      { title: "Hỏi về đội nhóm", hint: "Ví dụ: tôi sẽ làm việc với ai nhiều nhất?" },
      { title: "Hỏi về cách đánh giá", hint: "Ví dụ: sau thử việc, thế nào là làm tốt?" },
    ],
    target: [20, 45],
  },
  general: {
    wants: "Câu trả lời đúng điều được hỏi và có bằng chứng từ việc bạn đã làm.",
    ideas: [
      { title: "Đúng câu hỏi", hint: "Trả lời thẳng ngay câu đầu." },
      { title: "Có ví dụ thật", hint: "Chọn một việc bạn đã trải qua." },
      { title: "Phần của bạn", hint: "Nói rõ bạn đã làm gì." },
      { title: "Kết quả", hint: "Điều gì thay đổi sau đó?" },
    ],
    target: [60, 90],
  },
};

export const isQuestionKind = (value: unknown): value is QuestionKind => typeof value === "string" && Object.hasOwn(GUIDES, value);
export const toKind = (value: unknown): QuestionKind => (isQuestionKind(value) ? value : "general");

const NUMBER_WORDS = ["không", "một", "hai", "ba", "bốn", "năm"];
export const inWords = (count: number) => NUMBER_WORDS[count] ?? String(count);

export function lengthNote(seconds: number, [min, max]: [number, number]): string {
  if (seconds < min) return "Hơi ngắn, bạn có thể thêm chi tiết.";
  if (seconds > max + 30) return "Hơi dài, người nghe dễ mất ý chính.";
  return "Vừa đủ.";
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
