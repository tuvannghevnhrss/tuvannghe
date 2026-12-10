/** Soạn JD bằng AI: chuyển kết quả thành các ô của form Vị trí, và cảnh báo yêu cầu phân biệt đối xử (kiểm tra cục bộ, độc lập với AI). */
import type { JdResult } from "./schema";

export type JdFormFields = { title: string; department: string; description: string; requirements: string; criteriaText: string };

const bullets = (list: string[]) => list.map((x) => `- ${x.replace(/^[-•*·\s]+/, "").trim()}`).filter((x) => x !== "- ").join("\n");

/** Điền vào form: mô tả = tóm tắt + trách nhiệm + quyền lợi; yêu cầu tách rõ BẮT BUỘC / ƯU TIÊN để AI chấm CV chuẩn hơn. */
export function jdToFormFields(result: JdResult, department = ""): JdFormFields {
  const description = [
    result.summary.trim(),
    result.responsibilities.length ? `Trách nhiệm:\n${bullets(result.responsibilities)}` : "",
    result.benefits.length ? `Quyền lợi:\n${bullets(result.benefits)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const requirements = [
    `BẮT BUỘC:\n${bullets(result.requirements_required)}`,
    result.requirements_preferred.length ? `ƯU TIÊN:\n${bullets(result.requirements_preferred)}` : "",
  ]
    .filter((part) => !part.endsWith(":\n"))
    .filter(Boolean)
    .join("\n");
  return {
    title: result.title.trim(),
    department,
    description,
    requirements,
    criteriaText: result.interview_criteria.map((c) => c.trim()).filter(Boolean).join("\n"),
  };
}

const L = "(?<![\\p{L}\\p{N}])";
const R = "(?![\\p{L}\\p{N}])";

const RULES: { reason: string; pattern: RegExp }[] = [
  {
    reason: "giới tính",
    pattern: new RegExp(
      `${L}(nữ giới|nam giới|giới tính|nam\\s*/\\s*nữ|nữ|ưu tiên nam|chỉ nhận nam|nhân viên nam|ứng viên nam|ứng viên nữ|nhân viên nữ)${R}`,
      "iu",
    ),
  },
  { reason: "độ tuổi", pattern: new RegExp(`(dưới|trên|không quá|tối đa)\\s*\\d{2}\\s*tuổi|\\d{2}\\s*[-–]\\s*\\d{2}\\s*tuổi|${L}độ tuổi${R}|${L}sinh năm${R}`, "iu") },
  { reason: "ngoại hình", pattern: new RegExp(`${L}(ngoại hình|ưa nhìn|chiều cao|cân nặng|xinh đẹp|đẹp trai|ngoại hình ưa nhìn)${R}`, "iu") },
  { reason: "quê quán / nơi cư trú theo vùng miền", pattern: new RegExp(`${L}(quê quán|hộ khẩu|người miền (bắc|nam|trung)|gốc (hà nội|sài gòn))${R}`, "iu") },
  { reason: "tình trạng hôn nhân / gia đình", pattern: new RegExp(`${L}(độc thân|chưa kết hôn|chưa có gia đình|tình trạng hôn nhân|chưa có con|mang thai)${R}`, "iu") },
  { reason: "tôn giáo", pattern: new RegExp(`${L}(tôn giáo|theo đạo)${R}`, "iu") },
];

/** Cảnh báo cho các yêu cầu có thể phân biệt đối xử trong mô tả người dùng nhập. */
export function discriminationWarnings(text: string): string[] {
  return RULES.filter((r) => r.pattern.test(text)).map(
    (r) => `Mô tả của bạn có yêu cầu liên quan đến ${r.reason}. Không nên dùng làm tiêu chí tuyển chọn; hãy thay bằng năng lực, kinh nghiệm, kỹ năng.`,
  );
}
