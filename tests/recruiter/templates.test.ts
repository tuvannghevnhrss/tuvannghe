import { describe, expect, it } from "vitest";
import { aiResultSchema } from "../../src/lib/recruiter/schema";
import { buildMessageVars, defaultTemplates, fillTemplate } from "../../src/lib/recruiter/templates";
import { candidate, dataset, job } from "./fixtures";

const settings = { ...dataset().settings, companyName: "ACME", currentUserName: "Lan" };

describe("mẫu tin", () => {
  it("điền ngày giờ phỏng vấn kèm thứ", () => {
    const vars = buildMessageVars(
      candidate("1", { fullName: "Nguyễn Văn An", jobTitle: "Kế toán", interviewDate: "2026-12-08", interviewTime: "09:30" }),
      job("J", { department: "Tài chính" }),
      settings,
    );
    expect(fillTemplate("{ten_goi} - {gio_pv}, {ngay_pv} - {phong_ban} - {nguoi_phu_trach}", vars)).toBe(
      "An - 09:30, Thứ Ba, 08/12/2026 - Tài chính - Lan",
    );
  });

  it("thiếu dữ liệu thì để trong ngoặc vuông; biến lạ giữ nguyên", () => {
    const vars = buildMessageVars(candidate("1"), undefined, settings);
    expect(fillTemplate("{gio_pv} {dia_diem} {muc_luong} {bien_la} {toString}", vars)).toBe(
      "[giờ PV] [địa điểm] [mức lương] {bien_la} {toString}",
    );
  });

  it("có 11 mẫu mặc định và mọi biến đều điền được", () => {
    const vars = buildMessageVars(candidate("1"), job("J"), settings);
    const templates = defaultTemplates();
    expect(templates).toHaveLength(11);
    for (const t of templates) expect(fillTemplate(t.subject + t.body, vars)).not.toMatch(/\{\w+\}/);
  });
});

describe("aiResultSchema", () => {
  it("suy xếp loại từ điểm khi AI trả thiếu hoặc sai", () => {
    expect(aiResultSchema.parse({ diem_phu_hop: "80" }).xep_loai).toBe("A");
    expect(aiResultSchema.parse({ diem_phu_hop: 60, xep_loai: "A|B|C" }).xep_loai).toBe("B");
    expect(aiResultSchema.parse({ diem_phu_hop: 10 }).xep_loai).toBe("C");
  });

  it("báo lỗi khi thiếu điểm hoặc điểm ngoài thang", () => {
    for (const bad of [{}, { diem_phu_hop: "" }, { diem_phu_hop: null }, { diem_phu_hop: 120 }]) {
      expect(aiResultSchema.safeParse(bad).success).toBe(false);
    }
  });
});
