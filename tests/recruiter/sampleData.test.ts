import { describe, expect, it } from "vitest";
import { buildTodo } from "../../src/lib/recruiter/candidateViews";
import { comparisonPeriod } from "../../src/lib/recruiter/compare";
import { computeReport } from "../../src/lib/recruiter/report";
import { defaultRange } from "../../src/lib/recruiter/reportExport";
import { sampleData, withoutSample, withSample } from "../../src/lib/recruiter/sampleData";
import { datasetSchema } from "../../src/lib/recruiter/schema";
import { candidate, dataset, job, moved } from "./fixtures";

describe("dữ liệu mẫu", () => {
  it.each(["2026-12-09", "2027-01-02", "2027-03-01"])("ngày %s: báo cáo, so sánh kỳ và việc cần làm đều có số", (today) => {
    const data = datasetSchema.parse(withSample(dataset(), today));
    const range = defaultRange(today);
    const report = computeReport(data, range, today);
    expect(report.funnel.every((n) => n > 0)).toBe(true);
    for (const mode of ["previous", "lastYear"] as const) {
      expect(computeReport(data, comparisonPeriod(range, mode), today).total).toBeGreaterThan(0);
    }
    expect(buildTodo(data.candidates, today).every((g) => g.items.length > 0)).toBe(true);
    expect(data.candidates.every((c) => c.receivedDate <= today && c.updatedAt.slice(0, 10) <= today)).toBe(true);
    expect(data.activities.every((a) => a.at.slice(0, 10) <= today)).toBe(true);
    expect(new Set(data.candidates.map((c) => c.id)).size).toBe(data.candidates.length);
  });

  it.each(["2026-12-09", "2027-03-01"])("ngày %s: người nhận việc trong đợt hiện tại không vượt chỉ tiêu, có vị trí đã đủ", (today) => {
    const positions = computeReport(withSample(dataset(), today), {}, today).positions;
    expect(positions.length).toBeGreaterThan(0);
    for (const p of positions) expect(p.hired).toBeLessThanOrEqual(p.need);
    expect(positions.some((p) => p.done)).toBe(true);
  });

  it("không tạo trùng vị trí đã có cùng tên: hồ sơ mẫu gắn vào vị trí đó, gỡ mẫu vẫn giữ vị trí", () => {
    const mine = dataset({ jobs: [job("cua-toi", { title: "nhân viên kinh doanh (MẪU) " })] });
    const loaded = withSample(mine, "2026-12-09");
    const names = loaded.jobs.map((j) => j.title.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(loaded.candidates.filter((c) => c.jobId === "cua-toi").length).toBeGreaterThan(20);
    expect(loaded.candidates.every((c) => loaded.jobs.some((j) => j.id === c.jobId))).toBe(true);
    expect(withoutSample(loaded).jobs).toEqual(mine.jobs);
  });

  it("nạp hai lần không nhân đôi; gỡ ra giữ nguyên dữ liệu thật", () => {
    const mine = dataset({ candidates: [candidate("that")], activities: [moved("that", "Đã PV", "2026-11-02")] });
    const once = withSample(mine, "2026-12-09");
    expect(withSample(once, "2026-12-09").candidates).toHaveLength(once.candidates.length);
    expect(once.candidates.length).toBeGreaterThan(200);
    once.activities.push(moved(sampleData("2026-12-09").candidates[0].id, "Đã PV", "2026-12-01"));
    expect(withoutSample(once)).toEqual(mine);
  });
});
