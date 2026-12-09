import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import { INTERRUPTED_READ, isQueueBusy, QUEUE_SAVED_TTL_MS, QUEUE_STALE_MS, restoreQueue, staleItems, type QueueItem } from "../../src/lib/recruiter/queue";
import { parseAiResult } from "../../src/lib/recruiter/ai/parseResult";
import { resultToForm } from "../../src/lib/recruiter/analysis";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { dataset, queueItem as makeItem } from "./fixtures";

const NOW = Date.UTC(2026, 11, 9, 8);
const DAY = 86_400_000;

// thời điểm cố định để các phép tính 24 giờ / 7 ngày không phụ thuộc đồng hồ máy
const queueItem = (patch: Partial<QueueItem> = {}) => makeItem({ createdAt: NOW - 1000, ...patch });

describe("khôi phục hàng chờ", () => {
  const result = parseAiResult('{"ho_ten":"An","diem_phu_hop":80,"tom_tat":"ổn"}');
  const done = queueItem({ status: "done", result, form: resultToForm(result, { email: "", phone: "" }) });

  it("giữ nguyên mục chờ, xong và lỗi; không đánh dấu là đã sửa", () => {
    const waiting = queueItem();
    const failed = queueItem({ status: "error", error: "AI lỗi", errorCode: "QUOTA" });
    const restored = restoreQueue([waiting, done, failed], NOW);
    expect(restored.items).toHaveLength(3);
    expect(restored.items.find((i) => i.id === failed.id)).toMatchObject({ status: "error", errorCode: "QUOTA" });
    expect(restored.items.find((i) => i.id === done.id)).toMatchObject({ status: "done", result, form: done.form });
    expect(restored.changed).toEqual([]);
    expect(restored.expired).toEqual([]);
  });

  it("'đang phân tích' quay về 'chờ AI' vì lời gọi cũ đã mất", () => {
    const item = queueItem({ status: "analyzing" });
    const restored = restoreQueue([item], NOW);
    expect(restored.items[0].status).toBe("waiting");
    expect(restored.changed).toEqual([item.id]);
  });

  it("'đang đọc' thành lỗi rõ ràng vì file gốc không được lưu", () => {
    const item = queueItem({ status: "reading", text: "" });
    const [restored] = restoreQueue([item], NOW).items;
    expect(restored).toMatchObject({ status: "error", error: INTERRUPTED_READ });
  });

  it("'xong' mà thiếu kết quả thì quay về 'chờ AI' để không hiện biểu mẫu rỗng", () => {
    expect(restoreQueue([queueItem({ status: "done" })], NOW).items[0].status).toBe("waiting");
  });

  it("mục đã lưu: giữ 24 giờ rồi bỏ; thiếu giờ lưu thì tính từ bây giờ", () => {
    const fresh = queueItem({ status: "saved", savedAt: NOW - QUEUE_SAVED_TTL_MS + 1000 });
    const old = queueItem({ status: "saved", savedAt: NOW - QUEUE_SAVED_TTL_MS - 1000 });
    const unknown = queueItem({ status: "saved", savedAt: 0 });
    const restored = restoreQueue([fresh, old, unknown], NOW);
    expect(restored.items.map((i) => i.id).sort()).toEqual([fresh.id, unknown.id].sort());
    expect(restored.expired).toEqual([old.id]);
    expect(restored.items.find((i) => i.id === unknown.id)!.savedAt).toBe(NOW);
    expect(restored.changed).toEqual([unknown.id]);
  });

  it("bỏ bản ghi hỏng, điền giá trị mặc định cho trường thiếu, trạng thái lạ thành lỗi", () => {
    const restored = restoreQueue([null, "x", 5, {}, { id: "" }, { id: "a", status: "lạ", text: 5 }, { id: "b", status: "waiting", text: "chữ" }], NOW);
    expect(restored.items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(restored.items[0]).toMatchObject({ status: "error", text: "", contact: { email: "", phone: "" }, result: null, createdAt: NOW });
    expect(restored.items[1]).toMatchObject({ text: "chữ", paste: "", savedAt: 0 });
  });

  it("sắp theo thời điểm thêm vào", () => {
    const a = queueItem({ createdAt: 300 });
    const b = queueItem({ createdAt: 100 });
    const c = queueItem({ createdAt: 200 });
    expect(restoreQueue([a, b, c], NOW).items.map((i) => i.createdAt)).toEqual([100, 200, 300]);
  });
});

describe("dọn dẹp", () => {
  it("CV chưa lưu quá 7 ngày: hỏi xóa; CV đã lưu không bị tính", () => {
    const old = queueItem({ createdAt: NOW - QUEUE_STALE_MS - 1 });
    const fresh = queueItem({ createdAt: NOW - QUEUE_STALE_MS + DAY });
    const saved = queueItem({ createdAt: NOW - 30 * DAY, status: "saved", savedAt: NOW });
    expect(staleItems([old, fresh, saved], NOW).map((i) => i.id)).toEqual([old.id]);
  });

  it("còn bận khi đang đọc hoặc đang phân tích", () => {
    expect(isQueueBusy([queueItem({ status: "reading" })])).toBe(true);
    expect(isQueueBusy([queueItem({ status: "analyzing" })])).toBe(true);
    expect(isQueueBusy([queueItem({ status: "waiting" }), queueItem({ status: "done" }), queueItem({ status: "error" })])).toBe(false);
  });
});

describe("kho hàng chờ trong IndexedDB", () => {
  const open = (userId = crypto.randomUUID()) => createLocalStore({ userId });

  it("ghi, đọc, ghi đè, xóa từng mục và xóa hết", async () => {
    const store = await open();
    const a = queueItem({ fileName: "a.pdf" });
    const b = queueItem({ fileName: "b.pdf" });
    await store.queue.put([a, b]);
    expect(await store.queue.list()).toHaveLength(2);
    await store.queue.put([{ ...a, text: "đã sửa" }]);
    expect((await store.queue.list()).find((i) => (i as QueueItem).id === a.id)).toMatchObject({ text: "đã sửa" });
    await store.queue.remove([a.id]);
    expect(await store.queue.list()).toEqual([b]);
    await store.queue.clear();
    expect(await store.queue.list()).toEqual([]);
    store.close();
  });

  it("mỗi tài khoản một hàng chờ riêng", async () => {
    const a = await open("user-a");
    const b = await open("user-b");
    await a.queue.put([queueItem()]);
    expect(await b.queue.list()).toEqual([]);
    a.close();
    b.close();
  });

  it("không lẫn vào dữ liệu tuyển dụng: không có trong exportAll, file sao lưu, và không bị 'Gộp' / 'Thay thế' đụng tới", async () => {
    const store = await open();
    const item = queueItem({ text: "NOI-DUNG-CV-CHUA-DUYET" });
    await store.queue.put([item]);
    const exported = await store.exportAll();
    expect(JSON.stringify(exported)).not.toContain("NOI-DUNG-CV-CHUA-DUYET");
    const xlsx = await datasetToXlsx(exported);
    expect(Buffer.from(xlsx).toString("latin1")).not.toContain("NOI-DUNG-CV-CHUA-DUYET");
    expect((await xlsxToDataset(xlsx)).warnings).toEqual([]);

    await store.importAll(dataset(), "merge");
    await store.importAll(dataset(), "replace");
    expect(await store.queue.list()).toEqual([item]);
    store.close();
  });

  it("không báo thay đổi dữ liệu khi ghi hàng chờ (để không tải lại cả báo cáo mỗi lần gõ)", async () => {
    const store = await open();
    let changes = 0;
    store.subscribe(() => changes++);
    await store.queue.put([queueItem()]);
    await store.queue.remove(["x"]);
    await store.queue.clear();
    expect(changes).toBe(0);
    store.close();
  });

  it("nâng cấp IndexedDB từ version 2 giữ nguyên dữ liệu và thêm kho hàng chờ", async () => {
    const userId = crypto.randomUUID();
    const v2 = await openDB(`tvn-recruiter-${userId}`, 2, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
      },
    });
    await v2.put("kv", dataset().settings, "settings");
    await v2.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    await v2.put("templates", { id: "t1", name: "Mẫu cũ", channel: "Email", subject: "", body: "", moveToStatus: "", hidden: false, updatedAt: "2026-11-01 08:00:00" });
    v2.close();

    const store = await open(userId);
    expect(await store.get("templates", "t1")).toMatchObject({ name: "Mẫu cũ" });
    await store.queue.put([queueItem()]);
    expect(await store.queue.list()).toHaveLength(1);
    store.close();
  });
});
