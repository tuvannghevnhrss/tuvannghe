// @vitest-environment jsdom
/** Nhắc việc / gọi lại: hàm thuần, kho dữ liệu (v4 → v5, Excel, gộp) và giao diện. */
import "fake-indexeddb/auto";
import { openDB } from "idb";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecruiterHomePage from "../../src/app/nhatuyendung/app/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { mergeDatasets } from "../../src/lib/recruiter/merge";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { callbackDates, dueTasks, filterTasks, noAnswerStreak } from "../../src/lib/recruiter/tasks";
import { taskSchema } from "../../src/lib/recruiter/schema";
import type { Task } from "../../src/lib/recruiter/types";
import { dataset } from "./fixtures";

const task = (id: string, patch: Partial<Task> = {}): Task => taskSchema.parse({ id, title: `Việc ${id}`, assignee: "Lan", dueDate: "2026-12-10", ...patch });
const contact = (at: string, content: string) => ({ type: "contact" as const, at, content });

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

describe("hàm thuần", () => {
  it("gợi ý ngày hẹn: ngày mai, 2 ngày nữa, thứ Hai tới (luôn sau hôm nay)", () => {
    // 2026-12-10 là thứ Năm
    expect(callbackDates("2026-12-10").map((d) => d.date)).toEqual(["2026-12-11", "2026-12-12", "2026-12-14"]);
    // hôm nay là thứ Hai thì "thứ Hai tới" là tuần sau
    expect(callbackDates("2026-12-14")[2].date).toBe("2026-12-21");
    // Chủ nhật → ngày mai
    expect(callbackDates("2026-12-13")[2].date).toBe("2026-12-14");
  });

  it("đếm số lần không nghe máy liên tiếp, kết quả khác thì đếm lại", () => {
    const a = [contact("2026-12-01 09:00:00", "Không nghe máy"), contact("2026-12-02 09:00:00", "Không nghe máy: bận")];
    expect(noAnswerStreak(a)).toBe(2);
    expect(noAnswerStreak([...a, contact("2026-12-03 09:00:00", "Đã trao đổi")])).toBe(0);
    expect(noAnswerStreak([contact("2026-12-01 09:00:00", "Đã trao đổi"), ...a])).toBe(2);
    expect(noAnswerStreak([{ type: "note", at: "2026-12-04 09:00:00", content: "Không nghe máy" }])).toBe(0);
  });

  it("lọc việc theo người và ngày; hôm nay / quá hạn chỉ của người đó", () => {
    const list = [
      task("1", { dueDate: "2026-12-08" }),
      task("2", { dueDate: "2026-12-10" }),
      task("3", { dueDate: "2026-12-11" }),
      task("4", { assignee: "Minh", dueDate: "2026-12-09" }),
      task("5", { dueDate: "2026-12-09", done: true }),
      task("6", { dueDate: "" }),
      task("7", { dueDate: "2026-12-09", hidden: true }),
    ];
    expect(filterTasks(list, { assignee: "Lan" }).map((t) => t.id)).toEqual(["6", "1", "2", "3"]);
    expect(filterTasks(list, { from: "2026-12-10", to: "2026-12-11" }).map((t) => t.id)).toEqual(["2", "3"]);
    expect(filterTasks(list, { assignee: "Lan", includeDone: true }).map((t) => t.id)).toContain("5");
    const due = dueTasks(list, "Lan", "2026-12-10");
    expect(due.overdue.map((t) => t.id)).toEqual(["1"]);
    expect(due.today.map((t) => t.id)).toEqual(["2"]);
  });
});

describe("kho dữ liệu", () => {
  it("nâng cấp IndexedDB từ v4 lên v5: thêm kho việc, giữ dữ liệu", async () => {
    const userId = crypto.randomUUID();
    const v4 = await openDB(`tvn-recruiter-${userId}`, 4, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
        db.createObjectStore("cvQueue", { keyPath: "id" });
        db.createObjectStore("cvTexts", { keyPath: "personKey" });
      },
    });
    await v4.put("kv", dataset().settings, "settings");
    await v4.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    await v4.put("templates", { id: "t1", name: "Mẫu cũ", channel: "Email", subject: "", body: "", moveToStatus: "", hidden: false, updatedAt: "2026-11-01 08:00:00" });
    v4.close();

    const store = await createLocalStore({ userId });
    expect(await store.get("templates", "t1")).toMatchObject({ name: "Mẫu cũ" });
    const saved = await store.upsert("tasks", { title: "Gọi", dueDate: "2026-12-11" });
    expect(await store.list("tasks")).toHaveLength(1);
    expect(saved.done).toBe(false);
    store.close();
  });

  it("hoàn thành ghi thời điểm, mở lại thì xóa; người tạo và người thực hiện mặc định là 'Tôi là'", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await store.saveSettings({ currentUserName: "Lan" });
    const t = await store.upsert("tasks", { title: "Gọi lại An" });
    expect(t).toMatchObject({ createdBy: "Lan", assignee: "Lan", doneAt: "" });
    expect((await store.upsert("tasks", { id: t.id, done: true })).doneAt).not.toBe("");
    expect((await store.upsert("tasks", { id: t.id, done: false })).doneAt).toBe("");
    store.close();
  });

  it("Excel: sheet CongViec đi về nguyên vẹn; gộp dữ liệu theo bản mới hơn", async () => {
    const data = dataset({ tasks: [task("1", { candidateId: "u1", done: true, doneAt: "2026-12-09 10:00:00", updatedAt: "2026-12-09 10:00:00", dueTime: "09:30" })] });
    expect((await xlsxToDataset(await datasetToXlsx(data))).data.tasks).toEqual(data.tasks);
    const older = dataset({ tasks: [task("1", { title: "Cũ", updatedAt: "2026-12-01 08:00:00" })] });
    expect(mergeDatasets(older, data).tasks).toEqual(data.tasks);
  });
});

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "u1", fullName: "Trần An", phone: "0911000111", jobId: "VT001", status: "Đã liên hệ" });
    store.close();
  });
  afterEach(cleanup);
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);
  const tasksOf = async () => {
    const s = await createLocalStore({ userId });
    const list = await s.list("tasks");
    s.close();
    return list;
  };

  it("ghi 'Không nghe máy' tạo việc gọi lại; lần thứ 3 gợi ý chuyển Loại", async () => {
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    const drawer = () => within(screen.getByRole("dialog"));
    for (let i = 1; i <= 3; i++) {
      fireEvent.click(drawer().getByRole("button", { name: "Không nghe máy" }));
      fireEvent.click(drawer().getByRole("button", { name: "Ngày mai" }));
      fireEvent.click(drawer().getByRole("button", { name: "Lưu & tạo việc" }));
      // chờ ghi xong hẳn (ô chọn ngày đóng lại) rồi mới sang lần sau
      await waitFor(() => expect(drawer().queryByRole("button", { name: "Lưu & tạo việc" })).toBeNull());
      await waitFor(() => expect(drawer().getByText(`${i}`, { selector: "b" })).toBeTruthy());
    }
    // mỗi lần gọi lại thay cho việc cũ: chỉ còn một việc chờ
    expect((await tasksOf()).filter((t) => !t.done)).toHaveLength(1);
    expect((await tasksOf())[0].title).toBe("Gọi lại Trần An");

    fireEvent.click(drawer().getByRole("button", { name: "Loại – Không liên lạc được" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const c = await s.get("candidates", "u1");
      s.close();
      expect(c).toMatchObject({ status: "Loại", reason: "Không liên lạc được" });
    });
    expect((await tasksOf()).every((t) => t.done)).toBe(true);
  }, 20_000);

  it("'Đã trao đổi' ghi lịch sử và đóng việc gọi lại đang chờ", async () => {
    const store = await createLocalStore({ userId });
    await store.upsert("tasks", { candidateId: "u1", title: "Gọi lại Trần An", dueDate: "2026-12-01" });
    store.close();
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đã trao đổi" }));
    await waitFor(async () => expect((await tasksOf())[0].done).toBe(true));
    const s = await createLocalStore({ userId });
    expect((await s.listActivities("u1")).some((a) => a.type === "contact" && a.content === "Đã trao đổi")).toBe(true);
    s.close();
  });

  it("việc hẹn gọi lại ngày mai hiện ở ô hôm nay / quá hạn khi sang ngày hôm sau", async () => {
    const store = await createLocalStore({ userId });
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
    await store.upsert("tasks", { candidateId: "u1", title: "Gọi lại Trần An", dueDate: iso });
    store.close();
    vi.useFakeTimers({ toFake: ["Date"], now: tomorrow });
    try {
      mount(<RecruiterHomePage />);
      const box = (await screen.findByText("Việc hôm nay / quá hạn")).parentElement!;
      expect(await within(box).findByText("Gọi lại Trần An")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  }, 20_000);

  it("trang Tổng quan: tạo việc tự do, ô hôm nay/quá hạn tick hoàn thành", async () => {
    mount(<RecruiterHomePage />);
    fireEvent.change(await screen.findByLabelText("Nội dung việc"), { target: { value: "Gửi hợp đồng" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm việc" }));
    await waitFor(async () => expect(await tasksOf()).toHaveLength(1));
    expect((await tasksOf())[0]).toMatchObject({ title: "Gửi hợp đồng", assignee: "Lan", candidateId: "" });

    const store = await createLocalStore({ userId });
    await store.upsert("tasks", { title: "Gọi quá hạn", dueDate: "2020-01-01" });
    store.close();
    const box = (await screen.findByText("Việc hôm nay / quá hạn")).parentElement!;
    fireEvent.click(await within(box).findByLabelText("Hoàn thành: Gọi quá hạn"));
    await waitFor(async () => expect((await tasksOf()).find((t) => t.title === "Gọi quá hạn")?.done).toBe(true));
  });
});
