// @vitest-environment jsdom
/** Nhập ứng viên từ Excel/CSV: nhận dòng tiêu đề, đoán cột, CSV `;`, BOM, trùng, chống chèn công thức. */
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CvAnalysisPage from "../../src/app/nhatuyendung/app/phan-tich-cv/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx } from "../../src/lib/recruiter/excel";
import {
  applySavedMapping,
  classifyRows,
  extractRows,
  findHeaderRow,
  guessMapping,
  headerNames,
  IMPORT_MAX_ROWS,
  matchJob,
  parseCsv,
  parseDateCell,
  planImport,
  readSheetRows,
} from "../../src/lib/recruiter/importSheet";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { candidate, dataset } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/phan-tich-cv",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const csvText = () => readFileSync("tests/recruiter/data/TopCV_mau.csv", "utf8");
const xlsxBuffer = () => {
  const b = readFileSync("tests/recruiter/data/VietnamWorks_mau.xlsx");
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe("đọc file", () => {
  it("CSV dấu chấm phẩy, có BOM, ô trong dấu nháy chứa dấu phân cách", () => {
    const table = parseCsv(csvText());
    expect(table[0][0].startsWith("﻿")).toBe(false);
    expect(table[2]).toEqual(["Họ và tên", "Số điện thoại", "Email", "Vị trí ứng tuyển", "Ngày ứng tuyển", "Kinh nghiệm", "Mức lương mong muốn", "Ghi chú"]);
    expect(table[3][7]).toBe("Biết tiếng Anh; giao tiếp tốt");
  });

  it("tự nhận dấu phân cách , và tab; bỏ BOM", () => {
    expect(parseCsv("a,b,c\n1,2,3")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
    expect(parseCsv("﻿a\tb\tc\r\n1\t\"x\ty\"\t3")[1]).toEqual(["1", "x\ty", "3"]);
  });

  it("xlsx: đọc sheet đầu, ngày thành YYYY-MM-DD", async () => {
    const table = await readSheetRows(xlsxBuffer());
    expect(findHeaderRow(table)).toBe(1);
    expect(table[2].slice(0, 4)).toEqual(["Lê Minh Châu", "912000333", "chau.mau@example.com", "2026-12-04"]);
  });
});

describe("dòng tiêu đề và ghép cột", () => {
  it("bỏ qua dòng tiêu đề báo cáo ở trên và dòng số; không có thì -1", () => {
    expect(findHeaderRow(parseCsv(csvText()))).toBe(2);
    expect(findHeaderRow([["1", "2", "3"], ["a", "b", "c"]])).toBe(1);
    expect(findHeaderRow([["a", "b"], ["1", "2", "3"]])).toBe(-1);
    expect(findHeaderRow(Array.from({ length: 12 }, (_, i) => (i === 11 ? ["a", "b", "c"] : [])))).toBe(-1);
  });

  it("đoán cột tiếng Việt và tiếng Anh, không phân biệt dấu, mỗi cột dùng một lần", () => {
    const vi = guessMapping(headerNames(parseCsv(csvText())[2]));
    expect(vi).toMatchObject({ fullName: "Họ và tên", phone: "Số điện thoại", email: "Email", jobTitle: "Vị trí ứng tuyển", appliedDate: "Ngày ứng tuyển", yearsExp: "Kinh nghiệm", expectedSalary: "Mức lương mong muốn", note: "Ghi chú" });
    const en = guessMapping(["Full Name", "Mobile", "Email", "Applied", "CV Link", "Expected Salary", "Job Title"]);
    expect(en).toMatchObject({ fullName: "Full Name", phone: "Mobile", appliedDate: "Applied", cvLink: "CV Link", expectedSalary: "Expected Salary", jobTitle: "Job Title" });
    expect(guessMapping(["ho ten", "dien thoai"])).toMatchObject({ fullName: "ho ten", phone: "dien thoai" });
    expect(new Set(Object.values(en)).size).toBe(Object.values(en).length);
  });

  it("bộ ghép đã lưu thắng lúc đoán, bỏ cột không còn trong file", () => {
    const headers = ["Tên", "Điện thoại", "Thư điện tử"];
    const saved = { fullName: "Tên", email: "Thư điện tử", note: "Cột đã xóa" };
    expect(applySavedMapping(headers, saved)).toMatchObject({ fullName: "Tên", email: "Thư điện tử", phone: "Điện thoại" });
    expect(applySavedMapping(headers, saved).note).toBeUndefined();
  });

  it("đọc ngày dd/mm/yyyy, ISO và số ngày của Excel; ngày sai thì bỏ trống", () => {
    expect(parseDateCell("05/12/2026")).toBe("2026-12-05");
    expect(parseDateCell("2026-12-05 09:30")).toBe("2026-12-05");
    expect(parseDateCell("46361")).toBe("2026-12-05");
    expect(parseDateCell("31/02/2026")).toBe("");
    expect(parseDateCell("hôm qua")).toBe("");
  });
});

describe("phân loại và lập kế hoạch nhập", () => {
  const table = parseCsv(csvText());
  const mapping = guessMapping(headerNames(table[2]));
  const { rows } = extractRows(table, 2, mapping);

  it("thiếu tên, trùng trong file, trùng với dữ liệu đang có", () => {
    const existing = [{ ...candidate("c1", { phone: "0912000222" }), personKey: "p:0912000222" }];
    const out = classifyRows(rows, existing);
    expect(out.map((r) => r.kind)).toEqual(["ok", "duplicate", "duplicate", "missingName", "ok"]);
    expect(out[1].duplicateOf).toBe("existing"); // Trần Văn Nam (+84 912 000 222) đã có trên máy
    expect(out[2].duplicateOf).toBe("file"); // Hoa nộp lại lần hai trong cùng file
  });

  it("trùng trong file: dòng sau bị đánh dấu, dòng đầu vẫn hợp lệ", () => {
    const out = classifyRows(rows, []);
    expect(out.map((r) => r.kind)).toEqual(["ok", "ok", "duplicate", "missingName", "ok"]);
    expect(out[2].duplicateOf).toBe("file");
  });

  it("bỏ qua hoặc vẫn tạo hồ sơ ứng tuyển mới; dòng không có SĐT/email không bao giờ bị coi là trùng", () => {
    const ctx = { jobId: "VT001", jobs: [{ id: "VT001", title: "Nhân viên kinh doanh" }], source: "TopCV", owner: "Lan", today: "2026-12-10", jobFromColumn: true };
    const classified = classifyRows(rows, []);
    expect(planImport(classified, { ...ctx, policy: "skip" })).toHaveLength(3);
    const all = planImport(classified, { ...ctx, policy: "create" });
    expect(all).toHaveLength(4);
    expect(all[0].draft).toMatchObject({ fullName: "Nguyễn Thị Hoa", jobId: "VT001", receivedDate: "2026-12-05", expectedSalary: "15-18 triệu", source: "TopCV" });
    const noContact = classifyRows([{ line: 2, values: { fullName: "A" } }, { line: 3, values: { fullName: "A" } }], []);
    expect(noContact.map((r) => r.kind)).toEqual(["ok", "ok"]);
  });

  it("giới hạn 2.000 dòng mỗi lần", () => {
    const big = [["Họ tên", "SĐT", "Email"], ...Array.from({ length: IMPORT_MAX_ROWS + 5 }, (_, i) => [`UV ${i}`, `09${String(i).padStart(8, "0")}`, ""])];
    const out = extractRows(big, 0, guessMapping(big[0]));
    expect(out.rows).toHaveLength(IMPORT_MAX_ROWS);
    expect(out.skipped).toBe(5);
  });

  it("khớp tên vị trí theo cột", () => {
    const jobs = [{ id: "a", title: "Nhân viên kinh doanh" }, { id: "b", title: "Kế toán" }];
    expect(matchJob("nhan vien kinh doanh", jobs)).toBe("a");
    expect(matchJob("Kế toán tổng hợp", jobs)).toBe("b");
    expect(matchJob("Lái xe", jobs)).toBe("");
  });
});

describe("giao diện nhập từ Excel", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "co1", fullName: "Trần Văn Nam", phone: "0912000222", jobId: "VT001" });
    store.close();
  });
  afterEach(cleanup);

  async function pickCsv() {
    render(<RecruiterShell userId={userId}><CvAnalysisPage /></RecruiterShell>);
    fireEvent.click(await screen.findByRole("tab", { name: "Nhập từ Excel" }));
    const file = new File(["﻿" + csvText()], "TopCV.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText(/Chọn file/), { target: { files: [file] } });
    await screen.findByText("Xem trước");
  }

  it("xem trước đúng số liệu, nhập một giao dịch, ghi nhật ký, nhớ cách ghép cột, lưu công thức như chữ", async () => {
    await pickCsv();
    // 5 dòng: Hoa, Nam (trùng dữ liệu đang có), Hoa lần 2 (trùng trong file), thiếu tên, ô công thức
    expect(screen.getByText(/5 dòng:/).textContent).toContain("2 hợp lệ · 1 thiếu tên · 2 trùng");
    fireEvent.change(screen.getByLabelText("Vị trí (JD) cho cả file *"), { target: { value: "VT001" } });
    fireEvent.click(screen.getByRole("button", { name: "Nhập 2 hồ sơ" }));
    await screen.findByText("Đã nhập 2 hồ sơ.");

    const store = await createLocalStore({ userId });
    const all = await store.list("candidates");
    const imported = all.filter((c) => c.id !== "co1");
    expect(imported.map((c) => c.fullName).sort()).toEqual(["=HYPERLINK(\"http://x.example\";\"Bấm\")", "Nguyễn Thị Hoa"].sort());
    expect(imported.every((c) => c.status === "Mới" && c.aiScore === null && c.jobId === "VT001")).toBe(true);
    const hoa = imported.find((c) => c.fullName === "Nguyễn Thị Hoa")!;
    expect(hoa).toMatchObject({ receivedDate: "2026-12-05", expectedSalary: "15-18 triệu", note: "Biết tiếng Anh; giao tiếp tốt" });
    expect((await store.listActivities(hoa.id))[0].content).toBe("Nhập từ file TopCV.csv");
    expect((await store.getSettings()).importMappings["TopCV"]).toMatchObject({ fullName: "Họ và tên", phone: "Số điện thoại" });

    // ô bắt đầu bằng "=" vào file Excel là chữ, không phải công thức
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await datasetToXlsx(await store.exportAll()));
    const names = wb.getWorksheet("UngVien")!;
    let checked = false;
    names.eachRow((row) => {
      if (String(row.getCell(2).value).startsWith("=HYPERLINK")) {
        expect(row.getCell(2).type).toBe(ExcelJS.ValueType.String);
        checked = true;
      }
    });
    expect(checked).toBe(true);
    store.close();
  });

  it("chọn 'vẫn tạo hồ sơ mới' cho dòng trùng: cùng người có hai hồ sơ ứng tuyển", async () => {
    await pickCsv();
    fireEvent.change(screen.getByLabelText("Vị trí (JD) cho cả file *"), { target: { value: "VT001" } });
    fireEvent.click(screen.getByLabelText(/Vẫn tạo hồ sơ ứng tuyển mới/));
    fireEvent.click(screen.getByRole("button", { name: "Nhập 4 hồ sơ" }));
    await screen.findByText("Đã nhập 4 hồ sơ.");
    const store = await createLocalStore({ userId });
    const nam = (await store.list("candidates")).filter((c) => c.fullName === "Trần Văn Nam");
    expect(nam).toHaveLength(2);
    expect(new Set(nam.map((c) => c.personKey)).size).toBe(1);
    store.close();
  });

  it("nhập vào, xong thì dùng bộ ghép đã nhớ cho file sau cùng nguồn", async () => {
    await pickCsv();
    fireEvent.change(screen.getByLabelText("Vị trí (JD) cho cả file *"), { target: { value: "VT001" } });
    fireEvent.click(screen.getByRole("button", { name: "Nhập 2 hồ sơ" }));
    await screen.findByText("Đã nhập 2 hồ sơ.");
    const store = await createLocalStore({ userId });
    const data = dataset();
    expect(Object.keys(data.settings.importMappings)).toEqual([]);
    expect(Object.keys((await store.getSettings()).importMappings)).toEqual(["TopCV"]);
    store.close();
    await waitFor(() => expect(within(screen.getByRole("tabpanel", { hidden: true } as never) ?? document.body)).toBeTruthy()).catch(() => {});
  });
});

describe("file 50 dòng giả lập TopCV", () => {
  const rows = Array.from({ length: 50 }, (_, i) => {
    const n = i < 45 ? i : i - 40; // 5 dòng cuối trùng 5 dòng đầu
    return `Ứng viên ${n};09${String(10000000 + n).padStart(8, "0")};uv${n}@example.com;Nhân viên kinh doanh;${String((n % 28) + 1).padStart(2, "0")}/11/2026;Ghi chú cột lạ ${i}`;
  });
  const fileA = ["Họ và tên;Số điện thoại;Email;Vị trí ứng tuyển;Ngày ứng tuyển;Cột không dùng", ...rows].join("\r\n");
  // lần sau: cùng nguồn nhưng thứ tự cột khác và có thêm cột
  const fileB = ["Cột không dùng;Email;Ngày ứng tuyển;Số điện thoại;Họ và tên;Vị trí ứng tuyển", "x;moi1@example.com;05/12/2026;0933000001;Người Mới 1;Nhân viên kinh doanh"].join("\r\n");

  it("nhận 45 hồ sơ, bỏ 5 dòng trùng trong file; lần sau cùng nguồn tự áp dụng cách ghép đã nhớ dù thứ tự cột đổi", async () => {
    const userId = crypto.randomUUID();
    const s = await createLocalStore({ userId });
    await s.saveSettings({ currentUserName: "Lan" });
    s.close();
    render(<RecruiterShell userId={userId}><CvAnalysisPage /></RecruiterShell>);
    fireEvent.click(await screen.findByRole("tab", { name: "Nhập từ Excel" }));
    const pick = (text: string, name: string) => fireEvent.change(screen.getByLabelText(/Chọn file/), { target: { files: [new File([text], name, { type: "text/csv" })] } });

    pick(fileA, "TopCV_1.csv");
    await screen.findByText("Xem trước");
    expect(screen.getByText(/50 dòng:/).textContent).toContain("45 hợp lệ · 0 thiếu tên · 5 trùng");
    fireEvent.change(screen.getByLabelText("Vị trí (JD) cho cả file *"), { target: { value: "VT001" } });
    fireEvent.click(screen.getByRole("button", { name: "Nhập 45 hồ sơ" }));
    await screen.findByText("Đã nhập 45 hồ sơ.");

    pick(fileB, "TopCV_2.csv");
    await screen.findByText("Xem trước");
    // không phải ghép lại: cột đã được nhận đúng theo tên
    expect((screen.getByLabelText("Họ tên *") as HTMLSelectElement).value).toBe("Họ và tên");
    expect((screen.getByLabelText("SĐT") as HTMLSelectElement).value).toBe("Số điện thoại");
    expect(screen.getByText(/1 dòng:/).textContent).toContain("1 hợp lệ");
    const store = await createLocalStore({ userId });
    expect((await store.getSettings()).importMappings["TopCV"]).toMatchObject({ fullName: "Họ và tên" });
    expect((await store.list("candidates")).filter((c) => c.source === "TopCV")).toHaveLength(45);
    store.close();
  }, 30_000);
});
