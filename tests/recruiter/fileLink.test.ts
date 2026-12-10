import "fake-indexeddb/auto";
import ExcelJS from "exceljs";
import { afterEach, describe, expect, it } from "vitest";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { dataSignature, FileSyncError, syncWithFile, type LinkedFile } from "../../src/lib/recruiter/fileLink";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";

/** File giả trong bộ nhớ. */
function memoryFile(initial = new ArrayBuffer(0)) {
  const file = { content: initial, writes: 0 };
  const handle: LinkedFile = {
    name: "DuLieu.xlsx",
    getFile: async () => ({ size: file.content.byteLength, arrayBuffer: async () => file.content.slice(0) }),
    createWritable: async () => ({
      write: async (data) => void ((file.content = data), file.writes++),
      close: async () => {},
    }),
  };
  return { file, handle };
}

const opened: RecruiterStore[] = [];
const open = async () => {
  const store = await createLocalStore({ userId: crypto.randomUUID() });
  opened.push(store);
  return store;
};
afterEach(() => opened.splice(0).forEach((s) => s.close()));

const names = async (buffer: ArrayBuffer) => (await xlsxToDataset(buffer)).data.candidates.map((c) => c.fullName).sort();

describe("liên kết file Excel", () => {
  it("ghi file mới và đánh dấu đã sao lưu", async () => {
    const store = await open();
    await store.upsert("candidates", { fullName: "An" });
    const { file, handle } = memoryFile();
    const signature = await syncWithFile(store, handle);
    expect(await names(file.content)).toEqual(["An"]);
    expect((await store.getMeta()).lastBackupAt).not.toBe("");
    // chỉ đổi thông tin phụ thì dấu vân tay không đổi → không ghi lặp vô tận
    expect(await dataSignature(store)).toBe(signature);
  });

  it("hai máy dùng chung một file không đè mất dữ liệu của nhau", async () => {
    const { file, handle } = memoryFile();
    const a = await open();
    await a.upsert("candidates", { fullName: "Của máy A" });
    await syncWithFile(a, handle);

    const b = await open();
    await syncWithFile(b, handle); // máy mới nhận dữ liệu trong file
    await b.upsert("candidates", { fullName: "Của máy B" });
    await syncWithFile(b, handle);
    await a.upsert("candidates", { fullName: "A thêm nữa" });
    await syncWithFile(a, handle);

    expect(await names(file.content)).toEqual(["A thêm nữa", "Của máy A", "Của máy B"]);
    expect(await a.list("candidates")).toHaveLength(3);
    expect(await a.list("templates")).toHaveLength(11);
  });

  it("không ghi đè file không phải dữ liệu tuyển dụng hoặc đọc không trọn vẹn", async () => {
    const store = await open();
    const junk = memoryFile(new TextEncoder().encode("tài liệu khác").buffer as ArrayBuffer);
    await expect(syncWithFile(store, junk.handle)).rejects.toThrow(FileSyncError);
    expect(junk.file.writes).toBe(0);

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("UngVien");
    ws.addRow(["MaUV", "HoTen"]);
    ws.addRow(["", "Dòng thêm tay chưa có mã"]);
    const edited = memoryFile((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    await expect(syncWithFile(store, edited.handle)).rejects.toThrow(/chưa ghi đè/);
    expect(edited.file.writes).toBe(0);
  });

  it("file đang bị khóa thì báo và không đánh dấu đã sao lưu", async () => {
    const store = await open();
    const { handle } = memoryFile(await datasetToXlsx(await store.exportAll()));
    handle.createWritable = async () => {
      throw new Error("locked");
    };
    await expect(syncWithFile(store, handle)).rejects.toThrow(/đóng Excel/);
    expect((await store.getMeta()).lastBackupAt).toBe("");
  });
});
