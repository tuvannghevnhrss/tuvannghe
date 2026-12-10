// @vitest-environment jsdom
/** Trang /privacy: nội dung phải khớp với hành vi thật của phân hệ (hằng số, mặc định). */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage, { metadata } from "../../src/app/privacy/page";
import { DEFAULT_RETENTION_MONTHS, RETENTION_OPTIONS } from "../../src/lib/recruiter/constants";
import { DEFAULT_AI_CONFIG } from "../../src/lib/recruiter/ai/config";

afterEach(cleanup);

describe("trang quyền riêng tư", () => {
  it("công khai, cho phép index, đúng địa chỉ", () => {
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe("/privacy");
  });

  it("có đủ các mục chính và nói rõ phạm vi", () => {
    render(<PrivacyPage />);
    for (const name of [/Ai chịu trách nhiệm/, /Dữ liệu ứng viên được lưu ở đâu/, /đi qua máy chủ/i, /nhà cung cấp AI/i, /Sao lưu và chia sẻ/, /Giữ dữ liệu bao lâu/i, /Quyền của ứng viên/i]) {
      expect(screen.getByRole("heading", { name })).toBeTruthy();
    }
    expect(screen.getByText(/chỉ nói về/).textContent).toContain("phân hệ Nhà tuyển dụng");
  });

  it("thời hạn lưu trong trang khớp với mặc định và lựa chọn của ứng dụng", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text).toContain(`mặc định ${DEFAULT_RETENTION_MONTHS} tháng`);
    expect(RETENTION_OPTIONS.join(", ")).toBe("6, 12, 24, 36");
    expect(text).toContain("chọn 6, 12, 24 hoặc 36 tháng");
  });

  it("lời hứa về việc che thông tin cá nhân trước khi gửi AI khớp với cấu hình mặc định", () => {
    expect(DEFAULT_AI_CONFIG.maskPII).toBe(true);
    render(<PrivacyPage />);
    expect(document.body.textContent).toContain("che SĐT, email, số giấy tờ và ngày sinh");
  });

  it("không hứa những điều không đúng (không tự xóa, không lưu key)", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("không tự xóa dữ liệu");
    expect(text).toContain("không được lưu");
    expect(text).toContain("không hoàn tác được");
  });
});
