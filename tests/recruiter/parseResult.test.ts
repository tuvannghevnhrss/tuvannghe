import { describe, expect, it } from "vitest";
import { maskKey, modelOf, parseAiConfig } from "../../src/lib/recruiter/ai/config";
import { AiResultError, parseAiResult } from "../../src/lib/recruiter/ai/parseResult";
import { buildAnalyzePrompt } from "../../src/lib/recruiter/ai/prompts";
import { findDuplicates, resultToForm, toCandidateFields } from "../../src/lib/recruiter/analysis";
import { candidate } from "./fixtures";

const json = '{"ho_ten":"Nguyễn An","diem_phu_hop":82,"xep_loai":"A","tom_tat":"Phù hợp","diem_manh":["B2B","Giao tiếp"]}';

describe("parseAiResult", () => {
  it.each([
    ["JSON thuần", json],
    ["trong khối ```json", "```json\n" + json + "\n```"],
    ["có chữ thừa trước và sau", `Đây là đánh giá:\n${json}\nHy vọng giúp ích!`],
    ["dấu phẩy thừa", json.replace('"Giao tiếp"]', '"Giao tiếp",],')
      .replace("],}", "]}")],
    ["ngoặc kép cong", json.replace(/"/g, (_, i: number) => (i % 2 ? "”" : "“"))],
  ])("đọc được: %s", (_, text) => {
    expect(parseAiResult(text)).toMatchObject({ ho_ten: "Nguyễn An", diem_phu_hop: 82, xep_loai: "A" });
  });

  it.each([
    ["Không tìm thấy JSON", "Xin lỗi, tôi không giúp được."],
    ["không đúng định dạng", "{ diem_phu_hop: }"],
    ["diem_phu_hop", '{"tom_tat":"x"}'],
    ["tom_tat", '{"diem_phu_hop":50}'],
    ["từ 0 đến 100", '{"diem_phu_hop":"cao","tom_tat":"x"}'],
  ])("báo lỗi rõ ràng: %s", (message, text) => {
    expect(() => parseAiResult(text)).toThrow(AiResultError);
    expect(() => parseAiResult(text)).toThrow(message);
  });
});

describe("duyệt kết quả", () => {
  const result = parseAiResult(json);

  it("điền sẵn biểu mẫu, quyết định chỉ là gợi ý theo xếp loại", () => {
    const form = resultToForm(result, { phone: "0912345678", email: "an@x.vn" });
    expect(form).toMatchObject({ fullName: "Nguyễn An", phone: "0912345678", status: "Đạt sàng lọc", strengths: "- B2B\n- Giao tiếp" });
    expect(resultToForm(parseAiResult('{"ho_ten":"Không có trong CV","diem_phu_hop":30,"tom_tat":"x"}'), { phone: "", email: "" }))
      .toMatchObject({ fullName: "", status: "Lưu pool", aiGrade: "C" });
  });

  it("chỉ giữ lý do khi loại hoặc lưu pool", () => {
    const form = { ...resultToForm(result, { phone: "", email: "" }), reason: "ghi dở" };
    expect(toCandidateFields(form, result).reason).toBe("");
    expect(toCandidateFields({ ...form, status: "Loại", aiScore: "" }, result)).toMatchObject({ reason: "ghi dở", aiScore: null });
  });

  it("phát hiện trùng theo SĐT chuẩn hóa hoặc email, bỏ qua hồ sơ đã xóa", () => {
    const list = [
      candidate("1", { phone: "+84 912.345.678" }),
      candidate("2", { email: "An@X.vn" }),
      candidate("3", { phone: "0912345678", hidden: true }),
      candidate("4"),
    ];
    expect(findDuplicates(list, "0912 345 678", "an@x.vn ").map((c) => c.id)).toEqual(["1", "2"]);
    expect(findDuplicates(list, "", "")).toEqual([]);
  });
});

describe("prompt và cấu hình", () => {
  it("prompt cấm tiêu chí phân biệt đối xử và cắt CV ở 15.000 ký tự", () => {
    const prompt = buildAnalyzePrompt({ title: "Sales" }, "a".repeat(15_000) + "PHẦN-DƯ");
    expect(prompt).toContain("KHÔNG dùng tuổi, giới tính, quê quán, tình trạng hôn nhân, ngoại hình, tôn giáo");
    expect(prompt).toContain("=== JD: Sales () ===");
    expect(prompt).not.toContain("PHẦN-DƯ");
  });

  it("mặc định copy-dán, bật che PII; mỗi hãng một key", () => {
    expect(parseAiConfig(null)).toMatchObject({ mode: "copy", maskPII: true });
    expect(parseAiConfig("hỏng{")).toMatchObject({ mode: "copy", maskPII: true });
    const config = parseAiConfig(JSON.stringify({ mode: "api", provider: "openai", keys: { anthropic: "sk-ant-123456" } }));
    expect(config.keys.openai).toBeUndefined();
    expect(modelOf(config)).toBe("gpt-6-luna");
    expect(maskKey("sk-ant-abcd")).toBe("••••abcd");
  });
});
