import { describe, expect, it } from "vitest";
import { buildTodo, daysInStatus, DEFAULT_FILTER, filterCandidates, safeLink } from "../../src/lib/recruiter/candidateViews";
import { candidate, moved } from "./fixtures";

const TODAY = "2026-12-09";

describe("filterCandidates", () => {
  const list = [
    candidate("1", { fullName: "Nguyễn An", phone: "0912 345 678", jobId: "J1", source: "TopCV", owner: "Lan", updatedAt: "2026-12-01 08:00:00" }),
    candidate("2", { fullName: "Trần Bình", email: "binh@x.vn", status: "Loại", updatedAt: "2026-12-05 08:00:00" }),
    candidate("3", { fullName: "Lê Chi", status: "Đã nhận việc", receivedDate: "2026-10-01" }),
    candidate("4", { fullName: "Phạm Dũng", status: "Hẹn PV", skills: "Excel, CRM", updatedAt: "2026-12-08 08:00:00" }),
  ];
  const ids = (patch: Partial<typeof DEFAULT_FILTER>) => filterCandidates(list, { ...DEFAULT_FILTER, ...patch }).map((c) => c.id);

  it("mặc định chỉ hiện hồ sơ đang xử lý, mới cập nhật lên trước", () => {
    expect(ids({})).toEqual(["4", "1"]);
    expect(ids({ status: "" })).toHaveLength(4);
    expect(ids({ status: "Loại" })).toEqual(["2"]);
  });

  it("tìm theo tên, email, kỹ năng và SĐT ở mọi cách viết", () => {
    expect(ids({ query: "nguyễn" })).toEqual(["1"]);
    expect(ids({ query: "binh@", status: "" })).toEqual(["2"]);
    expect(ids({ query: "crm" })).toEqual(["4"]);
    expect(ids({ query: "+84 912 345" })).toEqual(["1"]);
    expect(ids({ query: "không có ai" })).toEqual([]);
  });

  it("lọc theo vị trí, nguồn, phụ trách, ngày nhận", () => {
    expect(ids({ jobId: "J1", source: "TopCV", owner: "Lan" })).toEqual(["1"]);
    expect(ids({ status: "", to: "2026-10-31" })).toEqual(["3"]);
  });
});

describe("buildTodo", () => {
  const list = [
    candidate("pv-mai", { status: "Hẹn PV", interviewDate: "2026-12-10", interviewTime: "09:00", updatedAt: "2026-12-08 00:00:00" }),
    candidate("pv-nay", { status: "Hẹn PV", interviewDate: TODAY, interviewTime: "14:00", updatedAt: "2026-12-08 00:00:00" }),
    candidate("offer", { status: "Gửi offer", offerDeadline: TODAY, updatedAt: "2026-12-08 00:00:00" }),
    candidate("offer-con-han", { status: "Gửi offer", offerDeadline: "2026-12-20", updatedAt: "2026-12-08 00:00:00" }),
    candidate("ton", { receivedDate: "2026-12-07" }),
    candidate("moi-hom-qua", { receivedDate: "2026-12-08" }),
    candidate("sap-lam", { status: "Nhận offer", startDate: "2026-12-16", updatedAt: "2026-12-08 00:00:00" }),
    candidate("bo-quen", { status: "Đã PV", updatedAt: "2026-12-02 10:00:00" }),
    candidate("da-loai", { status: "Loại", updatedAt: "2026-01-01 00:00:00" }),
    candidate("an", { status: "Đã PV", updatedAt: "2026-01-01 00:00:00", hidden: true }),
  ];

  it("gom đúng năm nhóm việc như bản HTML", () => {
    const groups = Object.fromEntries(buildTodo(list, TODAY).filter((g) => !g.key.startsWith("probation")).map((g) => [g.key, g.items.map((i) => i.candidate.id)]));
    expect(groups).toEqual({
      interview: ["pv-nay", "pv-mai"],
      offer: ["offer"],
      stale: ["ton"],
      starting: ["sap-lam"],
      idle: ["bo-quen"],
    });
  });
});

describe("daysInStatus / safeLink", () => {
  it("tính từ lần gần nhất chuyển sang trạng thái hiện tại, không có thì từ ngày nhận CV", () => {
    const c = candidate("1", { status: "Đã PV", receivedDate: "2026-11-01" });
    expect(daysInStatus(c, [moved("1", "Đã PV", "2026-11-20"), moved("1", "Đã PV", "2026-12-04")], TODAY)).toBe(5);
    expect(daysInStatus(c, [], TODAY)).toBe(38);
  });

  it("chỉ cho mở link http/https", () => {
    expect(safeLink(" https://1drv.ms/x ")).toBe("https://1drv.ms/x");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///c:/a", "//evil.com", ""]) expect(safeLink(bad)).toBe("");
  });
});
