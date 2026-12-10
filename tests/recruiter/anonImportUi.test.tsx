// @vitest-environment jsdom
/** Nhập file Excel cũ có dữ liệu cá nhân của người đã ẩn danh: cảnh báo rõ, mặc định giữ ẩn danh, khôi phục cần xác nhận hai lần. */
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx } from "../../src/lib/recruiter/excel";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/cai-dat",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const NAME = "Lê Thị Đã Xóa";
const PHONE = "0988111222";
let userId = "";
let oldFile: File;
let personId = "";

beforeEach(async () => {
  userId = crypto.randomUUID();
  const store = await createLocalStore({ userId });
  await store.saveSettings({ currentUserName: "Lan" });
  const c = await store.upsert("candidates", { fullName: NAME, phone: PHONE, email: "da.xoa@example.com", jobId: "VT001", source: "TopCV" });
  personId = c.id;
  oldFile = new File([await datasetToXlsx(await store.exportAll())], "sao-luu-cu.xlsx"); // bản sao lưu trước khi ẩn danh
  await store.cvTexts.put({ personKey: c.personKey, text: `CV của ${NAME}`, fileName: "cv.pdf", savedAt: "2026-12-09 08:00:00" });
  await store.anonymizePerson(c.personKey, "requested");
  store.close();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const dump = async () => {
  const s = await createLocalStore({ userId });
  const text = JSON.stringify({ data: await s.exportAll(), cv: await s.cvTexts.list() });
  const candidate = await s.get("candidates", personId);
  s.close();
  return { text, candidate };
};

async function choose() {
  render(<RecruiterShell userId={userId}><SettingsPage /></RecruiterShell>);
  fireEvent.change(await screen.findByLabelText("Khôi phục / nhập từ Excel"), { target: { files: [oldFile] } });
  return screen.findByText(/còn dữ liệu cá nhân của/);
}

describe("nhập file cũ có người đã ẩn danh", () => {
  it("cảnh báo; 'Gộp' giữ ẩn danh", async () => {
    vi.stubGlobal("confirm", () => true);
    const warning = await choose();
    expect(warning.parentElement!.textContent).toContain("vẫn giữ ẩn danh");
    fireEvent.click(screen.getByRole("button", { name: "Gộp" }));
    await waitFor(async () => expect((await dump()).candidate?.anonymizedAt).not.toBe(""));
    const { text } = await dump();
    for (const s of [NAME, PHONE, "da.xoa@example.com"]) expect(text).not.toContain(s);
  });

  it("'Thay thế' mặc định cũng giữ ẩn danh và không nhập lại nội dung CV", async () => {
    vi.stubGlobal("confirm", () => true);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Thay thế" }));
    await screen.findByText("Đã thay thế bằng dữ liệu trong file");
    const { text, candidate } = await dump();
    expect(candidate!.anonymizedAt).not.toBe("");
    for (const s of [NAME, PHONE, "da.xoa@example.com"]) expect(text).not.toContain(s);
  });

  it("khôi phục chỉ khi tick chọn và xác nhận hai lần; hủy ở lần hai thì không làm gì", async () => {
    const asked: string[] = [];
    // đồng ý lần đầu, từ chối ở lần xác nhận thứ hai
    vi.stubGlobal("confirm", (message: string) => (asked.push(message), !/lần hai/.test(message)));
    await choose();
    fireEvent.click(screen.getByLabelText(/khôi phục cả dữ liệu cá nhân/));
    fireEvent.click(screen.getByRole("button", { name: "Thay thế" }));
    // hủy ở xác nhận lần hai → dữ liệu không đổi
    await waitFor(() => expect(asked.some((m) => /lần hai/.test(m))).toBe(true));
    expect((await dump()).candidate!.anonymizedAt).not.toBe("");
    expect((await dump()).text).not.toContain(PHONE);

    // đồng ý cả hai lần → khôi phục
    asked.length = 0;
    vi.stubGlobal("confirm", () => true);
    fireEvent.click(screen.getByRole("button", { name: "Thay thế" }));
    await screen.findByText("Đã thay thế bằng dữ liệu trong file");
    expect((await dump()).candidate).toMatchObject({ fullName: NAME, phone: PHONE });
  }, 20_000);
});
