import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { compareBreakdown, compareSummary, comparisonPeriod } from "../../src/lib/recruiter/compare";
import { xlsxToDataset } from "../../src/lib/recruiter/excel";
import { buildPivot, DIMENSIONS, METRICS, pivotToXlsx, sortRows, type Metric } from "../../src/lib/recruiter/pivot";
import { computeReport } from "../../src/lib/recruiter/report";
import { candidate, dataset, job, moved } from "./fixtures";

const data = dataset({
  jobs: [job("J1", { title: "Sales", department: "KD" }), job("J2", { title: "Kế toán", department: "TC" })],
  candidates: [
    candidate("a", { jobId: "J1", source: "TopCV", status: "Đã nhận việc", aiScore: 80, receivedDate: "2026-11-02" }),
    candidate("b", { jobId: "J1", source: "TopCV", status: "Loại", reason: "Thiếu KN", receivedDate: "2026-11-03" }),
    candidate("c", { jobId: "J2", source: "LinkedIn", status: "Hẹn PV", receivedDate: "2026-10-05" }),
    candidate("x", { jobId: "J1", source: "TopCV", hidden: true }),
  ],
  activities: [moved("a", "Đã nhận việc", "2026-11-12")],
});

describe("buildPivot", () => {
  it("nhiều chỉ số theo một chiều; dòng tổng tính lại, không cộng tỷ lệ", () => {
    const t = buildPivot(data, {}, { rows: "source", columns: "", metrics: ["cv", "hired", "pctHired", "daysToHire"] });
    expect(t.rows).toEqual([
      { key: "TopCV", label: "TopCV", values: [2, 1, 0.5, 10] },
      { key: "LinkedIn", label: "LinkedIn", values: [1, 0, 0, null] },
    ]);
    expect(t.totals).toEqual([3, 1, 1 / 3, 10]);
  });

  it("chia cột theo chiều thứ hai, cột cuối là tổng hàng", () => {
    const t = buildPivot(data, {}, { rows: "month", columns: "job", metrics: ["cv"] });
    expect(t.columns.map((c) => c.label)).toEqual(["Sales", "Kế toán", "Tổng"]);
    expect(t.rows.map((r) => [r.label, r.values])).toEqual([
      ["10/2026", [0, 1, 1]],
      ["11/2026", [2, 0, 2]],
    ]);
    expect(t.totals).toEqual([2, 1, 3]);
  });

  it("theo lý do chỉ tính hồ sơ bị loại / từ chối, và tổng khớp", () => {
    const t = buildPivot(data, {}, { rows: "reason", columns: "", metrics: ["cv"] });
    expect(t.rows).toEqual([{ key: "Thiếu KN", label: "Thiếu KN", values: [1] }]);
    expect(t.totals).toEqual([1]);
  });

  it("mọi chiều và chỉ số khớp báo cáo tổng hợp trên dữ liệu demo", async () => {
    const file = readFileSync(new URL("./data/DuLieu_DEMO.xlsx", import.meta.url));
    const demo = (await xlsxToDataset(new Uint8Array(file).buffer as ArrayBuffer)).data;
    const report = computeReport(demo, {}, "2026-12-09");
    const metrics = Object.keys(METRICS) as Metric[];

    for (const [rows] of DIMENSIONS) {
      const t = buildPivot(demo, {}, { rows, columns: "", metrics: ["cv"] });
      const sum = t.rows.reduce((n, r) => n + r.values[0]!, 0);
      expect(sum).toBe(t.totals[0]);
    }
    const bySource = buildPivot(demo, {}, { rows: "source", columns: "", metrics });
    const at = (row: (number | null)[], m: Metric) => row[metrics.indexOf(m)];
    expect([at(bySource.totals, "cv"), at(bySource.totals, "hired"), at(bySource.totals, "daysToHire")]).toEqual([
      report.total,
      report.hired,
      report.avgDaysToHire,
    ]);
    for (const s of report.sources) {
      const row = bySource.rows.find((r) => r.label === s.source)!.values;
      expect([at(row, "cv"), at(row, "screened"), at(row, "interviewed"), at(row, "offered"), at(row, "hired"), at(row, "aiScore")])
        .toEqual([s.cv, s.screened, s.interviewed, s.offered, s.hired, s.avgAiScore]);
    }
  });

  it("sắp theo cột, ô trống nằm cuối ở cả hai chiều", () => {
    const rows = [
      { key: "1", label: "1", values: [null] },
      { key: "2", label: "2", values: [1] },
      { key: "3", label: "3", values: [5] },
    ];
    expect(sortRows(rows, 0, true).map((r) => r.key)).toEqual(["3", "2", "1"]);
    expect(sortRows(rows, 0, false).map((r) => r.key)).toEqual(["2", "3", "1"]);
  });

  it("xuất Excel giữ số thật và định dạng phần trăm", async () => {
    const t = buildPivot(data, {}, { rows: "source", columns: "", metrics: ["cv", "pctHired"] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await pivotToXlsx(t, "Thử"));
    const ws = wb.getWorksheet("BaoCao")!;
    expect(ws.getRow(3).getCell(2).value).toBe(2);
    expect(ws.getRow(3).getCell(3).value).toBe(0.5);
    expect(ws.getRow(3).getCell(3).numFmt).toBe("0.0%");
    expect(ws.getRow(5).getCell(1).value).toBe("Tổng");
  });
});

describe("so sánh kỳ", () => {
  it.each([
    ["tháng đang chạy", "2026-12-01", "2026-12-09", "2026-11-01", "2026-11-09"],
    ["trọn tháng", "2026-03-01", "2026-03-31", "2026-02-01", "2026-02-28"],
    ["quý đang chạy", "2026-10-01", "2026-12-09", "2026-07-01", "2026-09-09"],
    ["qua năm", "2027-01-01", "2027-01-31", "2026-12-01", "2026-12-31"],
    ["khoảng tùy ý 10 ngày", "2026-11-11", "2026-11-20", "2026-11-01", "2026-11-10"],
  ])("kỳ liền trước của %s", (_, from, to, previousFrom, previousTo) => {
    expect(comparisonPeriod({ from, to }, "previous")).toEqual({ from: previousFrom, to: previousTo });
  });

  it("cùng kỳ năm trước", () => {
    expect(comparisonPeriod({ from: "2026-12-01", to: "2026-12-09" }, "lastYear")).toEqual({ from: "2025-12-01", to: "2025-12-09" });
    expect(comparisonPeriod({ from: "2029-02-01", to: "2029-02-28" }, "lastYear")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  const current = { from: "2026-11-01", to: "2026-11-30" };
  const previous = { from: "2026-10-01", to: "2026-10-31" };

  it("chênh lệch, phần trăm tăng giảm và hướng tốt/xấu", () => {
    const summary = Object.fromEntries(compareSummary(data, {}, current, previous).map((s) => [s.key, s]));
    expect(summary.cv).toMatchObject({ current: 2, previous: 1, delta: 1, relative: 1, better: true });
    expect(summary.pctHired).toMatchObject({ current: 0.5, previous: 0, delta: 0.5, relative: null, better: true });
    expect(summary.daysToHire).toMatchObject({ current: 10, previous: null, delta: null, better: null });
  });

  it("chi tiết gồm cả hàng chỉ có ở một kỳ", () => {
    const b = compareBreakdown(data, {}, current, previous, "source", "cv");
    expect(b.rows.map((r) => [r.label, r.current, r.previous, r.delta])).toEqual([
      ["TopCV", 2, 0, 2],
      ["LinkedIn", 0, 1, -1],
    ]);
    expect(b.total).toMatchObject({ current: 2, previous: 1 });
  });
});
