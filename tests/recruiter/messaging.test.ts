import { describe, expect, it } from "vitest";
import { buildRewritePrompt } from "../../src/lib/recruiter/ai/prompts";
import { gmailUrl, mailtoUrl, missingFields, sentLogContent, zaloUrl } from "../../src/lib/recruiter/messaging";
import { maskReversible } from "../../src/lib/recruiter/pii";

describe("link gửi tin", () => {
  it("mailto giữ @ và dùng xuống dòng CRLF", () => {
    expect(mailtoUrl(" an@x.vn ", "Mời PV & hẹn", "Dòng 1\nDòng 2")).toBe(
      `mailto:an@x.vn?subject=${encodeURIComponent("Mời PV & hẹn")}&body=${encodeURIComponent("Dòng 1\r\nDòng 2")}`,
    );
    expect(mailtoUrl("an@x.vn", "s", "")).toBe("mailto:an@x.vn?subject=s");
  });

  it("địa chỉ lạ không chèn thêm được tham số", () => {
    expect(mailtoUrl("a@x.vn?bcc=evil@x.vn", "s", "b")).not.toContain("?bcc=");
    expect(new URL(gmailUrl("a@x.vn&bcc=evil@x.vn", "s", "b")).searchParams.get("bcc")).toBeNull();
  });

  it("Gmail và Zalo", () => {
    const url = new URL(gmailUrl("an@x.vn", "Tiêu đề", "Nội dung"));
    expect([url.searchParams.get("to"), url.searchParams.get("su"), url.searchParams.get("body")]).toEqual(["an@x.vn", "Tiêu đề", "Nội dung"]);
    expect(zaloUrl("+84 912.345.678")).toBe("https://zalo.me/0912345678");
    expect(zaloUrl("123")).toBe("");
  });

  it("liệt kê chỗ còn thiếu và nội dung ghi lịch sử", () => {
    expect(missingFields("[giờ PV], [ngày PV]", "lại [giờ PV] và [ghi chú riêng]")).toEqual(["giờ PV", "ngày PV"]);
    expect(sentLogContent({ name: "Mời PV", channel: "Email" }, "a".repeat(400))).toBe(`Mời PV (Email): ${"a".repeat(300)}`);
    expect(sentLogContent(undefined, "xin chào")).toBe("Tin tự soạn: xin chào");
  });
});

describe("viết lại bằng AI có che thông tin", () => {
  const body = "Hẹn bạn Thứ Ba, 08/12/2026. Gọi 0912 345 678 hoặc hr@acme.vn. Nhắc lại: 0912 345 678.";

  it("che trước khi gửi và trả lại đúng chỗ", () => {
    const { masked, restore } = maskReversible(body);
    expect(buildRewritePrompt(masked)).not.toMatch(/0912|hr@acme|08\/12/);
    expect(restore(masked)).toBe(body);
    expect(restore("Gọi [TT2] / [TT1] trước [TT3] nhé")).toContain("0912 345 678");
  });

  it("AI làm mất mã thì báo, không trả nội dung thiếu thông tin", () => {
    expect(maskReversible(body).restore("Hẹn bạn nhé!")).toBeNull();
  });
});
