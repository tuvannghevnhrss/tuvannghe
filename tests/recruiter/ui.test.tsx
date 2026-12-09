// @vitest-environment jsdom
/** Chạy các luồng chính của giao diện trên DOM giả lập, với kho dữ liệu IndexedDB giả. */
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JobsPage from "../../src/app/nhatuyendung/app/vi-tri/page";
import ReportsPage from "../../src/app/nhatuyendung/app/bao-cao/page";
import HomePage from "../../src/app/nhatuyendung/app/page";
import MessagesPage from "../../src/app/nhatuyendung/app/tin-nhan/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import CvAnalysisPage from "../../src/app/nhatuyendung/app/phan-tich-cv/page";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { aiConfigKey } from "../../src/lib/recruiter/ai/config";
import { parseAiResult } from "../../src/lib/recruiter/ai/parseResult";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";

const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search),
}));

let userId = "";
beforeEach(() => {
  userId = crypto.randomUUID();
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
    expect(offerDate.value).not.toBe("");

    type("Ghi chú chung", "gọi lại thứ 5", drawer);
    click("Lưu thông tin", drawer);
    await waitFor(async () => expect((await store.get("candidates", id))?.note).toBe("gọi lại thứ 5"));
    expect(await store.get("candidates", id)).toMatchObject({ status: "Gửi offer", offerSalary: "15 triệu", offerDate: offerDate.value });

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
    expect((await store.list("templates")).length).toBe(9);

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
