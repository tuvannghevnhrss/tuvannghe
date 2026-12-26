/** Gợi ý 5 nghề dạng thẻ ngắn từ kết quả Holland và các lựa chọn của người dùng. */
import { CHAT_MODEL } from "@/lib/ai/models";
import { createChatCompletion } from "@/lib/openai";
import { parseCards, type Suggestion } from "@/lib/career/extras";
import { HOLLAND_MAX, HOLLAND_NAMES, HOLLAND_TYPES, type HollandScore } from "@/lib/holland";

export type CareerChoices = { holland: HollandScore; values: string[]; skills: string[]; interests: string[] };

function buildPrompt({ holland, values, skills, interests }: CareerChoices) {
  const list = (items: string[]) => items.join(", ") || "Chưa có dữ liệu";
  return `Gợi ý đúng 5 nghề để người này tìm hiểu tiếp.

Mức độ thích từng nhóm Holland (tối đa ${HOLLAND_MAX}): ${HOLLAND_TYPES.map((type) => `${HOLLAND_NAMES[type]} ${holland[type]}`).join(", ")}
Điều cần ở công việc, quan trọng nhất đứng trước: ${list(values)}
Kỹ năng thích dùng: ${list(skills)}
Nghề đã đánh dấu quan tâm: ${list(interests)}

Trả về JSON: {"cards":[{"job":"","why":"","check":["",""],"start":""}]}
- job: tên một nghề cụ thể bằng tiếng Việt, tối đa 6 từ. Ít nhất 2 nghề không nằm trong danh sách đã đánh dấu.
- why: 1 đến 2 câu, nói rõ nghề này khớp với nhóm sở thích, điều cần hoặc kỹ năng nào ở trên.
- check: đúng 2 câu hỏi nên hỏi người đang làm nghề, về điều có thể không hợp với người này.
- start: một việc nhỏ làm được trong tuần này để hiểu nghề.
Viết giản dị, xưng "bạn". Không nêu mức lương, số liệu thị trường hay nguồn trích dẫn vì không có dữ liệu. Không hứa người này sẽ thành công.`;
}

export async function analyseKnowdell(choices: CareerChoices, userId: string): Promise<Suggestion[]> {
  const chat = await createChatCompletion(
    {
      model: CHAT_MODEL,
      reasoning_effort: "none",
      max_completion_tokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Bạn là chuyên gia hướng nghiệp tại Việt Nam. Luôn trả về JSON hợp lệ." },
        { role: "user", content: buildPrompt(choices) },
      ],
    },
    { route: "career.analyseKnowdell", userId },
  );
  const cards = parseCards(JSON.parse(chat.choices[0]?.message.content ?? "{}").cards);
  if (cards.length < 3) throw new Error("AI_BAD_CARDS");
  return cards;
}

/** Bản chữ của các thẻ, dùng cho trang quản trị và cột knowdell_summary sẵn có. */
export const cardsToMarkdown = (cards: Suggestion[]) =>
  cards.map((card) => `### ${card.job}\n\n${card.why}\n\n${card.check.map((line) => `- ${line}`).join("\n")}\n\n${card.start}`).join("\n\n");
