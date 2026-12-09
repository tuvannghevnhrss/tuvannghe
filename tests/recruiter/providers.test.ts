import { describe, expect, it } from "vitest";
import { modelOf, parseAiConfig } from "../../src/lib/recruiter/ai/config";
import { defaultModelOf, MODEL_PATTERN, PROVIDER_IDS, PROVIDERS } from "../../src/lib/recruiter/ai/providers";

describe("danh sách model đề xuất", () => {
  it.each(PROVIDER_IDS)("%s: 2–3 model hợp lệ, không trùng, có nhãn, mặc định là model đầu", (id) => {
    const { models } = PROVIDERS[id];
    expect(models.length).toBeGreaterThanOrEqual(2);
    expect(models.length).toBeLessThanOrEqual(3);
    expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
    for (const m of models) {
      expect(MODEL_PATTERN.test(m.id)).toBe(true);
      expect(m.label && m.hint).toBeTruthy();
    }
    expect(models[0].hint).toBe("Nhanh, rẻ");
    expect(defaultModelOf(id)).toBe(models[0].id);
  });

  it("model người dùng đã lưu được giữ nguyên dù không còn trong danh sách", () => {
    const config = parseAiConfig(JSON.stringify({ mode: "api", provider: "openai", models: { openai: "gpt-cu-da-bo" } }));
    expect(modelOf(config)).toBe("gpt-cu-da-bo");
    expect(modelOf(parseAiConfig(JSON.stringify({ provider: "gemini" })))).toBe("gemini-3.5-flash-lite");
  });

  it("tên model chứa ký tự đổi đường dẫn bị từ chối", () => {
    for (const bad of ["", " gpt", "../x", "a/b", "a b", "-x", "x".repeat(101)]) expect(MODEL_PATTERN.test(bad)).toBe(false);
  });
});
