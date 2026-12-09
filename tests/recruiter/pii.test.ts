import { describe, expect, it } from "vitest";
import { findContacts, maskPII, normalizePhone } from "../../src/lib/recruiter/pii";

describe("pii", () => {
  it.each([
    "0912345678",
    "0912 345 678",
    "0912.345.678",
    "091-234-5678",
    "+84912345678",
    "+84 912 345 678",
    "(+84) 912 345 678",
    "84912345678",
    "+84 (0) 912 345 678",
    "02838223344",
  ])("che và trích SĐT %s", (phone) => {
    const text = `Điện thoại: ${phone}.`;
    expect(maskPII(text)).toContain("[SĐT]");
    expect(maskPII(text)).not.toMatch(/\d{3}/);
    expect(findContacts(text).phone).toMatch(/^0\d{9,10}$/);
  });

  it("chuẩn hóa SĐT để so trùng", () => {
    expect(normalizePhone("+84 912.345.678")).toBe("0912345678");
    expect(normalizePhone("0912 345 678")).toBe("0912345678");
    expect(normalizePhone("")).toBe("");
  });

  it("che email và trích email đầu tiên", () => {
    const text = "Liên hệ: an.nguyen+cv@mail.com.vn hoặc phụ@x.io";
    expect(findContacts(text).email).toBe("an.nguyen+cv@mail.com.vn");
    expect(maskPII(text)).toContain("[EMAIL]");
    expect(maskPII(text)).not.toContain("an.nguyen");
  });

  it("che CCCD 12 số và CMND 9 số, không nhận nhầm thành SĐT", () => {
    for (const id of ["079201001234", "023456789", "312345678"]) {
      expect(maskPII(`Số CCCD: ${id}`)).toBe("Số CCCD: [SỐ GIẤY TỜ]");
      expect(findContacts(`Số CCCD: ${id}`).phone).toBe("");
    }
  });

  it("che ngày sinh đầy đủ nhưng giữ mốc tháng/năm", () => {
    expect(maskPII("Ngày sinh: 05/09/1998")).toBe("Ngày sinh: [NGÀY]");
    expect(maskPII("DOB 5-9-2001")).toBe("DOB [NGÀY]");
    const experience = "01/2020 - 12/2023: Nhân viên; 03.2019 - 11.2019: Thực tập, quản lý 15 khách hàng";
    expect(maskPII(experience)).toBe(experience);
    expect(findContacts(experience).phone).toBe("");
  });

  it("không nuốt thêm số đứng sau SĐT", () => {
    expect(findContacts("0912345678 2 năm kinh nghiệm").phone).toBe("0912345678");
    expect(findContacts("0912345678\n1990").phone).toBe("0912345678");
  });
});
