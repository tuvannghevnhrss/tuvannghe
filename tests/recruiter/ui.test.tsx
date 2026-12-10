// @vitest-environment jsdom
/** Chạy các luồng chính của giao diện trên DOM giả lập, với kho dữ liệu IndexedDB giả. */
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JobsPage from "../../src/app/nhatuyendung/app/vi-tri/page";
import ReportsPage from "../../src/app/nhatuyendung/app/bao-cao/page";
import HomePage from "../../src/app/nhatuyendung/app/page";
import MessagesPage from "../../src/app/nhatuyendung/app/tin-nhan/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import CvAnalysisPage from "../../src/app/nhatuyendung/app/phan-tich-cv/page";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import { DateInput, TimeInput } from "../../src/components/recruiter/DateInput";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { aiConfigKey } from "../../src/lib/recruiter/ai/config";
import { parseAiResult } from "../../src/lib/recruiter/ai/parseResult";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { queueItem } from "./fixtures";

const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search),
}));

let userId = "";
async function signedUp(id: string) {
  // đã qua màn hình chào: biết "Tôi là" và đã có dữ liệu riêng
  const store = await createLocalStore({ userId: id });
  await store.saveSettings({ currentUserName: "Tester", companyName: "Công ty ABC" });
  store.close();
}

beforeEach(async () => {
  userId = crypto.randomUUID();
  await signedUp(userId);
  search = "";
  push.mockClear();
  vi.stubGlobal("confirm", () => true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);
const inspect = () => createLocalStore({ userId });

const click = (name: string | RegExp, scope: Pick<typeof screen, "getByRole"> = screen) =>
  fireEvent.click(scope.getByRole("button", { name }));
const type = (label: string | RegExp, value: string, scope: Pick<typeof screen, "getByLabelText"> = screen) =>
  fireEvent.change(scope.getByLabelText(label), { target: { value } });

const AI_ANSWER = JSON.stringify({
  ho_ten: "Nguyễn Văn An",
  diem_phu_hop: 82,
  xep_loai: "A",
  tom_tat: "Phù hợp với vị trí",
  danh_gia_yeu_cau: [{ yeu_cau: "Kinh nghiệm B2B", dap_ung: "Có", bang_chung: "3 năm" }],
});
const CV = "Nguyễn Văn An - 0912 345 678 - an@example.com. " + "Ba năm bán hàng doanh nghiệp, đạt chỉ tiêu. ".repeat(4);

async function chooseJob() {
  await screen.findByText("Hàng chờ (0)");
  type("Vị trí tuyển (JD) *", "VT001");
}

describe("giao diện nhà tuyển dụng", () => {
  it("phân tích kiểu copy-dán: đọc kết quả, lưu hồ sơ, mở lại hồ sơ", async () => {
    mount(<CvAnalysisPage />);
    await chooseJob();
    click("+ Dán nội dung CV thủ công");
    type("Nội dung CV", CV);
    type("2) Dán kết quả AI", "Không phải JSON");
    click("Đọc kết quả");
    expect(screen.getByRole("alert").textContent).toContain("Không tìm thấy JSON");

    type("2) Dán kết quả AI", "```json\n" + AI_ANSWER + "\n```");
    click("Đọc kết quả");
    expect((screen.getByLabelText("Họ tên *") as HTMLInputElement).value).toBe("Nguyễn Văn An");
    expect((screen.getByLabelText("SĐT") as HTMLInputElement).value).toBe("0912345678");
    click("Lưu vào danh sách ứng viên");

    await screen.findByText("Đã lưu vào danh sách ứng viên.");
    const store = await inspect();
    const [saved] = await store.list("candidates");
    expect(saved).toMatchObject({ fullName: "Nguyễn Văn An", status: "Đạt sàng lọc", aiScore: 82, email: "an@example.com" });
    store.close();

    click("Mở hồ sơ");
    const drawer = within(screen.getByRole("dialog"));
    expect(drawer.getByText("Phù hợp với vị trí")).toBeTruthy();
  });

  it("chế độ API: đọc file, che thông tin cá nhân trước khi gửi, phân tích tất cả", async () => {
    localStorage.setItem(aiConfigKey(userId), JSON.stringify({ mode: "api", provider: "openai", keys: { openai: "sk-test-12345678" } }));
    const sent: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return new Response(
        JSON.stringify(url.endsWith("/extract") ? { text: CV, email: "an@example.com", phone: "0912345678" } : { result: parseAiResult(AI_ANSWER) }),
      );
    });
    mount(<CvAnalysisPage />);
    await chooseJob();
    const files = ["a.pdf", "b.docx", "c.pdf"].map((name) => new File(["x"], name));
    fireEvent.change(screen.getByLabelText(/Kéo thả CV vào đây/), { target: { files } });
    fireEvent.click(await screen.findByRole("button", { name: "Phân tích tất cả (3)" }));

    await waitFor(() => expect(screen.getAllByText("A · 82")).toHaveLength(3));
    const analyze = sent.filter((r) => r.url.endsWith("/analyze"));
    expect(analyze).toHaveLength(3);
    expect(analyze[0].init.headers).toMatchObject({ "x-user-ai-key": "sk-test-12345678" });
    const body = analyze[0].init.body as string;
    expect(body).toContain("[SĐT]");
    expect(body).not.toContain("0912");
    expect(body).not.toContain("an@example.com");
  });

  it("đổi trạng thái trong hồ sơ: ghi lịch sử, tự điền ngày offer, không bị ghi đè khi lưu tiếp", async () => {
    const store = await inspect();
    const { id } = await store.upsert("candidates", { fullName: "Trần Bình", jobId: "VT001" });
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần Bình", { selector: "td button" }));
    const drawer = within(screen.getByRole("dialog"));

    type("Mức lương offer", "15 triệu", drawer);
    type("Chuyển trạng thái", "Gửi offer", drawer);
    click("Cập nhật trạng thái", drawer);
    await drawer.findByText(/Mới → Gửi offer/);
    const offerDate = drawer.getByLabelText("Ngày gửi offer") as HTMLInputElement;
    // ô hiển thị dd/mm/yyyy, dữ liệu lưu YYYY-MM-DD
    expect(offerDate.value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);

    type("Ghi chú chung", "gọi lại thứ 5", drawer);
    click("Lưu thay đổi", drawer);
    await waitFor(async () => expect((await store.get("candidates", id))?.note).toBe("gọi lại thứ 5"));
    const stored = await store.get("candidates", id);
    expect(stored).toMatchObject({ status: "Gửi offer", offerSalary: "15 triệu", offerDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(offerDate.value).toBe(stored!.offerDate.split("-").reverse().join("/"));

    fireEvent.click(drawer.getByRole("tab", { name: /^Lịch sử/ }));
    type("Ghi chú nhanh", "đã gọi", drawer);
    click("Thêm", drawer);
    await drawer.findByText("đã gọi");
    store.close();
  });

  it("soạn tin mời phỏng vấn: điền lịch, mở Gmail và Zalo, đánh dấu đã gửi", async () => {
    const store = await inspect();
    const { id } = await store.upsert("candidates", { fullName: "Phạm Dũng", jobId: "VT001", email: "dung@x.vn", phone: "0912345678" });
    const open = vi.fn();
    const copied: string[] = [];
    vi.stubGlobal("open", open);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (t: string) => void copied.push(t) } });

    // từ hồ sơ: nhập lịch rồi bấm "Soạn tin" thì lịch được lưu trước
    const first = mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Phạm Dũng", { selector: "td button" }));
    const drawer = within(await screen.findByRole("dialog"));
    type("Ngày PV", "2026-12-15", drawer);
    click("Soạn tin", drawer);
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/nhatuyendung/app/tin-nhan?uv=${id}`));
    first.unmount();

    search = `uv=${id}`;
    mount(<MessagesPage />);
    await screen.findByLabelText("Mẫu tin");
    type("Mẫu tin", "MT-default-2");
    const content = screen.getByLabelText("Nội dung") as HTMLTextAreaElement;
    expect(content.value).toContain("Thứ Ba, 15/12/2026");
    expect(screen.getByRole("alert").textContent).toContain("giờ PV");

    click("Mở Gmail web");
    expect(new URL(open.mock.calls[0][0]).searchParams.get("to")).toBe("dung@x.vn");
    click("Mở Zalo");
    expect(open.mock.calls[1][0]).toBe("https://zalo.me/0912345678");
    expect(copied.at(-1)).toBe(content.value);

    click("✓ Đánh dấu đã gửi");
    await waitFor(async () => expect((await store.get("candidates", id))?.status).toBe("Hẹn PV"));
    const log = await store.listActivities(id);
    expect(log.find((a) => a.type === "message")?.content).toContain("Mời phỏng vấn (Email): Chào Phạm Dũng");
    store.close();
  });

  it("báo cáo tự cập nhật, và file xuất ra tự chứa, không script", async () => {
    const store = await inspect();
    const evil = '<script>alert(1)</scr' + 'ipt><img src=x onerror=alert(2)>';
    await store.upsert("candidates", { fullName: "An", source: "TopCV", status: "Loại", reason: evil });
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob) => (blobs.push(blob as Blob), "blob:test");
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    mount(<ReportsPage />);
    await screen.findByText("Phễu tuyển dụng");
    const kpi = () => screen.getByText("CV nhận", { selector: ".rp-label" }).nextElementSibling?.textContent;
    expect(kpi()).toBe("1");
    await store.upsert("candidates", { fullName: "Bình", source: "LinkedIn" });
    await waitFor(() => expect(kpi()).toBe("2"));

    click("Xuất báo cáo HTML");
    const html = await blobs[0].text();
    expect(html).toContain("Báo cáo tuyển dụng — Công ty ABC");
    expect(html).toContain("<svg");
    expect(html).toContain(".rp-funnel{");
    expect(html).toContain("default-src 'none'");
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelectorAll("script, img, link, iframe")).toHaveLength(0);
    expect(doc.body.textContent).toContain(evil);
    expect(doc.querySelectorAll(".rp-chart path, .rp-chart rect").length).toBeGreaterThan(0);
    expect(html).not.toMatch(/(src|href)="https?:/);
    store.close();
    vi.restoreAllMocks();
  });

  it("trang tổng quan hiện việc cần làm, KPI và theo nguồn", async () => {
    const store = await inspect();
    mount(<HomePage />);
    await screen.findByText("Bắt đầu");
    await store.upsert("candidates", { fullName: "An", source: "TopCV" });
    await screen.findByText("TopCV", { selector: "b" });
    expect(screen.queryByText("Bắt đầu")).toBeNull();
    store.close();
  });

  it("liên kết file: tự lưu sau thay đổi, không ghi lặp, 'Thay thế' thì gỡ liên kết", async () => {
    let content = new ArrayBuffer(0);
    let writes = 0;
    const handle = {
      name: "Chung.xlsx",
      getFile: async () => ({ size: content.byteLength, arrayBuffer: async () => content.slice(0) }),
      createWritable: async () => ({ write: async (d: ArrayBuffer) => void ((content = d), writes++), close: async () => {} }),
    };
    vi.stubGlobal("showSaveFilePicker", async () => handle);
    const store = await inspect();
    mount(<SettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Tạo file mới" }));
    await screen.findByText("đã lưu", { exact: false, selector: "span" }, { timeout: 8000 });
    expect(writes).toBe(1);

    await store.upsert("candidates", { fullName: "Thêm sau" });
    await waitFor(() => expect(writes).toBe(2), { timeout: 8000 });
    await new Promise((resolve) => setTimeout(resolve, 3500));
    expect(writes).toBe(2);

    const demo = new Uint8Array(readFileSync("tests/recruiter/data/DuLieu_DEMO.xlsx"));
    fireEvent.change(screen.getByLabelText("Khôi phục / nhập từ Excel"), { target: { files: [new File([demo], "demo.xlsx")] } });
    await screen.findByText("demo.xlsx", {}, { timeout: 5000 });
    click("Thay thế");
    await screen.findByRole("button", { name: "Tạo file mới" });
    await waitFor(async () => expect(await store.list("candidates")).toHaveLength(70));
    store.close();
  });

  it("báo cáo động: tự dựng bảng, sắp xếp, so sánh kỳ, xuất đúng tab đang mở", async () => {
    const store = await inspect();
    await store.upsert("candidates", { fullName: "An", source: "TopCV", status: "Đạt sàng lọc" });
    await store.upsert("candidates", { fullName: "Bình", source: "LinkedIn" });
    await store.upsert("candidates", { fullName: "Chi", source: "LinkedIn" });
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob) => (blobs.push(blob as Blob), "blob:test");
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    mount(<ReportsPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Tự dựng bảng" }));
    const rowNames = () =>
      [...screen.getByRole("table").querySelectorAll("tbody tr:not(.rp-total) td:first-child")].map((td) => td.textContent);
    expect(rowNames()).toEqual(["LinkedIn", "TopCV"]);
    click("Đạt sàng lọc", within(screen.getByRole("table")));
    expect(rowNames()).toEqual(["TopCV", "LinkedIn"]);

    type("Chia cột theo", "status");
    expect(within(screen.getByRole("table")).getByRole("button", { name: "Tổng" })).toBeTruthy();
    type("Nhóm theo (hàng)", "status");
    expect(screen.queryByLabelText("Chỉ số trong ô")).toBeNull();

    click("Xuất bảng Excel");
    await waitFor(() => expect(blobs).toHaveLength(1));
    click("Xuất báo cáo HTML");
    expect(await blobs[1].text()).toContain("Bảng theo trạng thái hiện tại");

    fireEvent.click(screen.getByRole("tab", { name: "So sánh kỳ" }));
    const summary = within(screen.getByRole("table", { name: "Chỉ số chung" }));
    expect(summary.getByText("Số CV").closest("tr")!.textContent).toContain("▲ tăng 3");
    type("So với", "custom");
    type("Kỳ đối chiếu từ ngày", "");
    expect(screen.getByText(/Hãy chọn đủ ngày/)).toBeTruthy();
    store.close();
    vi.restoreAllMocks();
  });

  it("nạp rồi gỡ dữ liệu mẫu trên localhost, giữ dữ liệu tự nhập", async () => {
    const store = await inspect();
    await store.upsert("candidates", { fullName: "Hồ sơ của tôi" });
    mount(<ReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Nạp dữ liệu mẫu" }));
    await screen.findByRole("button", { name: "Gỡ dữ liệu mẫu" }, { timeout: 8000 });
    expect((await store.list("candidates")).length).toBeGreaterThan(200);
    expect((await store.list("templates")).length).toBe(11);

    click("Gỡ dữ liệu mẫu");
    await screen.findByRole("button", { name: "Nạp dữ liệu mẫu" }, { timeout: 8000 });
    expect((await store.list("candidates")).map((c) => c.fullName)).toEqual(["Hồ sơ của tôi"]);
    store.close();
  });

  describe("chọn model AI", () => {
    const saved = () => JSON.parse(localStorage.getItem(aiConfigKey(userId)) ?? "{}");
    const seed = (config: object) => localStorage.setItem(aiConfigKey(userId), JSON.stringify({ mode: "api", provider: "openai", ...config }));

    it("chọn trong danh sách, hoặc 'Khác…' và gõ tên; tên sai định dạng không được lưu", async () => {
      seed({});
      mount(<SettingsPage />);
      const select = (await screen.findByLabelText("Model")) as HTMLSelectElement;
      expect([...select.options].map((o) => o.value)).toEqual(["gpt-6-luna", "gpt-6.2-sol", "__other"]);
      expect(select.value).toBe("gpt-6-luna");

      type("Model", "gpt-6.2-sol");
      expect(saved().models.openai).toBe("gpt-6.2-sol");

      type("Model", "__other");
      const input = screen.getByLabelText(/Tên model/) as HTMLInputElement;
      expect(input.value).toBe("gpt-6.2-sol");
      type(/Tên model/, "gpt-moi-1");
      expect(saved().models.openai).toBe("gpt-moi-1");
      type(/Tên model/, "ten sai");
      expect(screen.getByRole("alert").textContent).toContain("chưa lưu");
      expect(saved().models.openai).toBe("gpt-moi-1");

      type("Model", "gpt-6-luna");
      expect(screen.queryByLabelText(/Tên model/)).toBeNull();
      expect(saved().models.openai).toBe("gpt-6-luna");
    });

    it("model đã lưu không còn trong danh sách thì giữ nguyên và hiện ở mục 'Khác…'", async () => {
      seed({ models: { openai: "gpt-cu-da-bo" } });
      mount(<SettingsPage />);
      expect(((await screen.findByLabelText("Model")) as HTMLSelectElement).value).toBe("__other");
      expect((screen.getByLabelText(/Tên model/) as HTMLInputElement).value).toBe("gpt-cu-da-bo");
      expect(saved().models.openai).toBe("gpt-cu-da-bo");
    });

    it("model không tồn tại: báo lỗi kèm nút 'Chọn model khác' dẫn tới Cài đặt → AI", async () => {
      seed({ keys: { openai: "sk-test-12345678" } });
      vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "MODEL_NOT_FOUND", message: "Không tìm thấy model." }), { status: 400 }));
      const store = await inspect();
      mount(<CvAnalysisPage />);
      await chooseJob();
      click("+ Dán nội dung CV thủ công");
      type("Nội dung CV", CV);
      click("Phân tích CV này");
      const link = await screen.findByRole("link", { name: "Chọn model khác" });
      expect(link.getAttribute("href")).toBe("/nhatuyendung/app/cai-dat#ai");
      expect(screen.getByRole("alert").textContent).toContain("Không tìm thấy model");
      store.close();
    });
  });

  it("mở đợt tuyển mới: tiến độ đặt lại; đủ chỉ tiêu thì gợi ý đóng vị trí, không tự đóng", async () => {
    const store = await inspect();
    const { id } = await store.upsert("jobs", { title: "Kế toán", headcount: 1, openedAt: "2026-01-01" });
    await store.upsert("candidates", { fullName: "Người cũ", jobId: id, status: "Đã nhận việc", receivedDate: "2026-02-01" });

    // báo cáo: đã đủ chỉ tiêu → hiện gợi ý
    const first = mount(<ReportsPage />);
    await screen.findByRole("button", { name: "Đóng vị trí?" });
    expect(screen.getByText("Đã đủ chỉ tiêu")).toBeTruthy();
    expect(screen.getByText("1/1 (đủ)")).toBeTruthy();
    expect((await store.get("jobs", id))?.status).toBe("Đang tuyển");
    first.unmount();

    // mở đợt mới với 3 chỉ tiêu
    mount(<JobsPage />);
    const row = (await screen.findByText("Kế toán")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Mở đợt tuyển mới" }));
    const dialog = within(screen.getByRole("dialog"));
    type("Số lượng cần tuyển của đợt mới", "3", dialog);
    click("Mở đợt mới", dialog);
    await waitFor(async () => expect(await store.get("jobs", id)).toMatchObject({ headcount: 3, openedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), status: "Đang tuyển" }));
    cleanup();

    mount(<ReportsPage />);
    const accountingRow = () => screen.getByText("Kế toán", { selector: "b" }).closest("tr")!;
    await screen.findByText("Kế toán", { selector: "b" });
    expect(within(accountingRow()).getByText("0/3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Đóng vị trí?" })).toBeNull();
    cleanup();

    // nhận đủ 3 người trong đợt mới → gợi ý đóng; bấm đóng thì vị trí chuyển sang "Đã đóng"
    for (const name of ["A", "B", "C"]) await store.upsert("candidates", { fullName: name, jobId: id, status: "Đã nhận việc" });
    mount(<ReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Đóng vị trí?" }));
    await waitFor(async () => expect((await store.get("jobs", id))?.status).toBe("Đã đóng"));
    store.close();
  });

  describe("việc cần làm gọn", () => {
    const LONG = "Nguyễn Thị Hồng Ngọc Phương Thảo Anh Minh Khôi";
    async function seedStale(count: number) {
      const store = await inspect();
      for (let i = 0; i < count; i++) {
        await store.upsert("candidates", { fullName: i === 0 ? LONG : `Cũ ${i}`, jobId: "VT001", receivedDate: `2026-0${1 + (i % 9)}-1${i % 9}` });
      }
      return store;
    }

    it("tối đa 5 dòng mỗi ô; tên cắt gọn, thông tin phụ ở dòng riêng; phần còn lại là liên kết '+N nữa'", async () => {
      const store = await seedStale(7);
      mount(<CandidatesPage />);
      const panel = within(await screen.findByLabelText("Việc cần làm"));
      const group = panel.getByText("CV mới tồn từ 2 ngày").closest("div")!;
      const rows = within(group).getAllByRole("button");
      expect(rows).toHaveLength(5);
      const name = within(group).getByText(LONG);
      expect(name.className).toContain("truncate");
      expect(name.getAttribute("class")).toContain("block");
      expect(rows[0].getAttribute("title")).toBe(LONG);
      expect(rows[0].querySelectorAll("span")).toHaveLength(2); // tên + thông tin phụ, mỗi thứ một dòng
      expect(rows[0].querySelectorAll("span")[1].textContent).toMatch(/^nhận \d{2}\/\d{2}\/\d{4}$/);
      const more = within(group).getByRole("link", { name: "+2 nữa" });
      expect(more.getAttribute("href")).toBe("/nhatuyendung/app/ung-vien?todo=stale");
      store.close();
    });

    it("ô có ít hơn 6 hồ sơ thì không có '+N nữa'", async () => {
      const store = await seedStale(5);
      mount(<CandidatesPage />);
      const panel = within(await screen.findByLabelText("Việc cần làm"));
      expect(panel.getAllByText(/^nhận /)).toHaveLength(5);
      expect(panel.queryByRole("link", { name: /nữa/ })).toBeNull();
      store.close();
    });

    it("mở từ '+N nữa': danh sách Ứng viên chỉ gồm nhóm đó, bộ lọc ẩn, có nút Bỏ lọc", async () => {
      const store = await seedStale(7);
      await store.upsert("candidates", { fullName: "Mới tinh", jobId: "VT001" }); // CV hôm nay, không thuộc nhóm tồn
      search = "todo=stale";
      mount(<CandidatesPage />);
      expect((await screen.findByText(/Đang xem việc cần làm/)).textContent).toContain("CV mới tồn từ 2 ngày");
      expect(screen.getByText(/Đang xem việc cần làm/).textContent).toContain("(7)");
      const table = screen.getByRole("table");
      expect(within(table).getAllByRole("row")).toHaveLength(1 + 7);
      expect(within(table).queryByText("Mới tinh")).toBeNull();
      expect(screen.queryByLabelText("Tìm (tên, SĐT, email)")).toBeNull();
      expect(screen.getByRole("link", { name: "Bỏ lọc" }).getAttribute("href")).toBe("/nhatuyendung/app/ung-vien");
      store.close();
    });

    it("mã nhóm lạ thì bỏ qua và hiện danh sách bình thường", async () => {
      const store = await seedStale(2);
      search = "todo=khong-co";
      mount(<CandidatesPage />);
      expect(await screen.findByLabelText("Tìm (tên, SĐT, email)")).toBeTruthy();
      expect(screen.queryByText(/Đang xem việc cần làm/)).toBeNull();
      store.close();
    });
  });

  describe("hàng chờ CV lưu trong trình duyệt", () => {
    const DAY = 86_400_000;
    const heading = (n: number) => screen.findByText(`Hàng chờ (${n})`);
    const queued = (fileName: string) => screen.getByRole("button", { name: new RegExp(fileName.replace(/\./g, "\\.")) });

    it("tải lại trang: CV đã dán và nội dung đang sửa vẫn còn", async () => {
      const store = await inspect();
      mount(<CvAnalysisPage />);
      await chooseJob();
      click("+ Dán nội dung CV thủ công");
      type("Nội dung CV", CV);
      await waitFor(async () => expect(((await store.queue.list()) as { text: string }[])[0]?.text).toBe(CV));
      cleanup();

      mount(<CvAnalysisPage />);
      await heading(1);
      expect((await screen.findByLabelText("Nội dung CV") as HTMLTextAreaElement).value).toBe(CV);
      expect(screen.getByText("chờ AI")).toBeTruthy();
      expect(screen.queryByText(/Tải lại trang sẽ mất/)).toBeNull();
      expect(screen.getByText(/lưu trong trình duyệt này/)).toBeTruthy();
      store.close();
    });

    it("kết quả AI đã đọc và biểu mẫu đang duyệt vẫn còn sau khi tải lại", async () => {
      const store = await inspect();
      mount(<CvAnalysisPage />);
      await chooseJob();
      click("+ Dán nội dung CV thủ công");
      type("Nội dung CV", CV);
      type("2) Dán kết quả AI", AI_ANSWER);
      click("Đọc kết quả");
      type("Nhận xét của HR", "Hẹn gọi lại thứ 5");
      await waitFor(async () => expect(((await store.queue.list()) as { form?: { hrNote: string } }[])[0]?.form?.hrNote).toBe("Hẹn gọi lại thứ 5"));
      cleanup();

      mount(<CvAnalysisPage />);
      await heading(1);
      expect(((await screen.findByLabelText("Họ tên *")) as HTMLInputElement).value).toBe("Nguyễn Văn An");
      expect((screen.getByLabelText("Nhận xét của HR") as HTMLTextAreaElement).value).toBe("Hẹn gọi lại thứ 5");
      expect(screen.getByText("A · 82")).toBeTruthy();
      store.close();
    });

    it("'đang phân tích' quay về 'chờ AI'; 'đang đọc' thành lỗi; không mất mục nào", async () => {
      const store = await inspect();
      await store.queue.put([
        queueItem({ fileName: "dang-phan-tich.pdf", status: "analyzing", createdAt: Date.now() - 3000 }),
        queueItem({ fileName: "dang-doc.pdf", status: "reading", text: "", createdAt: Date.now() - 2000 }),
      ]);
      mount(<CvAnalysisPage />);
      await heading(2);
      const analyzing = queued("dang-phan-tich.pdf");
      expect(within(analyzing).getByText("chờ AI")).toBeTruthy();
      const reading = queued("dang-doc.pdf");
      expect(within(reading).getByText("lỗi")).toBeTruthy();
      fireEvent.click(reading);
      expect((await screen.findByRole("alert")).textContent).toContain("Chưa đọc xong file");
      await waitFor(async () => {
        const saved = (await store.queue.list()) as { fileName: string; status: string }[];
        expect(saved.find((i) => i.fileName === "dang-phan-tich.pdf")?.status).toBe("waiting");
      });
      store.close();
    });

    it("CV đã lưu: giữ 24 giờ rồi tự bỏ khỏi hàng chờ và khỏi trình duyệt", async () => {
      const store = await inspect();
      await store.queue.put([
        queueItem({ fileName: "luu-hom-nay.pdf", status: "saved", savedAt: Date.now() - 2 * 3_600_000 }),
        queueItem({ fileName: "luu-hom-qua.pdf", status: "saved", savedAt: Date.now() - 25 * 3_600_000 }),
      ]);
      mount(<CvAnalysisPage />);
      await heading(1);
      expect(queued("luu-hom-nay.pdf")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /luu-hom-qua/ })).toBeNull();
      await waitFor(async () => expect(((await store.queue.list()) as { fileName: string }[]).map((i) => i.fileName)).toEqual(["luu-hom-nay.pdf"]));
      store.close();
    });

    it("CV chưa lưu quá 7 ngày: hỏi xóa; 'Giữ lại' ẩn câu hỏi, 'Xóa các CV này' chỉ xóa mục quá hạn", async () => {
      const store = await inspect();
      await store.queue.put([
        queueItem({ fileName: "cu-8-ngay.pdf", createdAt: Date.now() - 8 * DAY }),
        queueItem({ fileName: "moi-hom-qua.pdf", createdAt: Date.now() - DAY }),
      ]);
      mount(<CvAnalysisPage />);
      expect((await screen.findByRole("alert")).textContent).toContain("1 CV chưa lưu nằm trong hàng chờ quá 7 ngày");
      click("Giữ lại");
      expect(screen.queryByText(/quá 7 ngày/)).toBeNull();
      expect(queued("cu-8-ngay.pdf")).toBeTruthy();
      cleanup();

      mount(<CvAnalysisPage />);
      await screen.findByText(/quá 7 ngày/);
      click("Xóa các CV này");
      await waitFor(() => expect(screen.queryByRole("button", { name: /cu-8-ngay/ })).toBeNull());
      expect(queued("moi-hom-qua.pdf")).toBeTruthy();
      await waitFor(async () => expect(((await store.queue.list()) as { fileName: string }[]).map((i) => i.fileName)).toEqual(["moi-hom-qua.pdf"]));
      store.close();
    });

    it("'Xóa hàng chờ': hỏi xác nhận, hủy thì giữ, đồng ý thì xóa cả trong trình duyệt", async () => {
      const store = await inspect();
      await store.queue.put([queueItem({ fileName: "a.pdf" }), queueItem({ fileName: "b.pdf", status: "saved", savedAt: Date.now() })]);
      mount(<CvAnalysisPage />);
      await heading(2);
      const ask = vi.fn(() => false);
      vi.stubGlobal("confirm", ask);
      click("Xóa hàng chờ");
      expect(ask).toHaveBeenCalledWith(expect.stringContaining("1 CV chưa lưu sẽ mất"));
      expect(queued("a.pdf")).toBeTruthy();

      vi.stubGlobal("confirm", () => true);
      click("Xóa hàng chờ");
      await screen.findByText("Chưa có CV nào.");
      await waitFor(async () => expect(await store.queue.list()).toEqual([]));
      store.close();
    });

    it("mỗi tài khoản một hàng chờ riêng", async () => {
      const mine = await inspect();
      await mine.queue.put([queueItem({ fileName: "cua-toi.pdf" })]);
      mine.close();
      userId = crypto.randomUUID();
      await signedUp(userId);
      mount(<CvAnalysisPage />);
      await heading(0);
      expect(screen.queryByRole("button", { name: /cua-toi/ })).toBeNull();
    });

    it("chỉ cảnh báo khi rời trang lúc còn lời gọi đang chạy", async () => {
      localStorage.setItem(aiConfigKey(userId), JSON.stringify({ mode: "api", provider: "openai", keys: { openai: "sk-test-12345678" } }));
      vi.stubGlobal("fetch", () => new Promise(() => {})); // AI chưa trả lời
      const leave = () => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      mount(<CvAnalysisPage />);
      await chooseJob();
      click("+ Dán nội dung CV thủ công");
      type("Nội dung CV", CV);
      expect(leave()).toBe(false); // đang chờ AI chưa chạy: kết quả đã được lưu, không có gì mất
      click("Phân tích CV này");
      await screen.findByText("Đang phân tích…");
      expect(leave()).toBe(true);
    });

    it("'Thay thế' dữ liệu xóa luôn hàng chờ; 'Gộp' thì giữ", async () => {
      const store = await inspect();
      await store.queue.put([queueItem({ fileName: "cho.pdf" })]);
      mount(<SettingsPage />);
      const demo = new Uint8Array(readFileSync("tests/recruiter/data/DuLieu_DEMO.xlsx"));
      const choose = async () => {
        fireEvent.change(await screen.findByLabelText("Khôi phục / nhập từ Excel"), { target: { files: [new File([demo], "demo.xlsx")] } });
        await screen.findByText("demo.xlsx", {}, { timeout: 5000 });
      };
      await choose();
      click("Gộp");
      await waitFor(async () => expect(await store.list("candidates")).toHaveLength(70));
      expect(await store.queue.list()).toHaveLength(1);

      const ask = vi.fn(() => true);
      vi.stubGlobal("confirm", ask);
      await choose();
      click("Thay thế");
      await waitFor(async () => expect(await store.queue.list()).toEqual([]));
      expect(ask).toHaveBeenCalledWith(expect.stringContaining("Hàng chờ phân tích CV (1 CV) cũng sẽ bị xóa"));
      store.close();
    });
  });

  describe("Tôi là", () => {
    const bar = () => screen.getByLabelText("Tôi là") as HTMLInputElement;

    it("chọn một tên có sẵn thì áp dụng ngay, không đổi danh sách nhân viên", async () => {
      const store = await inspect();
      await store.saveSettings({ staff: ["Lan", "Minh"], currentUserName: "Lan" });
      mount(<SettingsPage />);
      await waitFor(() => expect(bar().value).toBe("Lan"));
      type("Tôi là", "Minh");
      await waitFor(async () => expect((await store.getSettings()).currentUserName).toBe("Minh"));
      expect((await store.getSettings()).staff).toEqual(["Lan", "Minh"]);
      store.close();
    });

    it("gõ tên mới rồi rời ô: lưu tên và tự thêm vào danh sách nhân viên", async () => {
      const store = await inspect();
      mount(<SettingsPage />);
      await waitFor(() => expect(bar().value).toBe("Tester"));
      type("Tôi là", "  Hoa ");
      fireEvent.blur(bar());
      await waitFor(async () => expect(await store.getSettings()).toMatchObject({ currentUserName: "Hoa" }));
      expect((await store.getSettings()).staff).toContain("Hoa");
      store.close();
    });

    it("để trống hoặc không đổi thì giữ tên cũ", async () => {
      const store = await inspect();
      mount(<SettingsPage />);
      await waitFor(() => expect(bar().value).toBe("Tester"));
      type("Tôi là", "");
      fireEvent.blur(bar());
      await waitFor(() => expect(bar().value).toBe("Tester"));
      expect((await store.getSettings()).currentUserName).toBe("Tester");
      store.close();
    });

    it("Người phụ trách ở trang Phân tích CV mặc định theo 'Tôi là', và đổi theo khi 'Tôi là' đổi", async () => {
      mount(<CvAnalysisPage />);
      const owner = async () => ((await screen.findByLabelText("Người phụ trách")) as HTMLSelectElement).value;
      await waitFor(async () => expect(await owner()).toBe("Tester"));
      type("Tôi là", "Hoa");
      fireEvent.blur(bar());
      await waitFor(async () => expect(await owner()).toBe("Hoa"));
    });

    it("đã có dữ liệu mà chưa biết tên: chỉ hỏi tên (không phải cả màn hình chào), rồi nhật ký ghi đúng người", async () => {
      userId = crypto.randomUUID();
      const seed = await inspect();
      await seed.saveSettings({ companyName: "ACME" }); // đã có dữ liệu riêng, chưa có "Tôi là"
      seed.close();
      mount(<SettingsPage />);
      const dialog = within(await screen.findByRole("dialog", { name: "Bạn là ai?" }));
      expect(screen.queryByRole("dialog", { name: "Chào mừng" })).toBeNull();
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      expect(screen.getByRole("dialog", { name: "Bạn là ai?" })).toBeTruthy();
      expect((dialog.getByRole("button", { name: "Tiếp tục" }) as HTMLButtonElement).disabled).toBe(true);

      type("Tôi là", "Phạm Lan", dialog);
      click("Tiếp tục", dialog);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

      const store = await inspect();
      expect(await store.getSettings()).toMatchObject({ currentUserName: "Phạm Lan" });
      const { id } = await store.upsert("candidates", { fullName: "An", status: "Đạt sàng lọc" });
      expect((await store.listActivities(id)).every((a) => a.by === "Phạm Lan")).toBe(true);
      store.close();
    });
  });

  describe("bảo vệ dữ liệu local", () => {
    it("màn hình chào: bắt buộc nhập 'Tôi là', không đóng được, hoàn tất thì lưu và không hiện lại", async () => {
      userId = crypto.randomUUID(); // người dùng mới
      mount(<SettingsPage />);
      const dialog = within(await screen.findByRole("dialog", { name: "Chào mừng" }));
      const next = dialog.getByRole("button", { name: "Tiếp tục" }) as HTMLButtonElement;
      expect(next.disabled).toBe(true);

      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
      expect(screen.getByRole("dialog", { name: "Chào mừng" })).toBeTruthy();

      type(/Tôi là/, "Nguyễn Văn An", dialog);
      type("Tên công ty", "ACME", dialog);
      click("Tiếp tục", dialog);
      expect(dialog.getByText(/Dữ liệu ứng viên nằm trong trình duyệt/)).toBeTruthy();
      expect(dialog.queryByText(/Liên kết file Excel/)).toBeNull(); // trình duyệt giả lập không hỗ trợ
      click("Tiếp tục", dialog);
      fireEvent.click(dialog.getByRole("radio", { name: /Tự động bằng API key/ }));
      click("Hoàn tất", dialog);

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      const store = await inspect();
      expect(await store.getSettings()).toMatchObject({ currentUserName: "Nguyễn Văn An", companyName: "ACME" });
      expect((await store.getSettings()).staff).toContain("Nguyễn Văn An");
      expect((await store.getMeta()).pristine).toBe(false);
      expect(JSON.parse(localStorage.getItem(aiConfigKey(userId)) ?? "{}").mode).toBe("api");
      store.close();
      cleanup();

      mount(<SettingsPage />);
      await screen.findByLabelText("Tên công ty");
      expect(screen.queryByRole("dialog", { name: "Chào mừng" })).toBeNull();
    });

    it("'Bỏ qua' ở bước AI giữ nguyên cách dùng AI hiện tại", async () => {
      userId = crypto.randomUUID();
      localStorage.setItem(aiConfigKey(userId), JSON.stringify({ mode: "api", provider: "gemini" }));
      mount(<SettingsPage />);
      const dialog = within(await screen.findByRole("dialog", { name: "Chào mừng" }));
      type(/Tôi là/, "Lan", dialog);
      click("Tiếp tục", dialog);
      click("Tiếp tục", dialog);
      click("Bỏ qua", dialog);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(JSON.parse(localStorage.getItem(aiConfigKey(userId)) ?? "{}")).toMatchObject({ mode: "api", provider: "gemini" });
    });

    it("trạng thái lưu trữ: báo 'Không', dung lượng, và cho xin lại", async () => {
      const persist = vi.fn(async () => false);
      vi.stubGlobal("navigator", {
        ...navigator,
        storage: { persisted: async () => false, estimate: async () => ({ usage: 5 * 1024 * 1024, quota: 2 * 1024 ** 3 }), persist },
      });
      mount(<SettingsPage />);
      const box = within(await screen.findByLabelText("Trạng thái lưu trữ"));
      expect(box.getByText("Không")).toBeTruthy();
      expect(box.getByText(/5 MB/)).toBeTruthy();
      const asked = persist.mock.calls.length; // khung ứng dụng đã xin một lần khi mở
      click("Thử xin lại", box);
      await waitFor(() => expect(persist).toHaveBeenCalledTimes(asked + 1));
      await box.findByText(/vẫn chưa đồng ý/);
    });

    it("trạng thái lưu trữ: đã được đồng ý thì không hiện hướng dẫn", async () => {
      vi.stubGlobal("navigator", { ...navigator, storage: { persisted: async () => true, estimate: async () => ({ usage: 1024, quota: 1e9 }), persist: async () => true } });
      mount(<SettingsPage />);
      const box = within(await screen.findByLabelText("Trạng thái lưu trữ"));
      expect(box.getByText("Có")).toBeTruthy();
      expect(box.queryByRole("button", { name: "Thử xin lại" })).toBeNull();
    });

    it("banner Safari: hiện, đóng được và nhớ 30 ngày; trình duyệt khác không hiện", async () => {
      const agent = (userAgent: string, maxTouchPoints = 0) => vi.stubGlobal("navigator", { ...navigator, userAgent, maxTouchPoints });
      agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15");
      mount(<SettingsPage />);
      const banner = await screen.findByText(/Safari có thể tự xóa dữ liệu/);
      expect(banner).toBeTruthy();
      click("Đã hiểu");
      expect(screen.queryByText(/Safari có thể tự xóa dữ liệu/)).toBeNull();
      cleanup();

      mount(<SettingsPage />);
      await screen.findByLabelText("Tên công ty");
      expect(screen.queryByText(/Safari có thể tự xóa dữ liệu/)).toBeNull();
      cleanup();

      localStorage.clear();
      agent("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/126.0 Safari/537.36");
      mount(<SettingsPage />);
      await screen.findByLabelText("Tên công ty");
      expect(screen.queryByText(/Safari có thể tự xóa dữ liệu/)).toBeNull();
    });

    it("nhắc sao lưu khi có hơn 20 hồ sơ mới chưa sao lưu", async () => {
      const store = await inspect();
      for (let i = 0; i < 21; i++) await store.upsert("candidates", { fullName: `Ứng viên ${i}` });
      mount(<SettingsPage />);
      expect((await screen.findByText(/21 hồ sơ mới hoặc đã sửa chưa sao lưu/)).textContent).toContain("hãy bấm Sao lưu Excel");
      store.close();
    });
  });

  describe("ô ngày và giờ dd/mm/yyyy", () => {
    function Harness({ initial = "", time = false }: { initial?: string; time?: boolean }) {
      const [value, setValue] = useState(initial);
      return (
        <>
          <label>
            {time ? "Giờ thử" : "Ngày thử"}
            {time ? <TimeInput value={value} onChange={setValue} /> : <DateInput value={value} onChange={setValue} />}
          </label>
          <output data-testid="stored">{value}</output>
        </>
      );
    }
    const stored = () => screen.getByTestId("stored").textContent;

    it("hiển thị dd/mm/yyyy dù giá trị lưu là YYYY-MM-DD; gõ nhiều kiểu đều ra cùng một ngày", () => {
      render(<Harness initial="2026-12-08" />);
      const input = screen.getByLabelText("Ngày thử") as HTMLInputElement;
      expect(input.value).toBe("08/12/2026");
      for (const typed of ["9/1/2027", "09-01-2027", "09.01.2027", "09012027"]) {
        fireEvent.change(input, { target: { value: typed } });
        expect(stored()).toBe("2027-01-09");
      }
      fireEvent.blur(input);
      expect(input.value).toBe("09/01/2027");
    });

    it("gõ dở không báo lỗi; rời ô mà ngày sai thì báo lỗi, giữ chữ đã gõ và giữ giá trị cũ", () => {
      render(<Harness initial="2026-12-08" />);
      const input = screen.getByLabelText("Ngày thử") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "31/02/20" } });
      expect(screen.queryByRole("alert")).toBeNull();
      fireEvent.change(input, { target: { value: "31/02/2026" } });
      fireEvent.blur(input);
      expect(screen.getByRole("alert").textContent).toContain("Ngày không hợp lệ");
      expect(input.value).toBe("31/02/2026");
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(stored()).toBe("2026-12-08");
      fireEvent.change(input, { target: { value: "01/03/2026" } });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(stored()).toBe("2026-03-01");
    });

    it("xóa hết chữ thì giá trị trống; chọn từ lịch cập nhật ô chữ", () => {
      render(<Harness initial="2026-12-08" />);
      const input = screen.getByLabelText("Ngày thử") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "" } });
      fireEvent.blur(input);
      expect(stored()).toBe("");
      expect(input.value).toBe("");
      expect(screen.queryByRole("alert")).toBeNull();

      const picker = document.querySelector('input[type="date"]') as HTMLInputElement;
      expect(screen.getByRole("button", { name: "Chọn ngày từ lịch" })).toBeTruthy();
      fireEvent.change(picker, { target: { value: "2026-05-04" } });
      expect(stored()).toBe("2026-05-04");
      expect(input.value).toBe("04/05/2026");
    });

    it("ô giờ: 24 giờ, chấp nhận 9h30 và báo lỗi giờ sai", () => {
      render(<Harness time />);
      const input = screen.getByLabelText("Giờ thử") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "9h30" } });
      expect(stored()).toBe("09:30");
      fireEvent.blur(input);
      expect(input.value).toBe("09:30");
      fireEvent.change(input, { target: { value: "25:00" } });
      fireEvent.blur(input);
      expect(screen.getByRole("alert").textContent).toContain("Giờ không hợp lệ");
      expect(stored()).toBe("09:30");
    });

    it("trong hồ sơ ứng viên: lịch phỏng vấn nhập dd/mm/yyyy được lưu đúng ngày", async () => {
      const store = await inspect();
      const { id } = await store.upsert("candidates", { fullName: "Xuân" });
      mount(<CandidatesPage />);
      fireEvent.click(await screen.findByText("Xuân", { selector: "td button" }));
      const drawer = within(await screen.findByRole("dialog"));
      type("Ngày PV", "8/12/2026", drawer);
      type("Giờ PV", "9h30", drawer);
      // trình duyệt thật rời ô (blur) trước khi bấm nút Lưu
      fireEvent.blur(drawer.getByLabelText("Ngày PV"));
      fireEvent.blur(drawer.getByLabelText("Giờ PV"));
      click("Lưu thay đổi", drawer);
      await waitFor(async () => expect(await store.get("candidates", id)).toMatchObject({ interviewDate: "2026-12-08", interviewTime: "09:30" }));
      await waitFor(() => expect((drawer.getByLabelText("Ngày PV") as HTMLInputElement).value).toBe("08/12/2026"));
      store.close();
    });
  });

  it("Kanban: chuyển vào cột kết thúc thì hỏi lý do, hủy thì giữ nguyên", async () => {
    const store = await inspect();
    const { id } = await store.upsert("candidates", { fullName: "Lê Chi", jobId: "VT001" });
    mount(<CandidatesPage />);
    await screen.findByText("1 ứng viên");
    click("Kanban");
    const move = (status: string) => type("Đổi trạng thái của Lê Chi", status);

    move("Loại");
    click("Hủy", within(screen.getByRole("dialog")));
    expect((await store.get("candidates", id))?.status).toBe("Mới");

    move("Loại");
    const dialog = within(screen.getByRole("dialog"));
    type(/Lý do/, "Thiếu kinh nghiệm", dialog);
    click("Xác nhận", dialog);
    await waitFor(async () => expect(await store.get("candidates", id)).toMatchObject({ status: "Loại", reason: "Thiếu kinh nghiệm" }));
    await within(screen.getByRole("region", { name: "Loại" })).findByText("Lê Chi");
    store.close();
  });

  it("cài đặt: tên công ty, API key hiển thị che, nhập file Excel demo", async () => {
    mount(<SettingsPage />);
    await screen.findByLabelText("Tên công ty");
    type("Tên công ty", "ACME");
    click("Lưu thiết lập");
    await screen.findByText("ACME", { selector: "strong" });

    type("Cách dùng AI", "api");
    type(/^API key/, "sk-ant-secret-abcd");
    click("Lưu key");
    expect(screen.getByText("••••abcd")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("sk-ant-secret");
    click("Xóa key khỏi máy này");
    expect(screen.queryByText("••••abcd")).toBeNull();
    expect(localStorage.getItem(aiConfigKey(userId))).not.toContain("secret");

    const demo = new Uint8Array(readFileSync("tests/recruiter/data/DuLieu_DEMO.xlsx"));
    const file = new File([demo], "DuLieu_DEMO.xlsx");
    fireEvent.change(screen.getByLabelText("Khôi phục / nhập từ Excel"), { target: { files: [file] } });
    await screen.findByText("DuLieu_DEMO.xlsx", {}, { timeout: 5000 });
    click("Thay thế");
    const store = await inspect();
    await waitFor(async () => expect(await store.list("candidates")).toHaveLength(70));
    store.close();
  });
});
