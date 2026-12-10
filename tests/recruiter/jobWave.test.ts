import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import { datasetToXlsx, SHEET_COLUMNS, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { fillOpenedAt, inCurrentWave, withOpenedAt } from "../../src/lib/recruiter/jobs";
import { computeReport } from "../../src/lib/recruiter/report";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { candidate, dataset, job } from "./fixtures";

const TODAY = "2026-12-09";

describe("tiến độ theo đợt tuyển hiện tại", () => {
  const data = dataset({
    jobs: [
      job("J1", { headcount: 2, openedAt: "2026-11-10" }),
      job("J2", { headcount: 3, openedAt: "2026-11-10" }),
      job("J3", { headcount: 1 }), // dữ liệu cũ, chưa có ngày mở đợt
    ],
    candidates: [
      candidate("old", { jobId: "J1", status: "Đã nhận việc", receivedDate: "2026-10-05" }),
      candidate("h1", { jobId: "J1", status: "Đã nhận việc", receivedDate: "2026-11-12" }),
      candidate("h2", { jobId: "J1", status: "Đã nhận việc", receivedDate: "2026-11-15" }),
      candidate("wip", { jobId: "J1", status: "Mới", receivedDate: "2026-11-20" }),
      candidate("only", { jobId: "J2", status: "Đã nhận việc", receivedDate: "2026-11-11" }),
      candidate("quit", { jobId: "J2", status: "Không nhận việc", receivedDate: "2026-11-12" }),
      candidate("legacy", { jobId: "J3", status: "Đã nhận việc", receivedDate: "2020-01-01" }),
    ],
  });
  const row = (id: string, d = data) => computeReport(d, {}, TODAY).positions.find((p) => p.job.id === id)!;

  it("người nhận việc của đợt cũ không bị cộng vào đợt mới", () => {
    expect(row("J1")).toMatchObject({ cv: 3, hired: 2, active: 1, done: true });
  });

  it("chưa đủ chỉ tiêu; người từ chối nhận việc không tính", () => {
    expect(row("J2")).toMatchObject({ cv: 2, hired: 1, done: false });
  });

  it("thừa chỉ tiêu vẫn báo đủ, số thực không bị cắt", () => {
    const more = { ...data, candidates: [...data.candidates, candidate("h3", { jobId: "J1", status: "Đã nhận việc", receivedDate: "2026-11-25" })] };
    expect(row("J1", more)).toMatchObject({ hired: 3, done: true });
  });

  it("vị trí chưa có ngày mở đợt (dữ liệu cũ) tính toàn bộ hồ sơ như trước", () => {
    expect(row("J3")).toMatchObject({ cv: 1, hired: 1, done: true });
  });

  it("vị trí không có chỉ tiêu không bao giờ 'đủ'", () => {
    const zero = { ...data, jobs: [job("Z", { headcount: 0 })], candidates: [candidate("z", { jobId: "Z", status: "Đã nhận việc" })] };
    expect(row("Z", zero)).toMatchObject({ hired: 1, done: false });
  });

  it("chỉ tính CV từ ngày mở đợt, kể cả đúng ngày đó", () => {
    const j = job("J", { openedAt: "2026-11-10" });
    expect(inCurrentWave(candidate("a", { receivedDate: "2026-11-10" }), j)).toBe(true);
    expect(inCurrentWave(candidate("b", { receivedDate: "2026-11-09" }), j)).toBe(false);
  });
});

describe("bù ngày mở đợt cho dữ liệu cũ", () => {
  const cands = [candidate("a", { jobId: "J", receivedDate: "2026-10-01" }), candidate("b", { jobId: "J", receivedDate: "2026-11-30" })];

  it.each([
    ["ngày nhận CV sớm hơn ngày cập nhật", "2026-11-20 08:00:00", cands, "2026-10-01"],
    ["ngày cập nhật sớm hơn mọi CV", "2026-09-15 08:00:00", cands, "2026-09-15"],
    ["không có CV", "2026-11-20 08:00:00", [], "2026-11-20"],
    ["vị trí mặc định (mốc 2000)", "2000-01-01 00:00:00", [], TODAY],
  ])("%s", (_, updatedAt, candidates, expected) => {
    const [filled] = withOpenedAt([job("J", { updatedAt })], candidates, TODAY);
    expect(filled.openedAt).toBe(expected);
    expect(filled.updatedAt).toBe(updatedAt);
  });

  it("không đổi vị trí đã có ngày; chạy lại không đổi gì", () => {
    const set = [job("J", { openedAt: "2026-01-02" })];
    expect(withOpenedAt(set, cands, TODAY)).toBe(set);
    const once = fillOpenedAt(dataset({ jobs: [job("J")], candidates: cands }), TODAY);
    expect(fillOpenedAt(once, TODAY)).toBe(once);
  });
});

describe("lưu trữ", () => {
  it("nâng cấp IndexedDB từ version 1: bù ngày mở đợt, giữ nguyên dữ liệu còn lại", async () => {
    const userId = crypto.randomUUID();
    const v1 = await openDB(`tvn-recruiter-${userId}`, 1, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
      },
    });
    const legacyJob: Record<string, unknown> = { ...job("J", { title: "Cũ", updatedAt: "2026-11-20 08:00:00" }) };
    delete legacyJob.openedAt;
    await v1.put("jobs", legacyJob);
    await v1.put("candidates", candidate("a", { jobId: "J", receivedDate: "2026-10-03" }));
    await v1.put("kv", dataset().settings, "settings");
    await v1.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    v1.close();

    const store = await createLocalStore({ userId, now: () => new Date(2026, 11, 9, 8) });
    expect(await store.get("jobs", "J")).toMatchObject({ title: "Cũ", openedAt: "2026-10-03", updatedAt: "2026-11-20 08:00:00" });
    expect(await store.list("candidates")).toHaveLength(1);
    store.close();
  });

  it("vị trí mới mặc định mở đợt từ hôm nay; nhập file thiếu ngày thì được bù", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID(), now: () => new Date(2026, 11, 9, 8) });
    expect((await store.upsert("jobs", { title: "Mới" })).openedAt).toBe(TODAY);
    expect((await store.upsert("jobs", { title: "Chọn ngày", openedAt: "2026-05-01" })).openedAt).toBe("2026-05-01");

    await store.importAll(
      dataset({ jobs: [job("F", { updatedAt: "2026-11-20 08:00:00" })], candidates: [candidate("c", { jobId: "F", receivedDate: "2026-09-09" })] }),
      "replace",
    );
    expect((await store.get("jobs", "F"))?.openedAt).toBe("2026-09-09");
    store.close();
  });
});

describe("Excel: cột NgayMo", () => {
  it("là cột thêm ở cuối sheet JD và giữ nguyên khi xuất rồi nhập", async () => {
    const jd = SHEET_COLUMNS.JD.map(([header]) => header);
    expect(jd.slice(0, 9)).toEqual(["MaVT", "TenViTri", "PhongBan", "SoLuong", "HanTuyen", "MoTa", "YeuCau", "TrangThai", "CapNhat"]);
    // cột thêm sau 9 cột của bản HTML: ngày mở đợt (vòng 2), tiêu chí PV (vòng 3)
    expect(jd.slice(-2)).toEqual(["NgayMo", "TieuChiPV"]);
    const data = dataset({ jobs: [job("J", { openedAt: "2026-11-10" })] });
    expect((await xlsxToDataset(await datasetToXlsx(data))).data.jobs[0].openedAt).toBe("2026-11-10");
  });
});
