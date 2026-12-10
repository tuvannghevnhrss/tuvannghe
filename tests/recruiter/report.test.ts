import { describe, expect, it } from "vitest";
import { formatNumber, formatPercent } from "../../src/lib/recruiter/dates";
import { computeReport } from "../../src/lib/recruiter/report";
import { candidate, dataset, job, moved } from "./fixtures";

const TODAY = "2026-12-09";

/**
 * a: TopCV, đã nhận việc (nhảy cóc Đạt sàng lọc → Hẹn PV → Gửi offer → Nhận offer → Đi làm)
 * b: TopCV, từ chối offer
 * c: LinkedIn, bị loại sau khi đã phỏng vấn
 * d: LinkedIn, mới nhận
 * e: không rõ nguồn, "Không nhận việc" (đã nhận offer rồi bỏ)
 * x: đã xóa mềm — không được tính
 */
const data = dataset({
  jobs: [job("J1", { headcount: 2, deadline: "2026-12-31" }), job("J2", { status: "Đã đóng" })],
  candidates: [
    candidate("a", { jobId: "J1", source: "TopCV", owner: "Lan", status: "Đã nhận việc", aiScore: 80 }),
    candidate("b", { jobId: "J1", source: "TopCV", owner: "Lan", status: "Từ chối offer", aiScore: 70, reason: "Lương thấp" }),
    candidate("c", { jobId: "J1", source: "LinkedIn", owner: "Minh", status: "Loại" }),
    candidate("d", { jobId: "J1", source: "LinkedIn", receivedDate: "2026-11-10" }),
    candidate("e", { jobId: "J1", status: "Không nhận việc", receivedDate: "2026-11-10" }),
    candidate("x", { jobId: "J1", source: "TopCV", status: "Đã nhận việc", hidden: true }),
  ],
  activities: [
    moved("a", "Đạt sàng lọc", "2026-11-03"),
    moved("a", "Hẹn PV", "2026-11-05"),
    moved("a", "Gửi offer", "2026-11-12"),
    moved("a", "Nhận offer", "2026-11-14"),
    moved("a", "Đã nhận việc", "2026-11-22"),
    moved("b", "Gửi offer", "2026-11-12"),
    moved("c", "Đã PV", "2026-11-08"),
    moved("a", "Đã liên hệ", "2026-11-04", { type: "message", toStatus: "", by: "Lan" }),
    moved("x", "Đã liên hệ", "2026-11-04", { type: "message", toStatus: "", by: "Lan" }),
  ],
});

describe("computeReport", () => {
  const r = computeReport(data, {}, TODAY);

  it("tính phễu theo mức cao nhất từng đạt, kể cả khi nhảy cóc trạng thái", () => {
    //                  CV  SL  LH  Hẹn PV Offer Nhận Đi làm
    expect(r.funnel).toEqual([5, 4, 4, 4, 4, 3, 2, 1, 0]);
    expect(r).toMatchObject({ total: 5, screened: 4, interviewed: 4, offered: 3, hired: 1 });
  });

  it("tỷ lệ nhận offer = nhận / (nhận + từ chối)", () => {
    expect(r.accepted).toBe(2); // a và e
    expect(r.declined).toBe(1); // b
    expect(formatPercent(r.accepted, r.accepted + r.declined)).toBe("66,7%");
  });

  it("thời gian tuyển và tốc độ giữa các bước", () => {
    expect(r.avgDaysToHire).toBe(20);
    expect(r.speed.map((s) => s.label)[0]).toBe("Nhận CV → Đạt sàng lọc");
    expect(r.speed[4]).toMatchObject({ days: 8, count: 1 });
  });

  it("chuyển đổi theo nguồn, sắp theo số nhận việc rồi số CV", () => {
    expect(r.sources.map((s) => s.source)).toEqual(["TopCV", "LinkedIn", "(không rõ)"]);
    expect(r.sources[0]).toMatchObject({
      cv: 2, screened: 2, interviewed: 2, offered: 2, accepted: 1, declined: 1, hired: 1, avgAiScore: 75,
    });
    expect(r.sources[1]).toMatchObject({ cv: 2, screened: 1, interviewed: 1, offered: 0, avgAiScore: null });
  });

  it("lý do loại / từ chối chỉ tính trạng thái kết thúc hiện tại", () => {
    expect(r.reasons).toHaveLength(3);
    expect(r.reasons).toContainEqual({ status: "Từ chối offer", reason: "Lương thấp", count: 1 });
    expect(r.reasons).toContainEqual({ status: "Loại", reason: "(không ghi lý do)", count: 1 });
  });

  it("tiến độ vị trí và thống kê nhân viên, bỏ qua hồ sơ đã xóa", () => {
    expect(r.positions).toHaveLength(1); // J2 đã đóng và không có CV
    expect(r.positions[0]).toMatchObject({ need: 2, cv: 5, active: 1, hired: 1, daysLeft: 22 });
    expect(r.staff.find((s) => s.name === "Lan")).toMatchObject({ candidates: 2, hired: 1, messages: 1 });
    expect(r.staff.map((s) => s.name)).toContain("(chưa giao)");
  });

  it("gom xu hướng theo tuần khi kỳ ≤ 62 ngày, theo tháng khi dài hơn", () => {
    const weekly = computeReport(data, { from: "2026-11-01", to: "2026-11-30" }, TODAY);
    expect(weekly.trendByWeek).toBe(true);
    expect(weekly.trend).toEqual([
      { key: "2026-11-02", cv: 3, hired: 1 },
      { key: "2026-11-09", cv: 2, hired: 0 },
    ]);
    expect(r.trendByWeek).toBe(false);
    expect(r.trend).toEqual([{ key: "2026-11", cv: 5, hired: 1 }]);
  });

  it("lọc theo kỳ, nguồn, phụ trách", () => {
    expect(computeReport(data, { from: "2026-11-05" }, TODAY).total).toBe(2);
    expect(computeReport(data, { source: "LinkedIn" }, TODAY).total).toBe(2);
    expect(computeReport(data, { owner: "Minh" }, TODAY).total).toBe(1);
  });

  it("dữ liệu rỗng không lỗi", () => {
    const empty = computeReport(dataset(), {}, TODAY);
    expect(empty.total).toBe(0);
    expect(empty.avgDaysToHire).toBeNull();
    expect(formatNumber(empty.avgDaysToHire)).toBe("—");
    expect(formatPercent(0, 0)).toBe("—");
  });
});
