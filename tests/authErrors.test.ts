import { describe, expect, it } from "vitest";
import { translateAuthError } from "../src/lib/auth/authErrors";

describe("translateAuthError", () => {
  it.each([
    ["Invalid login credentials", "không đúng"],
    ["Email not confirmed", "chưa được xác nhận"],
    ["email rate limit exceeded", "chờ vài phút"],
    ["For security purposes, you can only request this after 52 seconds.", "chờ vài phút"],
    ["Error sending confirmation email", "chưa gửi được email"],
    ["Password should be at least 6 characters.", "chưa đủ mạnh"],
    ["Email link is invalid or has expired", "hết hạn"],
  ])("%s", (raw, expected) => {
    expect(translateAuthError(raw)).toContain(expected);
  });

  it("giữ nguyên lỗi chưa biết", () => {
    expect(translateAuthError("Boom")).toBe("Đã có lỗi xảy ra: Boom");
  });
});
