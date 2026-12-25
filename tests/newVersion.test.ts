/** Các quy tắc mới: giá và nâng cấp, chấm điểm Holland, trọn bộ hướng nghiệp, so sánh nghề, góp ý phỏng vấn. */
import { describe, expect, it } from "vitest";
import { QUESTIONS } from "../src/app/holland/questions";
import { buildCriteria, buildPlan30, parseCompare, summarise } from "../src/lib/career/compare";
import { nextJourneyStep } from "../src/lib/career/journey";
import { INTERVIEW_PACKAGES, PRICES } from "../src/lib/constants";
import { hasCareerBundle } from "../src/lib/entitlements";
import { HOLLAND_MAX, HOLLAND_TYPES, isHollandScore, readHolland, scoreAnswers } from "../src/lib/holland";
import { pickFocus, toAnswerReview } from "../src/lib/interview/review";
import { amountDue } from "../src/lib/pricing";

const NOW = new Date("2026-12-24T08:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("giá", () => {
  it("Holland miễn phí, trọn bộ 90.000 đ", () => {
    expect(PRICES.holland).toBe(0);
    expect(PRICES.knowdell).toBe(90_000);
  });

  it("nâng cấp trong 7 ngày chỉ trả phần chênh lệch", () => {
    const [starter, pro] = INTERVIEW_PACKAGES;
    expect(amountDue("interview_pro", [], NOW)).toBe(pro.price);
    expect(amountDue("interview_pro", [{ product: "interview_starter", paid_at: daysAgo(6) }], NOW)).toBe(pro.price - starter.price);
    expect(amountDue("interview_pro", [{ product: "interview_starter", paid_at: daysAgo(8) }], NOW)).toBe(pro.price);
  });

  it("gói bằng hoặc cao hơn, sản phẩm khác, và đơn thiếu ngày đều không được trừ", () => {
    expect(amountDue("interview_pro", [{ product: "interview_premium", paid_at: daysAgo(1) }], NOW)).toBe(PRICES.interview_pro);
    expect(amountDue("interview_pro", [{ product: "knowdell", paid_at: daysAgo(1) }], NOW)).toBe(PRICES.interview_pro);
    expect(amountDue("interview_pro", [{ product: "interview_starter" }], NOW)).toBe(PRICES.interview_pro);
  });
});

describe("trọn bộ hướng nghiệp", () => {
  it.each([
    [["knowdell"], true],
    [["interview_pro"], true],
    [["interview_premium"], true],
    [["interview_starter"], false],
    [["holland"], false],
    [[], false],
  ])("%j → %s", (products, expected) => expect(hasCareerBundle(products)).toBe(expected));
});

describe("Holland", () => {
  it("mỗi nhóm 9 câu, mã câu không trùng", () => {
    for (const type of HOLLAND_TYPES) expect(QUESTIONS.filter((q) => q.trait === type).length, type).toBe(9);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(54);
  });

  it("cộng điểm đúng nhóm", () => {
    const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.trait === "S" ? 4 : 0]));
    expect(scoreAnswers(all)).toEqual({ R: 0, I: 0, A: 0, S: HOLLAND_MAX, E: 0, C: 0 });
  });

  it("giữ mọi nhóm bằng điểm với nhóm thứ ba", () => {
    const result = readHolland({ R: 30, I: 25, A: 20, S: 20, E: 5, C: 1 });
    expect(result.top).toEqual(["R", "I", "A", "S"]);
    expect(result.tied).toBe(true);
    expect(result.flat).toBe(false);
  });

  it("nhận ra kết quả chưa phân hóa", () => expect(readHolland({ R: 18, I: 18, A: 17, S: 17, E: 16, C: 16 }).flat).toBe(true));

  it("từ chối điểm gửi lên sai", () => {
    expect(isHollandScore({ R: 1, I: 1, A: 1, S: 1, E: 1, C: 1 })).toBe(true);
    expect(isHollandScore({ R: 99, I: 1, A: 1, S: 1, E: 1, C: 1 })).toBe(false);
    expect(isHollandScore({ R: "1", I: 1, A: 1, S: 1, E: 1, C: 1 })).toBe(false);
    expect(isHollandScore(null)).toBe(false);
  });
});

describe("so sánh nghề và kế hoạch 30 ngày", () => {
  const criteria = buildCriteria([{ id: "v1", label: "Tự chủ" }]);

  it("bỏ qua dữ liệu sai định dạng", () => {
    expect(parseCompare(null).jobs).toEqual(["", "", ""]);
    expect(parseCompare({ jobs: [" Kế toán ", 5], ratings: { interest: ["fit", "hack"] } })).toEqual({
      jobs: ["Kế toán", "", ""],
      ratings: { interest: ["fit", "unknown", "unknown"] },
    });
  });

  it("dòng chưa biết trở thành câu cần hỏi", () => {
    const [first] = summarise(parseCompare({ jobs: ["Kế toán"], ratings: { interest: ["fit"], skills: ["ok"] } }), criteria);
    expect(first.points).toBe(3);
    expect(first.unknown).toHaveLength(criteria.length - 2);
  });

  it("bốn việc, hạn tính theo ngày ở Việt Nam", () => {
    const plan = buildPlan30("Kế toán", ["Thu nhập"], new Date("2026-12-24T18:00:00Z")); // đã sang 25/12 ở Việt Nam
    expect(plan.map((item) => item.deadline)).toEqual(["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-24"]);
    expect(plan[1].what).toContain("Thu nhập");
    for (const item of plan) expect(item.what.startsWith(item.stem)).toBe(true);
  });
});

describe("bước nên làm tiếp", () => {
  const none = { hasHolland: false, hasBundle: false, hasKnowdell: false, hasCompare: false, hasPlan: false, hasDecision: false };
  it("Holland trước, rồi mới giới thiệu trọn bộ", () => {
    expect(nextJourneyStep(none).ctaHref).toBe("/holland/quiz");
    expect(nextJourneyStep({ ...none, hasHolland: true }).ctaHref).toBe("/pricing");
    expect(nextJourneyStep({ ...none, hasHolland: true, hasBundle: true }).ctaHref).toBe("/knowdell");
  });
});

describe("góp ý phỏng vấn", () => {
  it("chọn câu điểm thấp nhất có góp ý", () => {
    const answers = [
      toAnswerReview("A", "nói A", { score: 80, weaknesses: ["x"] }),
      toAnswerReview("B", "nói B", { score: "55", weaknesses: ["y"], raw_ai_json: { improved_answer: " Nói lại " } }),
      toAnswerReview("C", "", { score: 10, weaknesses: ["z"] }),
    ];
    expect(pickFocus(answers)?.question).toBe("B");
    expect(pickFocus(answers)?.improvedAnswer).toBe("Nói lại");
    expect(pickFocus([])).toBeNull();
  });
});
