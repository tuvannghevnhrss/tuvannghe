/** Các bước hướng nghiệp và bước nên làm tiếp. Dùng chung cho Hồ sơ và Tài khoản. */

export type JourneyFlags = {
  hasHolland: boolean;
  hasBundle: boolean;
  hasKnowdell: boolean;
  hasCompare: boolean;
  hasPlan: boolean;
  hasDecision: boolean;
};

export function journeySteps(flags: JourneyFlags) {
  return [
    { label: "Trắc nghiệm Holland", done: flags.hasHolland },
    { label: "Điều quan trọng với bạn", done: flags.hasKnowdell },
    { label: "So sánh 3 nghề", done: flags.hasCompare },
    { label: "Kế hoạch 30 ngày", done: flags.hasPlan },
  ];
}

export function nextJourneyStep(flags: JourneyFlags) {
  if (!flags.hasHolland)
    return {
      title: "Bắt đầu với trắc nghiệm Holland",
      description: "54 câu, khoảng 10 phút, miễn phí. Bạn sẽ biết nhóm nghề nào hợp với sở thích của mình.",
      ctaLabel: "Làm trắc nghiệm",
      ctaHref: "/holland/quiz",
    };
  if (!flags.hasBundle)
    return {
      title: "Từ nhóm nghề đến một nghề cụ thể",
      description: "Trọn bộ hướng nghiệp giúp bạn làm rõ điều mình cần, so sánh 3 nghề và lên lịch thử trong 30 ngày.",
      ctaLabel: "Xem trọn bộ",
      ctaHref: "/pricing",
    };
  if (!flags.hasKnowdell)
    return {
      title: "Chọn điều quan trọng với bạn",
      description: "Chọn 10 giá trị, 10 kỹ năng và 20 nghề bạn quan tâm. Kết quả được dùng trong bảng so sánh nghề.",
      ctaLabel: "Bắt đầu chọn",
      ctaHref: "/knowdell",
    };
  if (!flags.hasCompare)
    return {
      title: "So sánh 3 nghề bạn đang cân nhắc",
      description: "Chấm từng nghề theo những điều quan trọng với bạn.",
      ctaLabel: "So sánh nghề",
      ctaHref: "/profile?step=compare",
    };
  if (!flags.hasPlan)
    return {
      title: "Thử một nghề trong 30 ngày",
      description: "Chọn một nghề trong bảng so sánh để tạo kế hoạch gồm bốn việc.",
      ctaLabel: "Chọn nghề để thử",
      ctaHref: "/profile?step=compare",
    };
  if (!flags.hasDecision)
    return {
      title: "Làm tiếp kế hoạch 30 ngày",
      description: "Làm từng việc, ghi lại điều học được, rồi quyết định đi tiếp hay đổi hướng.",
      ctaLabel: "Mở kế hoạch",
      ctaHref: "/profile?step=plan",
    };
  return {
    title: "Luyện phỏng vấn cho nghề bạn chọn",
    description: "Trả lời câu hỏi theo ngành và nhận góp ý cho từng câu.",
    ctaLabel: "Luyện phỏng vấn",
    ctaHref: "/interview",
  };
}
