import type { PracticeQuestion, QuestionKind } from "./guides";

/** Bộ 5 câu cho một buổi: giới thiệu, động lực, kể việc đã làm, tình huống của nghề, hỏi lại nhà tuyển dụng. */
type Level = "new" | "staff" | "lead";
const levelOf = (experienceId: number): Level => (experienceId <= 2 ? "new" : experienceId <= 4 ? "staff" : "lead");

const INTRO: Record<Level, string[]> = {
  new: ["Hãy giới thiệu ngắn gọn về bản thân.", "Hãy kể về bạn trong khoảng một phút."],
  staff: ["Hãy giới thiệu bản thân và công việc gần đây nhất của bạn.", "Hãy tóm tắt quá trình làm việc của bạn trong khoảng một phút."],
  lead: ["Hãy giới thiệu bản thân và đội ngũ gần nhất bạn phụ trách.", "Hãy tóm tắt chặng đường quản lý của bạn trong khoảng một phút."],
};

const SECOND: Record<Level, [string, QuestionKind][]> = {
  new: [
    ["Vì sao bạn muốn làm vị trí này?", "motive"],
    ["Điểm mạnh và điểm yếu của bạn là gì?", "weakness"],
    ["Vì sao bạn chọn công ty chúng tôi mà không phải nơi khác?", "motive"],
  ],
  staff: [
    ["Vì sao bạn muốn chuyển sang vị trí này?", "motive"],
    ["Điểm mạnh và điểm yếu của bạn trong công việc là gì?", "weakness"],
    ["Điều gì ở công ty chúng tôi khiến bạn muốn ứng tuyển?", "motive"],
  ],
  lead: [
    ["Vì sao bạn muốn dẫn dắt đội ngũ ở công ty chúng tôi?", "motive"],
    ["Điểm mạnh và điểm yếu của bạn khi quản lý là gì?", "weakness"],
    ["Điều gì khiến bạn muốn rời vị trí hiện tại để đến đây?", "motive"],
  ],
};

const STORY: Record<Level, string[]> = {
  new: [
    "Hãy kể về một việc bạn đã làm mà bạn thấy tự hào.",
    "Hãy kể về một lần bạn làm việc nhóm và có người không đồng ý với bạn.",
    "Hãy kể về một lần bạn phải tự học điều mới trong thời gian ngắn.",
    "Hãy kể về một lần bạn làm sai và đã sửa thế nào.",
  ],
  staff: [
    "Hãy kể về kết quả công việc bạn tự hào nhất.",
    "Hãy kể về một lần bạn không đồng ý với cấp trên hoặc đồng nghiệp.",
    "Hãy kể về một lần bạn phải làm nhiều việc gấp cùng lúc.",
    "Hãy kể về một sai sót trong công việc và cách bạn xử lý.",
  ],
  lead: [
    "Hãy kể về một thay đổi bạn đã dẫn dắt đội ngũ thực hiện.",
    "Hãy kể về một lần bạn giúp nhân viên làm chưa tốt tiến bộ lên.",
    "Hãy kể về một quyết định khó bạn phải đưa ra khi chưa đủ thông tin.",
    "Hãy kể về một lần đội của bạn không đạt mục tiêu.",
  ],
};

/** Tình huống theo ngành, hỏi “bạn sẽ làm gì” để người chưa đi làm cũng trả lời được. */
const CASES: Record<number, string[]> = {
  1: [
    "Trưởng phòng cần tuyển gấp nhưng chưa rõ cần người thế nào. Bạn sẽ làm gì trước?",
    "Ứng viên phù hợp nhất đòi mức lương cao hơn ngân sách. Bạn xử lý thế nào?",
    "Hai nhân viên mâu thuẫn và cùng tìm đến bạn. Bạn bắt đầu từ đâu?",
  ],
  2: [
    "Cuối tháng, số công nợ của bạn lệch với phòng kinh doanh. Bạn kiểm tra gì trước?",
    "Bạn thấy một khoản chi thiếu chứng từ khi sắp khóa sổ. Bạn sẽ làm gì?",
    "Quản lý cần báo cáo ngay chiều nay nhưng số liệu chưa đủ. Bạn xử lý thế nào?",
  ],
  3: [
    "Khách hàng thích sản phẩm nhưng cứ hẹn lại tuần sau. Bạn sẽ làm gì?",
    "Khách nói giá của bạn cao hơn bên khác. Bạn trả lời thế nào?",
    "Còn một tuần hết tháng mà bạn mới đạt 70% chỉ tiêu. Bạn ưu tiên việc gì?",
  ],
  4: [
    "Bài đăng nhiều người xem nhưng ít người mua. Bạn sẽ kiểm tra điều gì trước?",
    "Ngân sách quảng cáo bị cắt gần một nửa. Bạn giữ lại phần nào và vì sao?",
    "Một bình luận chê sản phẩm đang được chia sẻ nhiều. Bạn sẽ làm gì?",
  ],
  5: [
    "Tính năng vừa phát hành bị lỗi và khách đang phàn nàn. Bạn làm gì trước?",
    "Bạn được giao phần việc dùng công nghệ chưa từng học. Bạn bắt đầu thế nào?",
    "Yêu cầu thay đổi khi bạn đã làm được một nửa. Bạn xử lý thế nào?",
  ],
  6: [
    "Khách gọi đến rất bực vì lỗi cũ lặp lại lần thứ ba. Bạn sẽ nói và làm gì?",
    "Khách yêu cầu một điều trái quy định công ty. Bạn trả lời thế nào?",
    "Nhiều khách cùng chờ một lúc. Bạn chọn ai để xử lý trước?",
  ],
  7: [
    "Ba phòng ban cùng nhờ bạn một việc gấp trong buổi sáng. Bạn sắp xếp thế nào?",
    "Nhà cung cấp báo không giao kịp đồ cho sự kiện ngày mai. Bạn sẽ làm gì?",
    "Bạn phát hiện một hồ sơ quan trọng bị thất lạc. Bạn bắt đầu từ đâu?",
  ],
  8: [
    "Đơn hàng quan trọng có thể giao trễ hai ngày. Bạn sẽ làm gì trước?",
    "Số hàng trong kho không khớp với phần mềm. Bạn kiểm tra thế nào?",
    "Nhà cung cấp báo tăng giá ngay trước mùa cao điểm. Bạn xử lý thế nào?",
  ],
  9: [
    "Một phương án đầu tư lời cao nhưng dễ thiếu tiền mặt. Bạn đánh giá thế nào?",
    "Chi phí tháng này vượt ngân sách 20%. Bạn tìm nguyên nhân từ đâu?",
    "Người nghe không rành tài chính. Bạn giải thích một rủi ro cho họ thế nào?",
  ],
  10: [
    "Khách gửi yêu cầu rất chung chung và cần gấp. Bạn sẽ hỏi lại điều gì?",
    "Khách bác toàn bộ thiết kế sát ngày bàn giao. Bạn xử lý thế nào?",
    "Bạn và người viết nội dung không thống nhất về ý tưởng. Bạn sẽ làm gì?",
  ],
  11: [
    "Bộ phận kinh doanh muốn ký gấp hợp đồng có điều khoản bất lợi. Bạn sẽ làm gì?",
    "Bạn được hỏi một vấn đề pháp lý mình chưa chắc. Bạn trả lời thế nào?",
    "Đối tác không đồng ý với điều khoản công ty cần giữ. Bạn đề xuất gì?",
  ],
  12: [
    "Giờ cao điểm thiếu hai người trong ca. Bạn sắp xếp thế nào?",
    "Khách không hài lòng và nói to trước nhiều người. Bạn sẽ làm gì?",
    "Phòng khách đặt chưa dọn xong khi khách đã đến. Bạn xử lý thế nào?",
  ],
};

const ASK = "Bạn có câu hỏi nào cho chúng tôi không?";
export const SET_LIMIT = 1000;
const pick = <T,>(items: T[], set: number) => items[set % items.length];

/** `set` là số thứ tự bộ câu: 0 là bộ hay gặp nhất, các số sau xoay vòng để mỗi buổi khác nhau. */
export function buildPracticeSet(roleId: number, experienceId: number, set = 0): PracticeQuestion[] {
  const level = levelOf(experienceId);
  const [second, secondKind] = pick(SECOND[level], set);
  return [
    { content: pick(INTRO[level], set), kind: "intro" },
    { content: second, kind: secondKind },
    { content: pick(STORY[level], set), kind: "story" },
    { content: pick(CASES[roleId] ?? CASES[7], set), kind: "case" },
    { content: ASK, kind: "ask" },
  ];
}

/** Mọi câu có thể gặp, để tạo sẵn giọng đọc. */
export const allPracticeTexts = (): string[] => [
  ...new Set([...Object.values(INTRO), ...Object.values(STORY), ...Object.values(CASES)].flat().concat(Object.values(SECOND).flat().map(([text]) => text), ASK)),
];
