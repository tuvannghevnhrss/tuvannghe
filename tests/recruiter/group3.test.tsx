// @vitest-environment jsdom
/** Nhóm 3: thử việc, lương mong muốn so với offer, chi phí theo nguồn. */
import "fake-indexeddb/auto";
import { openDB } from "idb";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { applyStatus, probationEndOf } from "../../src/lib/recruiter/candidates";
import { ACTIVE_FILTER, buildTodo, DEFAULT_FILTER, filterCandidates, PROBATION_FILTER } from "../../src/lib/recruiter/candidateViews";
import { isActiveStatus } from "../../src/lib/recruiter/constants";
import { allocateCosts, costOf, formatMonth, parseMonth } from "../../src/lib/recruiter/costs";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { buildPivot } from "../../src/lib/recruiter/pivot";
import { computeReport } from "../../src/lib/recruiter/report";
import { fillSalaryValues, isSalaryReason, median, offerDeltaPercent, parseSalary } from "../../src/lib/recruiter/salary";
import { sourceCostSchema } from "../../src/lib/recruiter/schema";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { SourceCost } from "../../src/lib/recruiter/types";
import { candidate, dataset, job } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/cai-dat",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const cost = (id: string, patch: Partial<SourceCost> = {}): SourceCost => sourceCostSchema.parse({ id, source: "TopCV", month: "2026-11", amount: 4_000_000, ...patch });

/* ------------------------------ 3.1 thử việc ------------------------------ */

describe("thử việc", () => {
  it("nhận việc → hạn thử việc = ngày nhận việc + số ngày mặc định (60), hoặc theo cài đặt", () => {
    const base = candidate("a", { startDate: "2026-12-01" });
    expect(applyStatus(base, "Đã nhận việc", "", "2026-12-10").probationEndDate).toBe("2027-01-30");
    expect(applyStatus(base, "Đã nhận việc", "", "2026-12-10", 30).probationEndDate).toBe("2026-12-31");
    expect(applyStatus({ ...base, probationEndDate: "2027-02-01" }, "Đã nhận việc", "", "2026-12-10").probationEndDate).toBe("2027-02-01");
    // chưa nhập ngày nhận việc: tự lấy hôm nay
    expect(applyStatus(candidate("b"), "Đã nhận việc", "", "2026-12-10").startDate).toBe("2026-12-10");
    expect(probationEndOf({ probationEndDate: "", startDate: "2026-12-01" }, 45)).toBe("2027-01-15");
    expect(probationEndOf({ probationEndDate: "", startDate: "" })).toBe("");
  });

  it("'Đang xử lý' không gồm người đã nhận việc / qua thử việc; có bộ lọc riêng 'Đang thử việc'", () => {
    expect(isActiveStatus("Đã nhận việc")).toBe(false);
    expect(isActiveStatus("Qua thử việc")).toBe(false);
    expect(isActiveStatus("Không qua thử việc")).toBe(false);
    const list = [candidate("a", { status: "Đã nhận việc" }), candidate("b", { status: "Qua thử việc" }), candidate("c", { status: "Đã PV" })];
    expect(filterCandidates(list, { ...DEFAULT_FILTER, status: PROBATION_FILTER }).map((c) => c.id)).toEqual(["a"]);
    expect(filterCandidates(list, { ...DEFAULT_FILTER, status: ACTIVE_FILTER }).map((c) => c.id)).toEqual(["c"]);
  });

  it("nhắc 'sắp hết thử việc (7 ngày tới)' và 'đã hết thử việc chưa có kết quả'", () => {
    const list = [
      candidate("sap", { status: "Đã nhận việc", startDate: "2026-10-15", probationEndDate: "2026-12-13" }),
      candidate("qua-han", { status: "Đã nhận việc", startDate: "2026-09-01" }), // 01/09 + 60 = 31/10
      candidate("con-lau", { status: "Đã nhận việc", startDate: "2026-12-01" }),
      candidate("co-ket-qua", { status: "Qua thử việc", startDate: "2026-09-01" }),
      candidate("chua-ngay", { status: "Đã nhận việc" }),
    ];
    const groups = Object.fromEntries(buildTodo(list, "2026-12-10").map((g) => [g.key, g.items.map((i) => i.candidate.id)]));
    expect(groups.probationEnding).toEqual(["sap"]);
    expect(groups.probationOverdue).toEqual(["qua-han"]);
    expect(Object.fromEntries(buildTodo(list, "2026-12-10", 15).map((g) => [g.key, g.items.map((i) => i.candidate.id)])).probationEnding).toEqual(["sap", "con-lau"]); // 01/12 + 15 ngày = 16/12: nằm trong 7 ngày tới
  });

  it("báo cáo: tỷ lệ qua thử việc, cột theo nguồn; báo cáo cũ không đổi số liệu", () => {
    const data = dataset({
      candidates: [
        candidate("1", { source: "TopCV", status: "Qua thử việc" }),
        candidate("2", { source: "TopCV", status: "Không qua thử việc", reason: "Không đáp ứng" }),
        candidate("3", { source: "TopCV", status: "Đã nhận việc" }),
        candidate("4", { source: "LinkedIn", status: "Loại" }),
      ],
    });
    const r = computeReport(data, {}, "2026-12-10");
    expect(r.funnel).toHaveLength(9);
    expect([r.funnel[7], r.funnel[8]]).toEqual([3, 1]);
    expect([r.probationPassed, r.probationFailed]).toEqual([1, 1]);
    const top = r.sources.find((s) => s.source === "TopCV")!;
    expect([top.cv, top.hired, top.probationPassed]).toEqual([3, 3, 1]);
    expect(r.reasons.some((x) => x.status === "Không qua thử việc")).toBe(true);
    // người nghỉ trong thử việc không còn giữ chỉ tiêu của vị trí
    const pos = computeReport(dataset({ jobs: [job("VT1", { headcount: 2 })], candidates: [candidate("1", { jobId: "VT1", status: "Qua thử việc" }), candidate("2", { jobId: "VT1", status: "Không qua thử việc" })] }), {}, "2026-12-10").positions;
    expect(pos[0].hired).toBe(1);
  });
});

/* ------------------------------ 3.2 lương ------------------------------ */

describe("tách số tiền lương", () => {
  it.each([
    ["15tr", 15_000_000],
    ["15 triệu", 15_000_000],
    ["15.000.000", 15_000_000],
    ["15,000,000 đ", 15_000_000],
    ["15-18 triệu", 15_000_000],
    ["15 – 18tr", 15_000_000],
    ["30tr-40tr", 30_000_000],
    ["15tr5", 15_500_000],
    ["15.5 triệu", 15_500_000],
    ["9,5 triệu", 9_500_000],
    ["20 củ", 20_000_000],
    ["12", 12_000_000],
    ["10-12 triệu/tháng", 10_000_000],
    ["Từ 18 triệu", 18_000_000],
    ["1.500.000", 1_500_000],
  ])("%s → %d", (text, value) => expect(parseSalary(text)).toBe(value));

  it.each(["", "Thỏa thuận", "1000 USD", "$1500", "15000", "800", "12k", "abc"])("%j → không tách được (để trống)", (text) => expect(parseSalary(text)).toBeNull());

  it("chênh lệch offer so với mong muốn, trung vị, lý do liên quan lương", () => {
    expect(offerDeltaPercent(15_000_000, 16_500_000)).toBe(10);
    expect(offerDeltaPercent(15_000_000, 13_500_000)).toBe(-10);
    expect(offerDeltaPercent(null, 1)).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3); // làm tròn trung điểm 2,5
    expect(median([])).toBeNull();
    expect(isSalaryReason("Lương thấp hơn mong muốn")).toBe(true);
    expect(isSalaryReason("Đã nhận việc ở nơi khác")).toBe(false);
  });

  it("điền số tiền cho hồ sơ cũ, không đè số đã có", () => {
    const list = [candidate("a", { expectedSalary: "15tr" }), candidate("b", { offerSalary: "Thỏa thuận" }), candidate("c", { expectedSalary: "20tr", expectedSalaryValue: 1 })];
    const out = fillSalaryValues(list);
    expect(out[0].expectedSalaryValue).toBe(15_000_000);
    expect(out[1].offerSalaryValue).toBeNull();
    expect(out[2].expectedSalaryValue).toBe(1);
    expect(fillSalaryValues([candidate("x")])).toEqual([candidate("x")]);
  });

  it("báo cáo theo vị trí: lương mong muốn / offer trung vị; tỷ lệ từ chối offer vì lương", () => {
    const data = dataset({
      jobs: [job("VT1")],
      candidates: [
        candidate("1", { jobId: "VT1", expectedSalaryValue: 10_000_000, offerSalaryValue: 12_000_000 }),
        candidate("2", { jobId: "VT1", expectedSalaryValue: 20_000_000 }),
        candidate("3", { jobId: "VT1", expectedSalaryValue: 30_000_000, status: "Từ chối offer", reason: "Lương thấp" }),
        candidate("4", { jobId: "VT1", status: "Từ chối offer", reason: "Chuyển nơi khác" }),
      ],
    });
    const r = computeReport(data, {}, "2026-12-10");
    expect([r.positions[0].expectedMedian, r.positions[0].offerMedian]).toEqual([20_000_000, 12_000_000]);
    expect([r.declinedOffers, r.declinedBySalary]).toEqual([2, 1]);
  });
});

/* ------------------------------ 3.3 chi phí ------------------------------ */

describe("phân bổ chi phí", () => {
  const cs = [
    candidate("1", { source: "TopCV", jobId: "A", receivedDate: "2026-11-03", status: "Qua thử việc" }),
    candidate("2", { source: "TopCV", jobId: "A", receivedDate: "2026-11-20", status: "Không qua thử việc" }),
    candidate("3", { source: "TopCV", jobId: "B", receivedDate: "2026-11-25", status: "Đã nhận việc" }),
    candidate("4", { source: "TopCV", jobId: "B", receivedDate: "2026-11-28", status: "Loại" }),
    candidate("5", { source: "TopCV", jobId: "B", receivedDate: "2026-12-02" }), // khác tháng
    candidate("6", { source: "LinkedIn", jobId: "A", receivedDate: "2026-11-05" }),
  ];

  it("chia đều cho CV cùng nguồn và tháng; gắn vị trí thì chỉ chia cho CV của vị trí đó", () => {
    const { perCandidate } = allocateCosts([cost("x")], cs);
    expect([1, 2, 3, 4].map((i) => perCandidate.get(String(i)))).toEqual([1_000_000, 1_000_000, 1_000_000, 1_000_000]);
    expect(perCandidate.has("5")).toBe(false);
    expect(perCandidate.has("6")).toBe(false);
    const byJob = allocateCosts([cost("y", { jobId: "A", amount: 3_000_000 })], cs).perCandidate;
    expect([byJob.get("1"), byJob.get("2"), byJob.has("3")]).toEqual([1_500_000, 1_500_000, false]);
  });

  it("khoản chi không có CV khớp được báo là chưa phân bổ; khoản đã ẩn hoặc 0 đồng bị bỏ qua", () => {
    const { unallocated, perCandidate } = allocateCosts([cost("z", { month: "2026-01" }), cost("h", { hidden: true }), cost("o", { amount: 0 })], cs);
    expect(unallocated.map((c) => c.id)).toEqual(["z"]);
    expect(perCandidate.size).toBe(0);
    expect(costOf([{ c: cs[0] }], new Map())).toBeNull();
  });

  it("báo cáo theo nguồn: chi phí, /CV, /người nhận việc, /người qua thử việc; nguồn không có chi phí hiển thị null", () => {
    const data = dataset({ candidates: cs, sourceCosts: [cost("x")] });
    const r = computeReport(data, {}, "2026-12-10");
    const top = r.sources.find((s) => s.source === "TopCV")!;
    const linkedin = r.sources.find((s) => s.source === "LinkedIn")!;
    expect(top.cost).toBe(4_000_000);
    expect(top.costPerCv).toBeCloseTo(4_000_000 / 5);
    expect(top.hired).toBe(3); // 1 qua thử việc, 1 không qua, 1 đang thử việc đều là đã nhận việc
    expect(top.costPerHire).toBeCloseTo(4_000_000 / 3);
    expect(top.costPerProbationPass).toBe(4_000_000);
    expect([linkedin.cost, linkedin.costPerCv, linkedin.costPerHire]).toEqual([null, null, null]);
    expect(r.totalCost).toBe(4_000_000);
    expect(r.costPerHire).toBeCloseTo(4_000_000 / 3);
    expect(computeReport(dataset({ candidates: cs }), {}, "2026-12-10").costPerHire).toBeNull();
  });

  it("lọc theo kỳ hoặc vị trí chỉ lấy đúng phần của nhóm đó (chia trên toàn bộ CV của tháng)", () => {
    const data = dataset({ candidates: cs, sourceCosts: [cost("x")] });
    const jobA = computeReport(data, { jobId: "A" }, "2026-12-10").sources.find((s) => s.source === "TopCV")!;
    expect(jobA.cost).toBe(2_000_000);
    const late = computeReport(data, { from: "2026-11-15", to: "2026-11-30" }, "2026-12-10").sources.find((s) => s.source === "TopCV")!;
    expect(late.cost).toBe(3_000_000); // chỉ 3 trong 4 CV của tháng nằm trong kỳ, mỗi CV vẫn là 1/4 khoản chi
  });

  it("bảng tự dựng có chỉ số chi phí", () => {
    const data = dataset({ candidates: cs, sourceCosts: [cost("x")] });
    const table = buildPivot(data, {}, { rows: "source", columns: "", metrics: ["cost", "costPerCv", "probation"] });
    const row = table.rows.find((r) => r.label === "TopCV")!;
    expect(row.values[0]).toBe(4_000_000);
    expect(row.values[1]).toBeCloseTo(800_000);
    expect(row.values[2]).toBe(1);
    expect(table.rows.find((r) => r.label === "LinkedIn")!.values[0]).toBeNull();
    expect(table.columns[0].format).toBe("money");
  });

  it("đọc tháng MM/YYYY và hiển thị", () => {
    expect(parseMonth("12/2026")).toBe("2026-12");
    expect(parseMonth("2026-1")).toBe("2026-01");
    expect(parseMonth("13/2026")).toBe("");
    expect(parseMonth("abc")).toBe("");
    expect(formatMonth("2026-12")).toBe("12/2026");
  });
});

/* ------------------------------ Kho dữ liệu & Excel ------------------------------ */

describe("kho dữ liệu", () => {
  it("lưu hồ sơ tự tách số tiền; sửa chuỗi lương thì tính lại; chuyển Đã nhận việc điền hạn thử việc theo cài đặt", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await store.saveSettings({ probationDays: 45 });
    const c = await store.upsert("candidates", { id: "c1", fullName: "An", expectedSalary: "15-18 triệu", offerSalary: "16.5tr" });
    expect([c.expectedSalaryValue, c.offerSalaryValue]).toEqual([15_000_000, 16_500_000]);
    expect((await store.upsert("candidates", { id: "c1", offerSalary: "Thỏa thuận" })).offerSalaryValue).toBeNull();
    const hired = await store.upsert("candidates", { id: "c1", status: "Đã nhận việc", startDate: "2026-12-01" });
    expect(hired.probationEndDate).toBe("2027-01-15");
    store.close();
  });

  it("nâng cấp IndexedDB v6 → v7: điền số tiền lương cho hồ sơ cũ, thêm kho chi phí", async () => {
    const userId = crypto.randomUUID();
    const v6 = await openDB(`tvn-recruiter-${userId}`, 6, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates", "tasks"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("interviews", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
        db.createObjectStore("cvQueue", { keyPath: "id" });
        db.createObjectStore("cvTexts", { keyPath: "personKey" });
      },
    });
    await v6.put("kv", dataset().settings, "settings");
    await v6.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    const old: Record<string, unknown> = { ...candidate("c1", { offerSalary: "15tr", expectedSalary: "12 triệu" }) };
    delete old.expectedSalaryValue;
    delete old.offerSalaryValue;
    await v6.put("candidates", old);
    v6.close();
    const store = await createLocalStore({ userId });
    expect(await store.get("candidates", "c1")).toMatchObject({ expectedSalaryValue: 12_000_000, offerSalaryValue: 15_000_000 });
    await store.upsert("sourceCosts", { source: "TopCV", month: "2026-12", amount: 1_000_000 });
    expect(await store.list("sourceCosts")).toHaveLength(1);
    store.close();
  });

  it("Excel: sheet ChiPhi, cột thử việc / lương, số ngày thử việc đi về nguyên vẹn", async () => {
    const data = dataset({
      candidates: [candidate("c1", { status: "Đã nhận việc", startDate: "2026-12-01", probationEndDate: "2027-01-30", probationNote: "Tốt", expectedSalary: "15tr", expectedSalaryValue: 15_000_000, offerSalary: "16tr", offerSalaryValue: 16_000_000 })],
      sourceCosts: [cost("x", { jobId: "VT001", note: "Gói đăng tin" })],
    });
    data.settings = { ...data.settings, probationDays: 45 };
    const back = (await xlsxToDataset(await datasetToXlsx(data))).data;
    expect(back.candidates).toEqual(data.candidates);
    expect(back.sourceCosts).toEqual(data.sourceCosts);
    expect(back.settings.probationDays).toBe(45);
  });
});

/* ------------------------------ Giao diện ------------------------------ */

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "u1", fullName: "Trần An", jobId: "VT001", source: "TopCV", status: "Gửi offer", expectedSalary: "15 triệu", offerSalary: "16.5 triệu" });
    store.close();
    vi.stubGlobal("confirm", () => true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("hồ sơ hiện chênh lệch offer so với mong muốn", async () => {
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    const text = within(screen.getByRole("dialog")).getByText(/Offer so với mong muốn/).textContent;
    expect(text).toContain("+10%");
  });

  it("Cài đặt: nhập chi phí, tổng theo tháng, cảnh báo khoản chưa có CV, xóa", async () => {
    mount(<SettingsPage />);
    fireEvent.change(await screen.findByLabelText("Tháng (MM/YYYY)"), { target: { value: "11/2026" } });
    fireEvent.change(screen.getByLabelText("Số tiền (VND)"), { target: { value: "5.000.000" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm khoản chi" }));
    await screen.findByText("Tổng tháng 11/2026");
    const store = await createLocalStore({ userId });
    expect(await store.list("sourceCosts")).toMatchObject([{ month: "2026-11", amount: 5_000_000, source: "TopCV" }]);
    store.close();
    expect(screen.getByRole("alert").textContent).toContain("chưa được tính vào báo cáo");
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
    await waitFor(() => expect(screen.queryByText("Tổng tháng 11/2026")).toBeNull());
  }, 20_000);
});
