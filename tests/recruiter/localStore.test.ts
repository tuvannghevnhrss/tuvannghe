import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import { candidate, dataset } from "./fixtures";

const opened: RecruiterStore[] = [];
let clock = new Date(2026, 11, 9, 8, 0, 0);

async function open(userId: string = crypto.randomUUID()) {
  const store = await createLocalStore({ userId, now: () => clock });
  opened.push(store);
  return store;
}
const tick = () => (clock = new Date(clock.getTime() + 60_000));

afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

describe("localStore", () => {
  it("tạo dữ liệu mặc định một lần duy nhất", async () => {
    const userId = crypto.randomUUID();
    const [a, b] = await Promise.all([open(userId), open(userId)]);
    expect(await a.list("jobs")).toHaveLength(1);
    expect(await b.list("templates")).toHaveLength(11);
    expect((await a.getSettings()).sources).toHaveLength(9);
    expect((await a.getMeta()).pristine).toBe(true);
  });

  it("hai tài khoản trên cùng trình duyệt không thấy dữ liệu của nhau", async () => {
    const a = await open("user-a");
    const b = await open("user-b");
    await a.upsert("candidates", { fullName: "Riêng của A" });
    expect(await b.list("candidates")).toHaveLength(0);
  });

  it("ghi nhật ký khi tạo hồ sơ kèm quyết định sàng lọc", async () => {
    const store = await open();
    const saved = await store.upsert("candidates", {
      fullName: "An", jobId: "VT001", status: "Loại", reason: "Thiếu kinh nghiệm", aiScore: 40, cvFileName: "an.pdf",
    });
    expect(saved).toMatchObject({ status: "Loại", reason: "Thiếu kinh nghiệm", jobTitle: "Ví dụ: Nhân viên kinh doanh" });
    const log = await store.listActivities(saved.id);
    expect(log.map((a) => [a.type, a.fromStatus, a.toStatus])).toEqual([
      ["created", "", "Mới"],
      ["status", "Mới", "Loại"],
    ]);
  });

  it("đổi trạng thái: ghi người làm và tự điền ngày offer, ngày nhận việc", async () => {
    const store = await open();
    await store.saveSettings({ currentUserName: "Lan" });
    const { id } = await store.upsert("candidates", { fullName: "An" });

    tick();
    expect((await store.upsert("candidates", { id, status: "Gửi offer" })).offerDate).toBe("2026-12-09");
    tick();
    const hired = await store.upsert("candidates", { id, status: "Đã nhận việc" });
    expect(hired.startDate).toBe("2026-12-09");

    const last = (await store.listActivities(id)).at(-1);
    expect(last).toMatchObject({ type: "status", fromStatus: "Gửi offer", toStatus: "Đã nhận việc", by: "Lan" });
  });

  it("sửa thông tin ghi 'Cập nhật'; không đổi gì thì không ghi", async () => {
    const store = await open();
    const created = await store.upsert("candidates", { fullName: "An" });
    tick();
    await store.upsert("candidates", { id: created.id, fullName: "An" });
    expect(await store.listActivities(created.id)).toHaveLength(1);
    expect((await store.get("candidates", created.id))?.updatedAt).toBe(created.updatedAt);

    const edited = await store.upsert("candidates", { id: created.id, interviewDate: "2026-12-10" });
    expect(edited.updatedAt > created.updatedAt).toBe(true);
    expect((await store.listActivities(created.id)).at(-1)).toMatchObject({ type: "update", content: "Sửa: Ngày PV" });
  });

  it("đổi tên vị trí cập nhật tên trên hồ sơ", async () => {
    const store = await open();
    const { id } = await store.upsert("candidates", { fullName: "An", jobId: "VT001" });
    await store.upsert("jobs", { id: "VT001", title: "Sales B2B" });
    expect((await store.get("candidates", id))?.jobTitle).toBe("Sales B2B");
    expect((await store.get("jobs", "VT001"))?.headcount).toBe(3);
  });

  it("xóa mềm: ẩn khỏi danh sách nhưng vẫn xuất ra", async () => {
    const store = await open();
    await store.softDelete("templates", "MT-default-1");
    expect(await store.list("templates")).toHaveLength(10);
    expect((await store.exportAll()).templates).toHaveLength(11);
  });

  it("addActivity ghi tin đã gửi và báo cho người nghe", async () => {
    const store = await open();
    const { id } = await store.upsert("candidates", { fullName: "An" });
    const listener = vi.fn();
    store.subscribe(listener);
    await store.addActivity({ candidateId: id, type: "message", content: "Mời phỏng vấn" });
    expect(listener).toHaveBeenCalledTimes(1);
    await expect(store.addActivity({ candidateId: "không-có", type: "note", content: "x" })).rejects.toThrow();
  });

  it("máy mới chỉ có dữ liệu mẫu: nhập kiểu gộp cho ra đúng dữ liệu trong file", async () => {
    const source = await open();
    await source.upsert("candidates", { fullName: "An", status: "Đạt sàng lọc" });
    await source.softDelete("jobs", "VT001");
    const exported = await source.exportAll();

    const target = await open();
    await target.importAll(exported, "merge");
    expect(await target.exportAll()).toEqual(exported);
  });

  it("máy đã có dữ liệu: gộp giữ cả hai, thay thế chỉ còn dữ liệu file", async () => {
    const store = await open();
    await store.upsert("candidates", { fullName: "Trên máy" });
    const file = dataset({ candidates: [candidate("f1")] });

    await store.importAll(file, "merge");
    expect(await store.list("candidates")).toHaveLength(2);

    await store.importAll(file, "replace");
    expect((await store.list("candidates")).map((c) => c.id)).toEqual(["f1"]);
    expect(await store.listActivities()).toHaveLength(0);
  });

  it("file không hợp lệ không làm hỏng dữ liệu đang có", async () => {
    const store = await open();
    const bad = dataset({ candidates: [{ ...candidate("x"), status: "Lạ" as never }] });
    await expect(store.importAll(bad, "replace")).rejects.toThrow();
    expect(await store.list("jobs")).toHaveLength(1);
  });
});
