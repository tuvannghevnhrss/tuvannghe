// @vitest-environment jsdom
/** Kho ứng viên: phân trang 100 người/lần, và thời gian với 5.000 hồ sơ giả. */
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PoolPage from "../../src/app/nhatuyendung/app/kho-ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { buildPeople, DEFAULT_PEOPLE_FILTER, filterPeople, personKeyOf, POOL_PAGE_SIZE } from "../../src/lib/recruiter/people";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { Candidate } from "../../src/lib/recruiter/types";
import { candidate, dataset } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/kho-ung-vien",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
afterEach(cleanup);

const STATUSES = ["Lưu pool", "Loại", "Từ chối offer", "Mới", "Đã PV"] as const;

/** n hồ sơ giả; cứ 5 hồ sơ có 1 người nộp lần hai (cùng SĐT). */
function fake(n: number): Candidate[] {
  return Array.from({ length: n }, (_, i) => {
    const person = i - Math.floor(i / 5) * 0 - (i % 5 === 4 ? 1 : 0);
    const c = candidate(`c${i}`, {
      fullName: `Ứng viên ${person}`,
      phone: `09${String(10_000_000 + person).padStart(8, "0")}`,
      status: STATUSES[i % STATUSES.length],
      skills: i % 7 === 0 ? "Excel, kế toán" : "Bán hàng",
      receivedDate: `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
      aiScore: i % 100,
      source: i % 2 ? "TopCV" : "LinkedIn",
    });
    return { ...c, personKey: personKeyOf(c) };
  });
}

describe("hiệu năng tính danh sách theo người", () => {
  it("5.000 hồ sơ: gộp theo người, lọc và tìm kiếm đều dưới 1 giây", () => {
    const candidates = fake(5_000);
    const t0 = performance.now();
    const people = buildPeople(candidates, []);
    const t1 = performance.now();
    const pool = filterPeople(people, DEFAULT_PEOPLE_FILTER);
    const t2 = performance.now();
    const found = filterPeople(people, { ...DEFAULT_PEOPLE_FILTER, statuses: [], query: "excel" });
    const t3 = performance.now();
    console.info(`[đo] 5.000 hồ sơ → ${people.length} người: gộp ${Math.round(t1 - t0)} ms, lọc kho ${Math.round(t2 - t1)} ms (${pool.length} người), tìm "excel" ${Math.round(t3 - t2)} ms (${found.length} người)`);
    expect(people.length).toBeLessThan(5_000); // có người nộp nhiều lần
    expect(t3 - t0).toBeLessThan(1_000);
  });
});

describe("phân trang trang Kho ứng viên", () => {
  it("5.000 hồ sơ: chỉ vẽ 100 dòng đầu, 'Xem thêm' hiện tiếp từng 100, đổi bộ lọc thì quay về 100; đo thời gian hiển thị", async () => {
    const userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan" });
    await store.importAll(dataset({ candidates: fake(5_000) }), "replace");
    store.close();

    const t0 = performance.now();
    render(<RecruiterShell userId={userId}><PoolPage /></RecruiterShell>);
    const more = await screen.findByRole("button", { name: /^Xem thêm \(/ }, { timeout: 30_000 });
    const t1 = performance.now();
    console.info(`[đo] mở trang Kho ứng viên với 5.000 hồ sơ (trong jsdom, gồm đọc IndexedDB): ${Math.round(t1 - t0)} ms`);

    const rows = () => within(document.querySelector("tbody")!).getAllByRole("row");
    expect(rows()).toHaveLength(POOL_PAGE_SIZE);
    const total = Number(screen.getByText(/ người · đang hiện 100/).textContent!.match(/^(\d+)/)![1]);
    expect(more.textContent).toBe(`Xem thêm (${total - POOL_PAGE_SIZE})`);

    fireEvent.click(more);
    expect(rows()).toHaveLength(Math.min(total, POOL_PAGE_SIZE * 2));
    expect(screen.getByText(new RegExp(`đang hiện ${Math.min(total, POOL_PAGE_SIZE * 2)}`))).toBeTruthy();

    // đổi bộ lọc: trở lại đợt đầu
    fireEvent.change(screen.getByLabelText(/^Tìm/), { target: { value: "Ứng viên 1" } });
    expect(rows().length).toBeLessThanOrEqual(POOL_PAGE_SIZE);
    fireEvent.change(screen.getByLabelText("Trạng thái lần gần nhất"), { target: { value: "" } });
    expect(rows().length).toBeLessThanOrEqual(POOL_PAGE_SIZE);
  }, 90_000);

  it("ít hơn 100 người thì không có nút Xem thêm", async () => {
    const userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.importAll(dataset({ candidates: fake(40) }), "replace");
    store.close();
    render(<RecruiterShell userId={userId}><PoolPage /></RecruiterShell>);
    await screen.findByText(/^\d+ người$/);
    expect(screen.queryByRole("button", { name: /^Xem thêm/ })).toBeNull();
  });
});
