// @vitest-environment jsdom
/** Thao tác hàng loạt: đổi trạng thái / phân công / ẩn / nhắn nhóm, một giao dịch, hoàn tác. */
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { bccList, buildGroupMessages, hasPersonalVars } from "../../src/lib/recruiter/bulk";
import { candidatesToXlsx } from "../../src/lib/recruiter/excel";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import { candidate, dataset } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/ung-vien",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

/** Nhật ký còn hiệu lực: bỏ dòng đã hoàn tác và dòng ghi nhận việc hoàn tác. */
const effective = (d: { activities: { id: string; voided: boolean; content: string }[] }) => d.activities.filter((a) => !a.voided && a.content !== "Hoàn tác thao tác hàng loạt");

describe("hàm thuần cho nhóm", () => {
  it("BCC bỏ trống và trùng; mẫu chung chỉ khi không có biến riêng", () => {
    expect(bccList([{ email: "a@x.com" }, { email: " " }, { email: "A@X.com" }, { email: "b@x.com" }])).toBe("a@x.com; b@x.com");
    expect(hasPersonalVars({ subject: "Thông báo", body: "Công ty {cong_ty} xin thông báo, liên hệ {sdt_lien_he}" })).toBe(false);
    expect(hasPersonalVars({ subject: "", body: "Chào {ten_goi}" })).toBe(true);
  });
  it("điền riêng từng người", () => {
    const d = dataset();
    const out = buildGroupMessages([candidate("a", { fullName: "Lê An" }), candidate("b", { fullName: "Mai Bình" })], { subject: "", body: "Chào {ten_goi}" }, d.jobs, d.settings);
    expect(out.map((m) => m.body)).toEqual(["Chào An", "Chào Bình"]);
  });
  it("xuất danh sách chọn ra một sheet gọn", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await candidatesToXlsx([candidate("a", { phone: "0912345678", aiScore: 80, owner: "Lan" })]));
    expect(wb.worksheets.map((w) => w.name)).toEqual(["UngVienChon"]);
    expect(wb.worksheets[0].getRow(2).getCell(2).value).toBe("0912345678");
  });
});

describe("store.bulkUpdate / undoBulk", () => {
  let store: RecruiterStore;
  beforeEach(async () => {
    store = await createLocalStore({ userId: crypto.randomUUID() });
    for (const id of ["a", "b", "c"]) await store.upsert("candidates", { id, fullName: `UV ${id}`, phone: `09000000${id.charCodeAt(0)}` });
  });
  afterEach(() => store.close());

  it("đổi trạng thái nhiều hồ sơ, ghi nhật ký từng hồ sơ; hoàn tác trả đúng như cũ", async () => {
    const before = await store.exportAll();
    const { count, undo } = await store.bulkUpdate(["a", "b"], { status: "Loại", note: "Quá lương" });
    expect(count).toBe(2);
    expect(await store.get("candidates", "a")).toMatchObject({ status: "Loại", reason: "Quá lương" });
    expect((await store.listActivities("b")).at(-1)).toMatchObject({ type: "status", fromStatus: "Mới", toStatus: "Loại", content: "Quá lương" });
    expect((await store.get("candidates", "c"))?.status).toBe("Mới");

    await store.undoBulk(undo);
    const after = await store.exportAll();
    // dòng của thao tác được giữ lại nhưng đánh dấu đã hoàn tác; ngoài dòng ghi nhận hoàn tác, phần còn hiệu lực y hệt như cũ
    expect(effective(after).map((x) => x.id).sort()).toEqual(effective(before).map((x) => x.id).sort());
    expect(after.candidates.map(({ updatedAt: _u, ...rest }) => rest)).toEqual(before.candidates.map(({ updatedAt: _u, ...rest }) => rest));
  });

  it("hồ sơ không thay đổi thì không tính và không ghi nhật ký; ẩn và phân công có nhật ký", async () => {
    const same = await store.bulkUpdate(["a"], { status: "Mới" });
    expect(same.count).toBe(0);
    const { count } = await store.bulkUpdate(["a", "b"], { owner: "Lan" });
    expect(count).toBe(2);
    await store.bulkUpdate(["b"], { hidden: true });
    expect(await store.list("candidates")).toHaveLength(2);
    expect((await store.listActivities("b")).map((x) => x.content)).toContain("Ẩn hồ sơ");
  });

  it("ghi tin đã gửi theo từng hồ sơ kèm đổi trạng thái", async () => {
    const { undo } = await store.bulkUpdate(["a", "b"], { status: "Đã liên hệ", messages: { a: "Tin cho A", b: "Tin cho B" } });
    expect((await store.listActivities("a")).some((x) => x.type === "message" && x.content === "Tin cho A")).toBe(true);
    await store.undoBulk(undo);
    expect((await store.listActivities("a")).some((x) => x.type === "message" && !x.voided)).toBe(false);
  });
});

describe("giao diện chọn nhiều", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Tester", companyName: "ABC" });
    for (const n of ["An", "Bình", "Chi"]) await store.upsert("candidates", { id: n, fullName: `Ứng viên ${n}`, email: `${n}@x.com`, jobId: "VT001" });
    store.close();
    vi.stubGlobal("confirm", () => true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("chọn tất cả đang lọc, đổi trạng thái bắt buộc lý do với trạng thái kết thúc, rồi hoàn tác", async () => {
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Chọn tất cả 3 ứng viên đang lọc" }));
    expect(screen.getByText("Đã chọn 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đổi trạng thái" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Trạng thái mới"), { target: { value: "Loại" } });
    expect((dialog.getByRole("button", { name: "Áp dụng" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(dialog.getByLabelText("Lý do (bắt buộc)"), { target: { value: "Đã đủ người" } });
    fireEvent.click(dialog.getByRole("button", { name: "Áp dụng" }));

    await screen.findByText("Đã cập nhật 3 hồ sơ");
    const store = await createLocalStore({ userId });
    expect((await store.list("candidates")).every((c) => c.status === "Loại" && c.reason === "Đã đủ người")).toBe(true);
    store.close();

    fireEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const all = await s.list("candidates");
      s.close();
      expect(all.every((c) => c.status === "Mới")).toBe(true);
    });
  });

  it("nhắn nhóm: BCC, đánh dấu đã gửi tất cả chuyển trạng thái theo mẫu", async () => {
    const copied: string[] = [];
    vi.stubGlobal("navigator", { clipboard: { writeText: async (t: string) => void copied.push(t) } });
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Chọn tất cả 3 ứng viên đang lọc" }));
    fireEvent.click(screen.getByRole("button", { name: "Soạn tin nhóm" }));
    const dialog = within(screen.getByRole("dialog"));
    const select = dialog.getByLabelText("Mẫu tin") as HTMLSelectElement;
    const emailTemplate = [...select.options].find((o) => /\(Email\)/.test(o.text) && o.value)!;
    fireEvent.change(select, { target: { value: emailTemplate.value } });
    fireEvent.click(dialog.getByRole("button", { name: "Copy danh sách email (BCC)" }));
    await waitFor(() => expect(copied[0]).toBe("An@x.com; Bình@x.com; Chi@x.com"));

    fireEvent.click(dialog.getByRole("button", { name: /Đánh dấu đã gửi tất cả/ }));
    await screen.findByText(/Đã ghi nhận gửi tin cho 3 hồ sơ/);
    const store = await createLocalStore({ userId });
    const acts = await store.listActivities();
    store.close();
    expect(acts.filter((a) => a.type === "message")).toHaveLength(3);
  });
});

describe("20 hồ sơ: loại hàng loạt có lý do rồi hoàn tác", () => {
  it("dữ liệu trở lại đúng như cũ (hồ sơ và nhật ký)", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push((await store.upsert("candidates", { fullName: `UV ${i}`, phone: `09100000${String(i).padStart(2, "0")}`, jobId: "VT001" })).id);
    const before = await store.exportAll();
    const { count, undo } = await store.bulkUpdate(ids, { status: "Loại", note: "Đã đủ người" });
    expect(count).toBe(20);
    expect((await store.list("candidates")).every((c) => c.status === "Loại" && c.reason === "Đã đủ người")).toBe(true);
    await store.undoBulk(undo);
    const after = await store.exportAll();
    const strip = (d: typeof before) => d.candidates.map(({ updatedAt: _u, ...rest }) => rest);
    expect(strip(after)).toEqual(strip(before));
    expect(effective(after).map((a) => a.id).sort()).toEqual(effective(before).map((a) => a.id).sort());
    store.close();
  });
});
