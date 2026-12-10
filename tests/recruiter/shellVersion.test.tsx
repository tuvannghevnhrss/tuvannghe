// @vitest-environment jsdom
/** Khung ứng dụng khi tab khác giữ kết nối bản cũ, hoặc khi tab khác có bản mới hơn. */
import "fake-indexeddb/auto";
import { openDB } from "idb";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { createLocalStore, DB_VERSION } from "../../src/lib/recruiter/store/localStore";
import { dataset } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/vi-tri",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

afterEach(cleanup);

const Page = () => <p>Nội dung trang</p>;

describe("khung ứng dụng và nâng cấp CSDL", () => {
  it("còn tab cũ giữ kết nối: hiện hướng dẫn thay vì vòng quay, tự tiếp tục khi tab cũ đóng", async () => {
    const userId = crypto.randomUUID();
    // CSDL bản 7 do một tab bản cũ đang mở và không nhường
    const holder = await openDB(`tvn-recruiter-${userId}`, 7, {
      upgrade(d) {
        for (const n of ["jobs", "candidates", "templates", "tasks", "sourceCosts"]) d.createObjectStore(n, { keyPath: "id" });
        d.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        d.createObjectStore("interviews", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        d.createObjectStore("kv");
        d.createObjectStore("cvQueue", { keyPath: "id" });
        d.createObjectStore("cvTexts", { keyPath: "personKey" });
      },
    });
    await holder.put("kv", dataset().settings, "settings");
    await holder.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");

    render(<RecruiterShell userId={userId}><Page /></RecruiterShell>);
    expect((await screen.findByRole("status")).textContent).toContain("Hãy đóng các tab Nhà tuyển dụng khác");
    expect(screen.queryByText("Nội dung trang")).toBeNull();

    holder.close();
    await screen.findByText("Nội dung trang");
    expect(screen.queryByText(/Hãy đóng các tab/)).toBeNull();
  });

  it("tab khác có bản mới hơn: hiện banner không đóng được kèm nút Tải lại; tab mới mở bình thường", async () => {
    const userId = crypto.randomUUID();
    render(<RecruiterShell userId={userId}><Page /></RecruiterShell>);
    await screen.findByText("Nội dung trang");

    let newer;
    await act(async () => {
      newer = await createLocalStore({ userId, version: DB_VERSION + 1 }); // tab chạy bản mới
    });
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Đã có phiên bản mới của Nhà tuyển dụng ở tab khác");
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    expect(screen.queryByText("Nội dung trang")).toBeNull();
    expect(await newer!.list("jobs")).toHaveLength(1);
    newer!.close();
  });

  it("nút Tải lại gọi tải lại trang", async () => {
    const userId = crypto.randomUUID();
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
    try {
      render(<RecruiterShell userId={userId}><Page /></RecruiterShell>);
      await screen.findByText("Nội dung trang");
      const newer = await createLocalStore({ userId, version: DB_VERSION + 1 });
      (await screen.findByRole("button", { name: "Tải lại" })).click();
      await waitFor(() => expect(reload).toHaveBeenCalled());
      newer.close();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });
});
