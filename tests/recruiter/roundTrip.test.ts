import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { computeReport } from "../../src/lib/recruiter/report";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";

const demo = () => {
  const file = readFileSync(new URL("./data/DuLieu_DEMO.xlsx", import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const open = (userId: string) => createLocalStore({ userId, now: () => new Date(2026, 11, 9, 8) });
const TODAY = "2026-12-09";

describe("xuất Excel → nhập vào tài khoản khác", () => {
  it("file của bản HTML (không có cột NgayMo): nhập được, ngày mở đợt được bù, báo cáo khớp bản HTML", async () => {
    const { data, warnings } = await xlsxToDataset(demo());
    expect(warnings).toEqual([]);
    expect(data.jobs.every((j) => j.openedAt === "")).toBe(true); // file cũ chưa có cột này

    const store = await open("html-user");
    await store.importAll(data, "replace");
    const jobs = await store.list("jobs");
    expect(jobs).toHaveLength(3);
    expect(jobs.every((j) => /^\d{4}-\d{2}-\d{2}$/.test(j.openedAt))).toBe(true);
    // mọi hồ sơ cũ vẫn thuộc đợt hiện tại: phễu không đổi so với bản HTML
    expect(computeReport(await store.exportAll(), {}, TODAY).funnel).toEqual([70, 29, 28, 18, 18, 7, 5, 4, 0]);
    store.close();
  });

  it("dữ liệu và báo cáo y hệt sau khi xuất rồi nhập vào tài khoản khác, kể cả ngày mở đợt tuyển và hồ sơ ẩn", async () => {
    const a = await open("tai-khoan-a");
    await a.importAll((await xlsxToDataset(demo())).data, "replace");
    const [job] = await a.list("jobs");
    await a.upsert("jobs", { id: job.id, openedAt: "2026-10-15", headcount: 4 });
    const [candidate] = await a.list("candidates");
    await a.upsert("candidates", { id: candidate.id, status: "Gửi offer", offerSalary: "15 triệu" }, { note: "thử" });
    await a.softDelete("candidates", (await a.list("candidates"))[1].id);
    const exported = await a.exportAll();

    const xlsx = await datasetToXlsx(exported);
    const { data, warnings } = await xlsxToDataset(xlsx);
    expect(warnings).toEqual([]);

    const b = await open("tai-khoan-b");
    await b.importAll(data, "merge");
    const imported = await b.exportAll();

    expect(imported.jobs).toEqual(exported.jobs);
    expect(imported.candidates).toEqual(exported.candidates);
    expect(imported.activities).toEqual(exported.activities);
    expect(imported.templates).toEqual(exported.templates);
    expect({ ...imported.settings, currentUserName: "" }).toEqual({ ...exported.settings, currentUserName: "" });
    const report = (d: typeof exported) => computeReport(d, {}, TODAY);
    expect(report(imported)).toEqual(report(exported));
    expect((await b.get("jobs", job.id))?.openedAt).toBe("2026-10-15");
    a.close();
    b.close();
  });

  it("hai tài khoản không thấy dữ liệu của nhau", async () => {
    const a = await open("rieng-a");
    const b = await open("rieng-b");
    await a.upsert("candidates", { fullName: "Chỉ của A" });
    expect(await b.list("candidates")).toEqual([]);
    a.close();
    b.close();
  });
});
