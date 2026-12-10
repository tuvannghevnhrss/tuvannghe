// @vitest-environment jsdom
/** Kho ứng viên: danh sách theo người, ứng tuyển vị trí mới, chấm lại bằng nội dung CV đã lưu, cài đặt/sao lưu. */
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PoolPage from "../../src/app/nhatuyendung/app/kho-ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { dataset } from "./fixtures";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/kho-ung-vien",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(""),
}));

let userId = "";
beforeEach(async () => {
  userId = crypto.randomUUID();
  const store = await createLocalStore({ userId });
  await store.saveSettings({ currentUserName: "Tester", companyName: "Công ty ABC" });
  await store.upsert("candidates", { id: "k1", fullName: "Lê Hoa", phone: "0911 222 333", jobId: "VT001", status: "Lưu pool", receivedDate: "2026-10-01" });
  await store.upsert("candidates", { id: "k2", fullName: "Lê Hoa", phone: "+84911222333", jobId: "VT001", status: "Loại", reason: "Chưa đủ kinh nghiệm", receivedDate: "2026-11-01" });
  await store.upsert("candidates", { id: "k3", fullName: "Phạm Đang", phone: "0944555666", jobId: "VT001", status: "Hẹn PV" });
  await store.cvTexts.put({ personKey: "p:0911222333", text: "Nội dung CV của Hoa ".repeat(10), fileName: "hoa.pdf", savedAt: "2026-11-01 09:00:00" });
  store.close();
  push.mockClear();
  vi.stubGlobal("confirm", () => true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

describe("kho ứng viên", () => {
  it("gộp theo người, mặc định chỉ hiện người có thể mời lại", async () => {
    mount(<PoolPage />);
    await screen.findByText("1 người");
    expect(screen.getByText("Lê Hoa", { selector: "td button" })).toBeTruthy();
    expect(screen.queryByText("Phạm Đang")).toBeNull();
    fireEvent.change(screen.getByLabelText("Trạng thái lần gần nhất"), { target: { value: "" } });
    await screen.findByText("2 người");
  });

  it("ứng tuyển vị trí mới: tạo hồ sơ nguồn Kho ứng viên, ghi lịch sử, giữ hồ sơ cũ", async () => {
    mount(<PoolPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Ứng tuyển vị trí mới" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("alert").textContent).toContain("đã có hồ sơ cho vị trí này");
    fireEvent.click(dialog.getByRole("button", { name: "Tạo hồ sơ ứng tuyển" }));

    await waitFor(async () => {
      const store = await createLocalStore({ userId });
      const mine = (await store.list("candidates")).filter((c) => c.personKey === "p:0911222333");
      store.close();
      expect(mine).toHaveLength(3);
    });
    const store = await createLocalStore({ userId });
    const created = (await store.list("candidates")).find((c) => c.source === "Kho ứng viên")!;
    expect(created).toMatchObject({ status: "Mới", fullName: "Lê Hoa", owner: "Tester" });
    expect(created.aiScore).toBeNull();
    expect((await store.listActivities(created.id))[0].content).toBe("Tạo từ kho ứng viên");
    store.close();
  });

  it("chấm lại bằng nội dung CV đã lưu: đưa vào hàng chờ và chuyển sang trang phân tích", async () => {
    mount(<PoolPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Ứng tuyển vị trí mới" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Chấm CV cho vị trí này bằng AI" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/nhatuyendung/app/phan-tich-cv"));
  });

  it("sao lưu: nội dung CV chỉ vào file khi được chọn, và khôi phục lại được", async () => {
    const store = await createLocalStore({ userId });
    const data = await store.exportAll();
    const cvTexts = await store.cvTexts.list();
    store.close();
    const plain = await xlsxToDataset(await datasetToXlsx(data));
    expect(plain.cvTexts).toEqual([]);
    const withCv = await xlsxToDataset(await datasetToXlsx(data, { cvTexts }));
    expect(withCv.cvTexts).toEqual(cvTexts);
    expect(withCv.data.candidates.find((c) => c.id === "k1")?.personKey).toBe("p:0911222333");
    expect(dataset().settings.saveCvText).toBe(true);
  });
});
