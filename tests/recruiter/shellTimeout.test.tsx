// @vitest-environment jsdom
/** Mở CSDL quá lâu (không phải do tab khác) thì báo lỗi có nút Tải lại, không quay vô hạn. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("../../src/lib/recruiter/store/localStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/lib/recruiter/store/localStore")>()),
  createLocalStore: () => new Promise(() => {}), // không bao giờ xong
}));

afterEach(cleanup);

describe("mở dữ liệu quá lâu", () => {
  it("hiện thông báo lỗi và nút Tải lại sau thời gian chờ", async () => {
    render(<RecruiterShell userId="u" openTimeoutMs={40}><p>Trang</p></RecruiterShell>);
    expect(screen.getByText("Đang mở dữ liệu…")).toBeTruthy();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Mở dữ liệu quá lâu");
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
  });
});
