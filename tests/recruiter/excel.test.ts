import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { backupStatus } from "../../src/lib/recruiter/backup";
import { datasetToXlsx, ExcelImportError, SHEET_COLUMNS, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { computeReport } from "../../src/lib/recruiter/report";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { candidate, dataset, job, moved } from "./fixtures";

const demo = () => {
  const file = readFileSync(new URL("./data/DuLieu_DEMO.xlsx", import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

async function load(buffer: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

const headers = (wb: ExcelJS.Workbook, name: string) => (wb.getWorksheet(name)!.getRow(1).values as string[]).slice(1);

describe("excel", () => {
  it("đọc được file do bản HTML tạo", async () => {
    const { data, warnings } = await xlsxToDataset(demo());
    expect(warnings).toEqual([]);
    expect([data.jobs.length, data.candidates.length, data.activities.length, data.templates.length]).toEqual([3, 70, 253, 9]);
    expect(data.settings.sources.length).toBeGreaterThan(0);
    expect(data.candidates.every((c) => c.fullName && /^\d{4}-\d{2}-\d{2}$/.test(c.receivedDate))).toBe(true);
    // Phễu khớp với computeReport() của bản HTML trên cùng file
    expect(computeReport(data, {}, "2026-12-09").funnel).toEqual([70, 29, 28, 18, 18, 7, 5, 4, 0]);
  });

  it("xuất → nhập lại cho ra dữ liệu và báo cáo giống hệt", async () => {
    const { data } = await xlsxToDataset(demo());
    const again = await xlsxToDataset(await datasetToXlsx(data));
    expect(again.warnings).toEqual([]);
    expect(again.data).toEqual(data);
    expect(computeReport(again.data, {}, "2026-12-09")).toEqual(computeReport(data, {}, "2026-12-09"));
  });

  it("giữ nguyên xóa mềm, ô trống, nhiều dòng, công thức giả, cột và cài đặt lạ", async () => {
    const data = dataset({
      jobs: [job("J1", { hidden: true, description: "dòng 1\ndòng 2", headcount: 0 })],
      candidates: [
        candidate("a", { phone: "0912345678", aiScore: 0, yearsExp: "2.5", hidden: true, extra: { CotRieng: "x1" } }),
        candidate("b", { aiScore: null, yearsExp: "2-3 năm", fullName: "=HYPERLINK(\"http://x\")" }),
      ],
      activities: [moved("a", "Đã PV", "2026-11-02", { fromStatus: "Hẹn PV", content: "ghi chú", by: "Lan" })],
    });
    data.settings = { ...data.settings, staff: ["Lan", "Minh"], extra: [{ type: "MucRieng", value: "1" }] };
    const buffer = await datasetToXlsx(data);
    expect((await xlsxToDataset(buffer)).data).toEqual(data);
    // chuỗi bắt đầu bằng "=" được ghi thành chữ, không thành công thức
    const cell = (await load(buffer)).getWorksheet("UngVien")!.getRow(3).getCell(2);
    expect(cell.type).toBe(ExcelJS.ValueType.String);
  });

  it("giữ đúng tên sheet và thứ tự cột của bản HTML", async () => {
    const original = await load(demo());
    const exported = await load(await datasetToXlsx(dataset()));
    // các sheet có trong bản HTML giữ nguyên tên và thứ tự; CongViec là sheet thêm của vòng 3
    expect(exported.worksheets.map((w) => w.name).filter((n) => !["CongViec", "PhongVan", "ChiPhi"].includes(n))).toEqual(original.worksheets.map((w) => w.name));
    for (const name of Object.keys(SHEET_COLUMNS).filter((n) => !["CongViec", "PhongVan", "ChiPhi"].includes(n))) {
      const expected = headers(original, name);
      expect(headers(exported, name).slice(0, expected.length)).toEqual(expected);
    }
  });

  it("chịu được file đã bị sửa tay bằng Excel", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("UngVien");
    ws.addRow(["MaUV", "HoTen", "SDT", "TrangThai", "NgayNhanCV", "NgayPV", "GioPV", "Email"]);
    ws.addRow(["u1", "An", 912345678, "Trạng thái lạ", new Date(Date.UTC(2026, 10, 2)), "5/11/2026", 0.5, { text: "a@x.vn", hyperlink: "mailto:a@x.vn" }]);
    ws.addRow(["", "Không có mã"]);
    const { data, warnings } = await xlsxToDataset((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(data.candidates).toHaveLength(1);
    expect(data.candidates[0]).toMatchObject({
      phone: "0912345678", status: "Mới", receivedDate: "2026-11-02", interviewDate: "2026-11-05",
      interviewTime: "12:00", email: "a@x.vn",
    });
    expect(warnings).toHaveLength(2);
  });

  it("từ chối file không phải dữ liệu tuyển dụng", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Sheet1").addRow(["a"]);
    await expect(xlsxToDataset((await wb.xlsx.writeBuffer()) as ArrayBuffer)).rejects.toThrow(ExcelImportError);
    await expect(xlsxToDataset(new TextEncoder().encode("không phải xlsx").buffer as ArrayBuffer)).rejects.toThrow(ExcelImportError);
  });

  it("xóa dữ liệu trình duyệt rồi nhập lại file sao lưu cho ra y hệt", async () => {
    const first = await createLocalStore({ userId: "excel-a" });
    await first.upsert("candidates", { fullName: "An", jobId: "VT001", status: "Đạt sàng lọc" });
    const exported = await first.exportAll();
    const fresh = await createLocalStore({ userId: "excel-b" });
    await fresh.importAll((await xlsxToDataset(await datasetToXlsx(exported))).data, "merge");
    expect(await fresh.exportAll()).toEqual(exported);
    first.close();
    fresh.close();
  });
});

describe("backupStatus", () => {
  const meta = { createdAt: "2026-11-01 08:00:00", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: true };

  it("không nhắc khi chưa có gì để sao lưu", () => {
    expect(backupStatus(meta, "2026-12-09")).toMatchObject({ overdue: false, label: "Chưa có dữ liệu cần sao lưu" });
  });

  it("nhắc khi quá 7 ngày chưa sao lưu thay đổi", () => {
    const changed = { ...meta, pristine: false, lastBackupAt: "2026-12-01 09:00:00", lastChangeAt: "2026-12-02 09:00:00" };
    expect(backupStatus(changed, "2026-12-09")).toMatchObject({ overdue: true, label: "Chưa sao lưu 8 ngày" });
    expect(backupStatus(changed, "2026-12-08").overdue).toBe(false);
    expect(backupStatus({ ...changed, lastBackupAt: "2026-12-03 09:00:00" }, "2026-12-30")).toMatchObject({
      upToDate: true, overdue: false, label: "Đã sao lưu lúc 03/12/2026 09:00",
    });
  });
});
