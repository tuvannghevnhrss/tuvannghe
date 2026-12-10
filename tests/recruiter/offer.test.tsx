// @vitest-environment jsdom
/** Thư offer: điền biến, file .docx hợp lệ, trang in A4, logo, cài đặt, nhật ký. */
import "fake-indexeddb/auto";
import { createRequire } from "node:module";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import {
  buildOfferVars,
  DEFAULT_OFFER_LETTER,
  imageSize,
  isLogoDataUrl,
  longDate,
  offerFileName,
  offerLetterPrintHtml,
  offerLetterToDocx,
  OFFER_VARIABLES,
  renderOfferLetter,
} from "../../src/lib/recruiter/offer";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { candidate, dataset, job } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/ung-vien",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

// jszip là thư viện nội bộ của docx; dùng để mở file .docx kiểm tra
type Zip = { files: Record<string, unknown>; file(name: string): { async(type: "string"): Promise<string> } | null };
const JSZip = createRequire(createRequire(import.meta.url).resolve("docx"))("jszip") as { loadAsync(data: Uint8Array | ArrayBuffer): Promise<Zip> };

/** jsdom chưa có Blob.arrayBuffer / stream: đọc qua FileReader. */
const blobBytes = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

// PNG 2x1 (hợp lệ) và JPEG tối thiểu có SOF0 3x5
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
const PNG_URL = `data:image/png;base64,${PNG_B64}`;
const JPEG_BYTES = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x05, 0x00, 0x03, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9]);

const TODAY = "2026-12-10";
const settings = () => ({ ...dataset().settings, companyName: "Công ty ABC", contactEmail: "hr@abc.vn", contactPhone: "0900000000", defaultPlace: "12 Lê Lợi, Q1", signerName: "Nguyễn Văn Ký", signerTitle: "Giám đốc nhân sự", probationDays: 60 });
const offerCandidate = () => candidate("c1", { fullName: "Trần Thị An", jobId: "VT9", status: "Gửi offer", offerSalary: "16.500.000 đ", startDate: "2027-01-04", offerDeadline: "2026-12-20", owner: "Lan" });

describe("điền thư", () => {
  it("điền đầy đủ biến: không còn {biến} hay chỗ trống khi hồ sơ đủ thông tin", () => {
    const letter = renderOfferLetter(offerCandidate(), job("VT9", { title: "Nhân viên kinh doanh", department: "Kinh doanh" }), settings(), TODAY);
    expect(letter.missing).toEqual([]);
    expect(letter.text).not.toMatch(/\{\w+\}/);
    expect(letter.text).toContain("Ngày 10 tháng 12 năm 2026");
    expect(letter.text).toContain("Kính gửi: Trần Thị An");
    expect(letter.text).toContain("Nhân viên kinh doanh (Kinh doanh)");
    expect(letter.text).toContain("Mức thu nhập: 16.500.000 đ");
    expect(letter.text).toContain("Thời gian thử việc: 60 ngày");
    expect(letter.text).toContain("Giám đốc nhân sự\nNguyễn Văn Ký");
    expect(letter.text).toContain("hr@abc.vn");
  });

  it("mọi biến được liệt kê đều có giá trị; thiếu dữ liệu hồ sơ thì báo rõ chỗ còn thiếu", () => {
    const vars = buildOfferVars(offerCandidate(), job("VT9"), settings(), TODAY);
    for (const name of OFFER_VARIABLES) expect(vars, name).toHaveProperty(name);
    const thin = renderOfferLetter(candidate("c2", { fullName: "B", status: "Gửi offer" }), undefined, { ...settings(), signerName: "", currentUserName: "" }, TODAY);
    expect(thin.missing).toEqual(expect.arrayContaining(["mức lương", "ngày nhận việc", "hạn phản hồi", "người ký"]));
  });

  it("mẫu riêng thay mẫu mặc định; biến lạ được báo", () => {
    const custom = renderOfferLetter(offerCandidate(), undefined, { ...settings(), offerLetterTemplate: "Gửi {ho_ten} - {luong_offer} - {khong_co}" }, TODAY);
    expect(custom.text).toBe("Gửi Trần Thị An - 16.500.000 đ - {khong_co}");
    expect(custom.missing).toContain("{khong_co}");
    expect(renderOfferLetter(offerCandidate(), undefined, { ...settings(), offerLetterTemplate: "  " }, TODAY).text).toContain("THƯ MỜI NHẬN VIỆC");
    expect(longDate("2026-01-05")).toBe("Ngày 5 tháng 1 năm 2026");
    expect(offerFileName({ fullName: "Đặng Thị Ánh" }, "docx")).toBe("Thu-moi-nhan-viec-Dang-Thi-Anh.docx");
  });
});

describe("logo", () => {
  it("đọc kích thước PNG và JPEG; nhận dạng data URL hợp lệ", () => {
    expect(imageSize(Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0)))).toEqual({ width: 2, height: 1, type: "png" });
    expect(imageSize(JPEG_BYTES)).toEqual({ width: 3, height: 5, type: "jpg" });
    expect(imageSize(Uint8Array.from([1, 2, 3]))).toBeNull();
    expect(isLogoDataUrl(PNG_URL)).toBe(true);
    expect(isLogoDataUrl("data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(isLogoDataUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("file Word", () => {
  it("là zip hợp lệ chứa word/document.xml với đủ nội dung, khổ A4, Times New Roman 12pt", async () => {
    const letter = renderOfferLetter(offerCandidate(), job("VT9", { title: "Nhân viên kinh doanh" }), settings(), TODAY);
    const bytes = await offerLetterToDocx(letter.text);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(["word/document.xml", "[Content_Types].xml"]));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Trần Thị An");
    expect(xml).toContain("16.500.000 đ");
    expect(xml).toContain("THƯ MỜI NHẬN VIỆC");
    expect(xml).toMatch(/w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
    expect(xml).toContain('w:sz w:val="24"');
    expect(xml).toContain("Times New Roman");
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/"))).toBe(false);
  });

  it("có logo thì nhúng ảnh vào file; logo hỏng bị bỏ qua, không làm lỗi", async () => {
    const zip = await JSZip.loadAsync(await offerLetterToDocx("Nội dung", PNG_URL));
    expect(Object.keys(zip.files).filter((f) => f.startsWith("word/media/"))).toHaveLength(1);
    const broken = await JSZip.loadAsync(await offerLetterToDocx("Nội dung", "data:image/png;base64,AAAA"));
    expect(Object.keys(broken.files).some((f) => f.startsWith("word/media/"))).toBe(false);
  });

  it("ký tự đặc biệt không làm hỏng XML", async () => {
    const zip = await JSZip.loadAsync(await offerLetterToDocx('Lương <15tr> & "thưởng" \'KPI\''));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("&lt;15tr&gt; &amp;");
    expect(() => new DOMParser().parseFromString(xml, "application/xml")).not.toThrow();
    expect(new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror")).toBeNull();
  });
});

describe("trang in", () => {
  it("khổ A4, lề chuẩn, chữ 12pt; chặn chèn HTML; chỉ nhận logo hợp lệ", () => {
    const html = offerLetterPrintHtml("THƯ MỜI NHẬN VIỆC\n\nKính gửi: <script>alert(1)</script>", PNG_URL);
    expect(html).toContain("size: A4");
    expect(html).toContain("margin: 20mm 20mm 20mm 25mm");
    expect(html).toMatch(/font: 12pt/);
    expect(html).toContain('<p class="h">THƯ MỜI NHẬN VIỆC</p>');
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain(`src="${PNG_URL}"`);
    expect(offerLetterPrintHtml("x", 'x" onerror="alert(1)')).not.toContain("<img");
  });
  it("mẫu mặc định có đủ phần chính", () => {
    for (const part of ["{ho_ten}", "{luong_offer}", "{thoi_gian_thu_viec}", "{nguoi_ky}", "{chuc_vu_nguoi_ky}", "{ngay_hom_nay}"]) expect(DEFAULT_OFFER_LETTER).toContain(part);
  });
});

describe("Excel", () => {
  it("mẫu thư và người ký đi theo file; logo không vào file và không bị file nhập xóa", async () => {
    const data = dataset();
    data.settings = { ...data.settings, offerLetterTemplate: "Thư {ho_ten}\nDòng 2", signerName: "Ký", signerTitle: "GĐ", logoDataUrl: PNG_URL };
    const back = (await xlsxToDataset(await datasetToXlsx(data))).data;
    expect(back.settings).toMatchObject({ offerLetterTemplate: "Thư {ho_ten}\nDòng 2", signerName: "Ký", signerTitle: "GĐ", logoDataUrl: "" });

    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await store.saveSettings({ logoDataUrl: PNG_URL });
    await store.importAll(back, "replace");
    expect((await store.getSettings()).logoDataUrl).toBe(PNG_URL);
    expect((await store.getSettings()).signerName).toBe("Ký");
    store.close();
  });
});

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC", signerName: "Nguyễn Văn Ký", signerTitle: "Giám đốc" });
    await store.upsert("candidates", { id: "u1", fullName: "Trần An", jobId: "VT001", status: "Gửi offer", offerSalary: "15 triệu", startDate: "2027-01-04", offerDeadline: "2026-12-20" });
    await store.upsert("candidates", { id: "u2", fullName: "Lê Mới", jobId: "VT001", status: "Mới" });
    store.close();
    vi.stubGlobal("confirm", () => true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("nút Xuất thư offer chỉ có ở bước offer; xem trước, tải Word và ghi nhật ký", async () => {
    const downloads: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => (downloads.push(b as Blob), "blob:x"));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Lê Mới", { selector: "td button" }));
    expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Xuất thư offer" })).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đóng" }));

    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xuất thư offer" }));
    const area = (await screen.findByLabelText(/Nội dung thư/)) as HTMLTextAreaElement;
    expect(area.value).toContain("Kính gửi: Trần An");
    expect(area.value).toContain("Mức thu nhập: 15 triệu");
    expect(area.value).toContain("Nguyễn Văn Ký");
    fireEvent.change(area, { target: { value: area.value + "\nGhi chú thêm" } });
    fireEvent.click(screen.getByRole("button", { name: "Tải Word (.docx)" }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    const zip = await JSZip.loadAsync(await blobBytes(downloads[0]));
    expect(await zip.file("word/document.xml")!.async("string")).toContain("Ghi chú thêm");
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const logs = (await s.listActivities("u1")).map((a) => a.content);
      s.close();
      expect(logs).toContain("Đã xuất thư offer (Word)");
    });
  }, 20_000);

  it("In / PDF mở trang in và ghi nhật ký", async () => {
    const opened: string[] = [];
    URL.createObjectURL = vi.fn(() => "blob:in");
    vi.spyOn(window, "open").mockImplementation((url) => (opened.push(String(url)), {} as Window));
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xuất thư offer" }));
    fireEvent.click(await screen.findByRole("button", { name: "In / PDF" }));
    await waitFor(() => expect(opened).toEqual(["blob:in"]));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const logs = (await s.listActivities("u1")).map((a) => a.content);
      s.close();
      expect(logs).toContain("Đã xuất thư offer (In / PDF)");
    });
  }, 20_000);

  it("Cài đặt: lưu mẫu và người ký; logo quá lớn hoặc sai loại bị từ chối, logo hợp lệ được lưu", async () => {
    mount(<SettingsPage />);
    const area = (await screen.findByLabelText("Nội dung thư")) as HTMLTextAreaElement;
    expect(area.value).toBe(DEFAULT_OFFER_LETTER);
    fireEvent.change(area, { target: { value: "Thư riêng cho {ho_ten}" } });
    fireEvent.change(screen.getByLabelText("Người ký"), { target: { value: "Ông Ký" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu mẫu thư" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const st = await s.getSettings();
      s.close();
      expect(st).toMatchObject({ offerLetterTemplate: "Thư riêng cho {ho_ten}", signerName: "Ông Ký" });
    });

    const pick = (file: File) => fireEvent.change(screen.getByLabelText(/Chọn logo/), { target: { files: [file] } });
    pick(new File(["x"], "logo.gif", { type: "image/gif" }));
    expect((await screen.findByRole("alert")).textContent).toContain("PNG hoặc JPEG");
    pick(new File([new Uint8Array(200 * 1024 + 1)], "big.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("200 KB"));
    pick(new File([Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0))], "ok.png", { type: "image/png" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const st = await s.getSettings();
      s.close();
      expect(st.logoDataUrl).toBe(PNG_URL);
    });
  }, 20_000);
});
