/**
 * Nâng cấp IndexedDB: từ mọi phiên bản cũ lên bản mới nhất cho cùng một dữ liệu; và nhường nâng cấp cho tab khác
 * (blocking / blocked) thay vì treo.
 */
import "fake-indexeddb/auto";
import { openDB, type IDBPDatabase } from "idb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalStore, DB_VERSION } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import { defaultTemplates } from "../../src/lib/recruiter/templates";
import { candidate, dataset, job } from "./fixtures";

const opened: RecruiterStore[] = [];
const raw: IDBPDatabase[] = [];
afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
  raw.splice(0).forEach((d) => d.close());
});

/** Tạo CSDL đúng cấu trúc của một phiên bản cũ. */
async function legacy(userId: string, version: 1 | 3 | 5 | 7) {
  const db = await openDB(`tvn-recruiter-${userId}`, version, {
    upgrade(d) {
      for (const n of ["jobs", "candidates", "templates"]) d.createObjectStore(n, { keyPath: "id" });
      d.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
      d.createObjectStore("kv");
      if (version >= 3) d.createObjectStore("cvQueue", { keyPath: "id" });
      if (version >= 5) {
        d.createObjectStore("cvTexts", { keyPath: "personKey" });
        d.createObjectStore("tasks", { keyPath: "id" });
      }
      if (version >= 7) {
        d.createObjectStore("interviews", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        d.createObjectStore("sourceCosts", { keyPath: "id" });
      }
    },
  });
  await db.put("kv", dataset().settings, "settings");
  await db.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
  // vị trí chưa có ngày mở đợt (v1) và 9 mẫu tin mặc định cũ (chưa có "Xin đồng ý…")
  await db.put("jobs", job("VT001", { openedAt: version === 1 ? "" : "2026-11-01" }));
  for (const t of defaultTemplates().filter((x) => !x.name.startsWith("Xin đồng ý"))) await db.put("templates", t);
  const base: Record<string, unknown> = { ...candidate("c1", { fullName: "An", phone: "0912 345 678", jobId: "VT001", offerSalary: "15tr", interviewDate: "2026-12-05", interviewTime: "14:00" }) };
  if (version < 7) {
    delete base.expectedSalaryValue;
    delete base.offerSalaryValue;
  } else {
    base.offerSalaryValue = 15_000_000;
  }
  if (version < 4) delete base.personKey;
  else base.personKey = "p:0912345678";
  await db.put("candidates", base);
  if (version >= 7) {
    await db.put("interviews", { id: "pv-c1-1", candidateId: "c1", round: 1, kind: "HR", date: "2026-12-05", time: "14:00", durationMin: 60, place: "", interviewers: [], status: "Đã hẹn", scores: [], overall: null, recommendation: "", comment: "", sequence: 0, hidden: false, updatedAt: "2026-12-05 08:00:00" });
  }
  db.close();
}

describe(`nâng cấp lên phiên bản ${DB_VERSION}`, () => {
  it.each([1, 3, 5, 7] as const)("từ v%d: cùng một kết quả cuối", async (version) => {
    const userId = crypto.randomUUID();
    await legacy(userId, version);
    const store = await createLocalStore({ userId });
    opened.push(store);

    const c = (await store.get("candidates", "c1"))!;
    expect(c).toMatchObject({ fullName: "An", personKey: "p:0912345678", offerSalaryValue: 15_000_000 });
    expect(await store.list("interviews")).toMatchObject([{ id: "pv-c1-1", round: 1, date: "2026-12-05", time: "14:00" }]);
    const templates = await store.list("templates");
    expect(templates).toHaveLength(11);
    expect(templates.filter((t) => t.name.startsWith("Xin đồng ý")).map((t) => t.channel).sort()).toEqual(["Email", "Zalo"]);
    expect((await store.list("jobs"))[0].openedAt).not.toBe("");
    // các kho mới dùng được ngay
    await store.upsert("tasks", { title: "x" });
    await store.upsert("sourceCosts", { source: "TopCV", month: "2026-12", amount: 1 });
    await store.cvTexts.put({ personKey: "p:1", text: "t", fileName: "f", savedAt: "2026-12-09 08:00:00" });
    // và có đúng phiên bản mới nhất
    store.close();
    const check = await openDB(`tvn-recruiter-${userId}`);
    raw.push(check as unknown as IDBPDatabase);
    expect(check.version).toBe(DB_VERSION);
    expect([...check.objectStoreNames].sort()).toEqual(["activities", "candidates", "cvQueue", "cvTexts", "interviews", "jobs", "kv", "sourceCosts", "tasks", "templates"]);
  });

  it("CSDL mới tinh đi thẳng tới bản mới nhất, có đủ mẫu mặc định", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    opened.push(store);
    expect(await store.list("templates")).toHaveLength(11);
  });
});

describe("nhường nâng cấp cho tab khác", () => {
  it("tab cũ (đã có xử lý blocking) tự đóng kết nối nên tab mới mở được; xử lý đăng ký được gọi trước khi đóng", async () => {
    const userId = crypto.randomUUID();
    const oldTab = await createLocalStore({ userId });
    opened.push(oldTab);
    const order: string[] = [];
    oldTab.onBlocking(async () => {
      order.push("lưu lần cuối");
      await oldTab.exportAll(); // kết nối còn mở trong lúc xử lý
      order.push("xong");
    });
    const onBlocked = vi.fn();
    const newTab = await createLocalStore({ userId, version: DB_VERSION + 1, onBlocked });
    opened.push(newTab);

    expect(order).toEqual(["lưu lần cuối", "xong"]);
    expect(await newTab.list("jobs")).toHaveLength(1); // tab mới dùng được
    await expect(oldTab.exportAll()).rejects.toThrow(); // tab cũ đã đóng kết nối
  });

  it("nếu xử lý của tab cũ treo, vẫn đóng kết nối sau thời gian chờ để tab mới không bị treo", async () => {
    const userId = crypto.randomUUID();
    const oldTab = await createLocalStore({ userId });
    opened.push(oldTab);
    oldTab.onBlocking(() => new Promise(() => {})); // không bao giờ xong
    const newTab = await createLocalStore({ userId, version: DB_VERSION + 1 });
    opened.push(newTab);
    expect(await newTab.list("jobs")).toHaveLength(1);
  }, 15_000);

  it("tab còn giữ kết nối mà không nhường (bản rất cũ): tab mới báo 'đang chờ' rồi tự tiếp tục khi tab đó đóng", async () => {
    const userId = crypto.randomUUID();
    await legacy(userId, 7);
    const holder = await openDB(`tvn-recruiter-${userId}`, 7); // giống bản cũ: không có xử lý blocking
    const onBlocked = vi.fn();
    let done = false;
    const pending = createLocalStore({ userId, onBlocked }).then((s) => ((done = true), opened.push(s), s));
    await vi.waitFor(() => expect(onBlocked).toHaveBeenCalled());
    expect(done).toBe(false); // chưa mở được: đang chờ
    holder.close();
    const store = await pending;
    expect(await store.list("templates")).toHaveLength(11);
    expect(done).toBe(true);
  });
});
