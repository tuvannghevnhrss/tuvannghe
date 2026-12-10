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

describe("dữ liệu vòng 3 đi qua Excel", () => {
  it("việc, vòng phỏng vấn, chi phí, đồng ý, thử việc, ẩn danh: tài khoản khác nhận đủ và báo cáo y hệt", async () => {
    const a = await open("v3-a");
    await a.saveSettings({ currentUserName: "Lan", probationDays: 45, retentionMonths: 24, signerName: "Ký" });
    const c1 = await a.upsert("candidates", { id: "c1", fullName: "An", phone: "0911000111", jobId: "VT001", source: "TopCV", status: "Gửi offer", expectedSalary: "15-18 triệu", offerSalary: "16tr", consentStatus: "Đã đồng ý", consentDate: "2026-12-01" });
    await a.upsert("candidates", { id: "c2", fullName: "Bình", phone: "0922000222", jobId: "VT001", source: "TopCV" });
    await a.upsert("candidates", { id: "c1", status: "Đã nhận việc", startDate: "2026-12-01" });
    await a.upsert("candidates", { id: "c1", status: "Qua thử việc" });
    await a.upsert("interviews", { candidateId: "c1", date: "2026-11-20", time: "09:00", interviewers: ["Lan", "Minh"], status: "Đã PV", recommendation: "Đạt", scores: [{ criterion: "Giao tiếp", score: 5, note: "tốt" }] });
    await a.upsert("tasks", { candidateId: "c2", title: "Gọi lại Bình", dueDate: "2026-12-12", dueTime: "09:30" });
    await a.upsert("sourceCosts", { source: "TopCV", month: "2026-11", amount: 3_000_000, note: "Gói đăng tin" });
    await a.anonymizePerson((await a.get("candidates", "c2"))!.personKey, "expired");
    expect(c1.personKey).toBeTruthy();
    const exported = await a.exportAll();

    const { data, warnings } = await xlsxToDataset(await datasetToXlsx(exported));
    expect(warnings).toEqual([]);
    const b = await open("v3-b");
    await b.importAll(data, "merge");
    const imported = await b.exportAll();

    for (const key of ["jobs", "candidates", "activities", "templates", "tasks", "interviews", "sourceCosts"] as const) {
      expect(imported[key], key).toEqual(exported[key]);
    }
    expect({ ...imported.settings, currentUserName: "" }).toEqual({ ...exported.settings, currentUserName: "" });
    expect(computeReport(imported, {}, TODAY)).toEqual(computeReport(exported, {}, TODAY));
    // nội dung đã ẩn danh không quay lại qua file
    expect(JSON.stringify(imported)).not.toContain("0922000222");
    a.close();
    b.close();
  });
});
