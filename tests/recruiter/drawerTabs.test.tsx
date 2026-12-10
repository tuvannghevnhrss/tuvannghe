// @vitest-environment jsdom
/** Ngăn chi tiết ứng viên chia tab: tab mở sẵn, một nút lưu, dấu chấm thay đổi, không mất dữ liệu khi đổi tab. */
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import { defaultTab } from "../../src/components/recruiter/CandidateDrawer";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { ALL_STATUSES } from "../../src/lib/recruiter/constants";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/ung-vien",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

describe("tab mở sẵn theo trạng thái", () => {
  it.each([
    ["Mới", "info"], ["Đạt sàng lọc", "info"], ["Đã liên hệ", "info"], ["Loại", "info"], ["Lưu pool", "info"],
    ["Hẹn PV", "interview"], ["Đã PV", "interview"],
    ["Gửi offer", "offer"], ["Nhận offer", "offer"], ["Đã nhận việc", "offer"], ["Qua thử việc", "offer"], ["Không qua thử việc", "offer"], ["Từ chối offer", "offer"], ["Không nhận việc", "offer"],
  ] as const)("%s → %s", (status, tab) => expect(defaultTab(status)).toBe(tab));

  it("mọi trạng thái đều có tab mở sẵn hợp lệ", () => {
    for (const s of ALL_STATUSES) expect(["info", "interview", "offer"]).toContain(defaultTab(s));
  });
});

describe("ngăn chi tiết", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "a", fullName: "Trần An", phone: "0911000111", jobId: "VT001", status: "Mới" });
    await store.upsert("candidates", { id: "b", fullName: "Lê Bình", phone: "0922000222", jobId: "VT001", status: "Hẹn PV" });
    await store.upsert("candidates", { id: "c", fullName: "Phạm Chi", phone: "0933000333", jobId: "VT001", status: "Gửi offer" });
    store.close();
    vi.stubGlobal("confirm", () => true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const open = async (name: string) => {
    render(<RecruiterShell userId={userId}><CandidatesPage /></RecruiterShell>);
    fireEvent.click(await screen.findByText(name, { selector: "td button" }));
    return within(screen.getByRole("dialog"));
  };
  const selected = (d: ReturnType<typeof within>) => d.getAllByRole("tab").find((t: HTMLElement) => t.getAttribute("aria-selected") === "true")!.textContent;
  const visiblePanels = (d: ReturnType<typeof within>) => d.getAllByRole("tabpanel");

  it("mở đúng tab theo trạng thái; chỉ một tab hiện", async () => {
    const d = await open("Lê Bình");
    expect(selected(d)).toBe("Phỏng vấn");
    expect(visiblePanels(d)).toHaveLength(1); // các tab khác bị ẩn khỏi cây truy cập
    expect(d.getByRole("button", { name: "+ Thêm vòng" })).toBeTruthy();
  });

  it("5 tab, tab cuộn ngang được trên điện thoại", async () => {
    const d = await open("Trần An");
    expect(d.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Thông tin", "Phỏng vấn", "Offer & thử việc", "Dữ liệu cá nhân", "Lịch sử"]);
    expect(d.getByRole("tablist").className).toContain("overflow-x-auto");
  });

  it("thanh trên cùng (đổi trạng thái, Soạn tin) luôn hiện ở mọi tab", async () => {
    const d = await open("Trần An");
    for (const tab of d.getAllByRole("tab")) {
      fireEvent.click(tab);
      expect(d.getByRole("button", { name: "Cập nhật trạng thái" })).toBeTruthy();
      expect(d.getByRole("button", { name: "Soạn tin" })).toBeTruthy();
      expect(d.getByLabelText("Chuyển trạng thái")).toBeTruthy();
    }
  });

  it("sửa trên nhiều tab rồi một nút 'Lưu thay đổi' lưu tất cả; dấu chấm theo tab; đổi tab không mất dữ liệu đang sửa", async () => {
    const d = await open("Trần An");
    const dot = (name: RegExp) => within(d.getByRole("tab", { name })).queryByRole("img", { name: "có thay đổi chưa lưu" });
    expect(dot(/^Thông tin/)).toBeNull();

    fireEvent.change(d.getByLabelText("Họ tên"), { target: { value: "Trần An Khang" } });
    fireEvent.click(d.getByRole("tab", { name: /^Offer/ }));
    fireEvent.change(d.getByLabelText("Mức lương offer"), { target: { value: "16 triệu" } });
    fireEvent.click(d.getByRole("tab", { name: /^Dữ liệu cá nhân/ }));
    fireEvent.change(d.getByLabelText(/^Ghi chú \(đồng ý/), { target: { value: "Đồng ý qua email" } });
    fireEvent.change(d.getByLabelText("Trạng thái", { selector: "select" }), { target: { value: "Đã đồng ý" } });

    expect(dot(/^Thông tin/)).toBeTruthy();
    expect(dot(/^Offer/)).toBeTruthy();
    expect(dot(/^Dữ liệu cá nhân/)).toBeTruthy();
    expect(dot(/^Phỏng vấn/)).toBeNull();
    expect(d.getByText("Có 4 thay đổi chưa lưu")).toBeTruthy();

    // quay lại các tab: dữ liệu đang sửa vẫn còn
    fireEvent.click(d.getByRole("tab", { name: /^Thông tin/ }));
    expect((d.getByLabelText("Họ tên") as HTMLInputElement).value).toBe("Trần An Khang");
    fireEvent.click(d.getByRole("tab", { name: /^Offer/ }));
    expect((d.getByLabelText("Mức lương offer") as HTMLInputElement).value).toBe("16 triệu");

    fireEvent.click(d.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const c = await s.get("candidates", "a");
      s.close();
      expect(c).toMatchObject({ fullName: "Trần An Khang", offerSalary: "16 triệu", consentStatus: "Đã đồng ý", consentNote: "Đồng ý qua email" });
    });
    await waitFor(() => expect(dot(/^Thông tin/)).toBeNull());
    expect(d.queryByText(/thay đổi chưa lưu/)).toBeNull();
  }, 20_000);

  it("không còn nút lưu riêng trong khối đồng ý; 'Đánh dấu đã đồng ý' vẫn có hiệu lực ngay và bỏ phần chưa lưu của khối đó", async () => {
    const d = await open("Trần An");
    fireEvent.click(d.getByRole("tab", { name: /^Dữ liệu cá nhân/ }));
    expect(d.queryByRole("button", { name: "Lưu" })).toBeNull();
    fireEvent.change(d.getByLabelText(/^Ghi chú \(đồng ý/), { target: { value: "Qua Zalo" } });
    fireEvent.click(d.getByRole("button", { name: "Đánh dấu đã đồng ý" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const c = await s.get("candidates", "a");
      s.close();
      expect(c).toMatchObject({ consentStatus: "Đã đồng ý", consentNote: "Qua Zalo" });
      expect(c!.consentDate).not.toBe("");
    });
    await waitFor(() => expect(d.queryByText(/thay đổi chưa lưu/)).toBeNull());
  });

  it("lịch sử: ghi chú nhanh đang gõ dở có dấu chấm; thêm ngay không cần nút lưu", async () => {
    const d = await open("Trần An");
    fireEvent.click(d.getByRole("tab", { name: /^Lịch sử/ }));
    fireEvent.change(d.getByLabelText("Ghi chú nhanh"), { target: { value: "đã gọi" } });
    expect(within(d.getByRole("tab", { name: /^Lịch sử/ })).queryByRole("img", { name: "có thay đổi chưa lưu" })).toBeTruthy();
    fireEvent.click(d.getByRole("button", { name: "Thêm" }));
    await d.findByText("đã gọi");
  });

  it("đóng ngăn khi còn thay đổi chưa lưu thì hỏi; chọn ở lại thì ngăn vẫn mở", async () => {
    const asked: string[] = [];
    const d = await open("Trần An");
    vi.stubGlobal("confirm", (m: string) => (asked.push(m), false));
    fireEvent.change(d.getByLabelText("Họ tên"), { target: { value: "Đổi tên" } });
    fireEvent.click(d.getByRole("button", { name: "Đóng" }));
    expect(asked[0]).toContain("thay đổi chưa lưu");
    expect(screen.queryByRole("dialog")).toBeTruthy();
    vi.stubGlobal("confirm", () => true);
    fireEvent.click(d.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("họ tên để trống thì chuyển về tab Thông tin và báo lỗi", async () => {
    const d = await open("Phạm Chi"); // mở ở tab Offer & thử việc
    expect(selected(d)).toBe("Offer & thử việc");
    fireEvent.click(d.getByRole("tab", { name: /^Thông tin/ }));
    fireEvent.change(d.getByLabelText("Họ tên"), { target: { value: " " } });
    fireEvent.click(d.getByRole("tab", { name: /^Offer/ }));
    fireEvent.click(d.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(selected(d)).toBe("Thông tin"));
  });
});
