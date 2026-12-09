import { describe, expect, it } from "vitest";
import { buildReportDocument, defaultRange, quickRange, reportFileName } from "../../src/lib/recruiter/reportExport";

describe("kỳ báo cáo và file xuất", () => {
  it("chọn nhanh tháng / quý / năm", () => {
    expect(quickRange("month", "2026-12-09")).toEqual({ from: "2026-12-01", to: "2026-12-09" });
    expect(quickRange("quarter", "2026-08-20")).toEqual({ from: "2026-07-01", to: "2026-08-20" });
    expect(quickRange("year", "2026-12-09")).toEqual({ from: "2026-01-01", to: "2026-12-09" });
  });

  it("mặc định từ đầu tháng cách đây hai tháng, kể cả khi qua năm", () => {
    expect(defaultRange("2026-12-09").from).toBe("2026-10-01");
    expect(defaultRange("2027-01-15").from).toBe("2026-11-01");
  });

  it("tiêu đề được escape và tên file theo ngày", () => {
    expect(buildReportDocument("<b>&</b>", "")).toContain("<title>&lt;b&gt;&amp;&lt;/b&gt;</title>");
    expect(reportFileName("2026-12-09")).toBe("BaoCaoTuyenDung_2026-12-09.html");
  });
});
