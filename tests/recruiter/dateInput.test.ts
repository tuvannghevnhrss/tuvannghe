import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDateInput, formatTimeInput, parseDateInput, parseTimeInput } from "../../src/lib/recruiter/dateInput";

const ok = (value: string) => ({ ok: true, value });
const bad = { ok: false, reason: "invalid" };
const empty = { ok: false, reason: "empty" };

describe("parseDateInput", () => {
  it.each([
    ["8/12/2026", "2026-12-08"],
    ["08/12/2026", "2026-12-08"],
    ["08-12-2026", "2026-12-08"],
    ["8.12.2026", "2026-12-08"],
    ["8 12 2026", "2026-12-08"],
    ["08122026", "2026-12-08"],
    ["  1/2/2027 ", "2027-02-01"],
    ["2026-12-08", "2026-12-08"],
    ["2026-1-5", "2026-01-05"],
    ["29/02/2028", "2028-02-29"],
  ])("nhận %s", (text, iso) => expect(parseDateInput(text)).toEqual(ok(iso)));

  it.each(["31/02/2026", "29/02/2027", "32/01/2026", "0/1/2026", "1/13/2026", "1/1/1899", "1/1/2101", "8/12", "8/12/26", "12-08-26", "abc", "1/1/2026/5", "20261208x"])(
    "từ chối %s",
    (text) => expect(parseDateInput(text)).toEqual(bad),
  );

  it("chuỗi rỗng là 'để trống', không phải lỗi", () => {
    expect(parseDateInput("")).toEqual(empty);
    expect(parseDateInput("   ")).toEqual(empty);
  });

  it("08/12 là ngày 8 tháng 12 (không phải 12 tháng 8, dù trình duyệt tiếng Anh)", () => {
    expect(parseDateInput("08/12/2026")).toEqual(ok("2026-12-08"));
    expect(parseDateInput("12/08/2026")).toEqual(ok("2026-08-12"));
  });
});

describe("formatDateInput", () => {
  it("luôn dd/mm/yyyy", () => {
    expect(formatDateInput("2026-12-08")).toBe("08/12/2026");
    expect(formatDateInput("2026-01-05 09:00:00")).toBe("05/01/2026");
  });
  it("giá trị lạ cho chuỗi rỗng", () => {
    for (const text of ["", "08/12/2026", "abc"]) expect(formatDateInput(text)).toBe("");
  });
  it("gõ rồi định dạng lại ra đúng ngày ban đầu", () => {
    for (const iso of ["2026-12-08", "2028-02-29", "2027-01-01"]) {
      const parsed = parseDateInput(formatDateInput(iso));
      expect(parsed).toEqual(ok(iso));
    }
  });
});

describe("parseTimeInput", () => {
  it.each([
    ["9:30", "09:30"],
    ["09:30", "09:30"],
    ["9h30", "09:30"],
    ["9.30", "09:30"],
    ["14h", "14:00"],
    ["14:", "14:00"],
    ["0930", "09:30"],
    ["9", "09:00"],
    ["00:00", "00:00"],
    ["23:59", "23:59"],
  ])("nhận %s", (text, value) => expect(parseTimeInput(text)).toEqual(ok(value)));

  it.each(["24:00", "9:60", "25", "9:5", "9pm", "abc", "12:30:00", "1:2:3"])("từ chối %s", (text) => expect(parseTimeInput(text)).toEqual(bad));

  it("rỗng và định dạng", () => {
    expect(parseTimeInput("")).toEqual(empty);
    expect(formatTimeInput("09:30")).toBe("09:30");
    expect(formatTimeInput("9:30 PM")).toBe("");
  });
});

describe("không còn ô ngày/giờ theo ngôn ngữ trình duyệt trong phân hệ", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(name) ? [path] : [];
    });
  const sources = ["src/components/recruiter", "src/app/nhatuyendung"]
    .flatMap((dir) => files(join(process.cwd(), dir)))
    .filter((path) => !path.endsWith("DateInput.tsx"));

  it("quét được các file giao diện", () => expect(sources.length).toBeGreaterThan(20));

  it.each(sources.map((path) => [path.slice(process.cwd().length + 1).replace(/\\/g, "/"), path]))("%s", (_, path) => {
    const code = readFileSync(path, "utf8");
    expect(code).not.toMatch(/type=["'{]\s*["']?(date|time|datetime-local|month|week)\b/);
    // ô nhập dùng type={biến} phải không nhận giá trị date/time
    expect(code).not.toMatch(/type=\{type\}[\s\S]{0,40}value=\{value\(/);
  });
});
