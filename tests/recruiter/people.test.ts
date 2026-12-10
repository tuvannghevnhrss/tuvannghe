import "fake-indexeddb/auto";
import { openDB } from "idb";
import { afterEach, describe, expect, it } from "vitest";
import {
  applicationDraft,
  buildPeople,
  DEFAULT_PEOPLE_FILTER,
  filterPeople,
  personKeyOf,
  POOL_SOURCE,
  samePerson,
  withPersonKeys,
} from "../../src/lib/recruiter/people";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import { candidate, dataset, job, moved } from "./fixtures";

const keyed = (id: string, patch: Parameters<typeof candidate>[1] = {}) => {
  const c = candidate(id, patch);
  return { ...c, personKey: personKeyOf(c) };
};

describe("personKeyOf", () => {
  it("cùng SĐT dù viết khác nhau hoặc mất số 0 đầu", () => {
    const a = personKeyOf({ phone: "0912 345 678", email: "", id: "1" });
    expect(personKeyOf({ phone: "+84912345678", email: "", id: "2" })).toBe(a);
    expect(personKeyOf({ phone: "912345678", email: "", id: "3" })).toBe(a);
  });
  it("không có SĐT thì dùng email, không có cả hai thì dùng id (không gộp nhầm người)", () => {
    expect(personKeyOf({ phone: "", email: " A@B.com ", id: "1" })).toBe(personKeyOf({ phone: "", email: "a@b.com", id: "2" }));
    expect(personKeyOf({ phone: "", email: "", id: "1" })).not.toBe(personKeyOf({ phone: "", email: "", id: "2" }));
    expect(samePerson({ phone: "", email: "" }, { phone: "", email: "" })).toBe(false);
  });
  it("withPersonKeys chỉ bù hồ sơ chưa có khóa", () => {
    const list = [{ ...candidate("1", { phone: "0911111111" }) }, keyed("2", { phone: "0922222222" })];
    const out = withPersonKeys(list);
    expect(out[0].personKey).toBe("p:0911111111");
    expect(out[1]).toBe(list[1]);
  });
});

describe("buildPeople / filterPeople", () => {
  const apps = [
    keyed("a1", { phone: "0911111111", status: "Loại", reason: "Thiếu kinh nghiệm", receivedDate: "2026-08-01", aiScore: 40, source: "TopCV" }),
    keyed("a2", { phone: "0911111111", status: "Lưu pool", receivedDate: "2026-10-01", aiScore: 70, source: "LinkedIn" }),
    keyed("b1", { phone: "0922222222", status: "Mới", receivedDate: "2026-11-01" }),
    { ...keyed("h1", { phone: "0933333333", status: "Loại" }), hidden: true },
  ];

  it("gộp nhiều hồ sơ thành một người, lấy trạng thái/điểm từ lần mới nhất và tốt nhất", () => {
    const people = buildPeople(apps, [moved("a1", "Loại", "2026-08-05")], new Set(["p:0911111111"]));
    expect(people).toHaveLength(2);
    const p = people.find((x) => x.key === "p:0911111111")!;
    expect(p.applications.map((c) => c.id)).toEqual(["a2", "a1"]);
    expect(p.lastStatus).toBe("Lưu pool");
    expect(p.bestScore).toBe(70);
    expect(p.sources.sort()).toEqual(["LinkedIn", "TopCV"]);
    expect(p.hasCv).toBe(true);
  });

  it("bộ lọc mặc định chỉ hiện người có thể mời lại; tìm theo SĐT bỏ qua định dạng", () => {
    const people = buildPeople(apps, []);
    expect(filterPeople(people, DEFAULT_PEOPLE_FILTER).map((p) => p.key)).toEqual(["p:0911111111"]);
    expect(filterPeople(people, { ...DEFAULT_PEOPLE_FILTER, statuses: [], query: "0922 222 222" }).map((p) => p.key)).toEqual(["p:0922222222"]);
  });

  it("applicationDraft sao chép thông tin cá nhân, đặt nguồn Kho ứng viên, bỏ điểm AI cũ", () => {
    const [p] = buildPeople(apps.slice(0, 2), []);
    const draft = applicationDraft(p, job("j9"), "Lan", "2026-12-10");
    expect(draft).toMatchObject({ phone: "0911111111", jobId: "j9", source: POOL_SOURCE, status: "Mới", receivedDate: "2026-12-10" });
    expect(draft.aiScore).toBeUndefined();
  });
});

describe("localStore: khóa người", () => {
  const opened: RecruiterStore[] = [];
  afterEach(() => opened.splice(0).forEach((s) => s.close()));
  const open = async (userId = crypto.randomUUID()) => {
    const s = await createLocalStore({ userId, now: () => new Date(2026, 11, 10, 8, 0, 0) });
    opened.push(s);
    return s;
  };

  it("nâng cấp IndexedDB v3 → v4: bù personKey cho hồ sơ cũ, giữ dữ liệu, thêm kho nội dung CV", async () => {
    const userId = crypto.randomUUID();
    const v3 = await openDB(`tvn-recruiter-${userId}`, 3, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
        db.createObjectStore("cvQueue", { keyPath: "id" });
      },
    });
    await v3.put("kv", dataset().settings, "settings");
    await v3.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    const old: Record<string, unknown> = { ...candidate("c1", { phone: "0911 111 111" }) };
    delete old.personKey;
    await v3.put("candidates", old);
    v3.close();

    const store = await open(userId);
    expect(await store.get("candidates", "c1")).toMatchObject({ fullName: "Ứng viên c1", personKey: "p:0911111111" });
    await store.cvTexts.put({ personKey: "p:0911111111", text: "CV", fileName: "a.pdf", savedAt: "2026-12-10 08:00:00" });
    expect(await store.cvTexts.list()).toHaveLength(1);
  });

  it("tạo hồ sơ tự đặt khóa; sửa SĐT đổi khóa của mọi hồ sơ cùng người và nội dung CV đi theo", async () => {
    const store = await open();
    await store.upsert("candidates", { id: "x1", fullName: "An", phone: "0911111111", receivedDate: "2026-11-01" });
    await store.upsert("candidates", { id: "x2", fullName: "An", phone: "0911111111", receivedDate: "2026-12-01" });
    await store.cvTexts.put({ personKey: "p:0911111111", text: "nội dung", fileName: "cv.pdf", savedAt: "2026-12-10 08:00:00" });
    expect((await store.get("candidates", "x1"))?.personKey).toBe("p:0911111111");

    await store.upsert("candidates", { id: "x1", phone: "0988888888" });
    expect((await store.get("candidates", "x1"))?.personKey).toBe("p:0988888888");
    expect((await store.get("candidates", "x2"))?.personKey).toBe("p:0988888888");
    expect(await store.cvTexts.get("p:0911111111")).toBeUndefined();
    expect(await store.cvTexts.get("p:0988888888")).toMatchObject({ text: "nội dung" });
  });

  it("createdContent thay nội dung dòng nhật ký Tạo hồ sơ", async () => {
    const store = await open();
    const c = await store.upsert("candidates", { id: "y1", fullName: "Bình", phone: "0977777777" }, { createdContent: "Tạo từ kho ứng viên" });
    expect((await store.listActivities(c.id))[0].content).toBe("Tạo từ kho ứng viên");
  });
});

describe("tìm trong kho theo kỹ năng", () => {
  it("tìm 'excel' ra người có kỹ năng đó, kể cả khi người đó đang ở trạng thái Lưu pool", () => {
    const people = buildPeople(
      [keyed("a", { phone: "0911000001", status: "Lưu pool", skills: "Excel, kế toán thuế" }), keyed("b", { phone: "0911000002", status: "Lưu pool", skills: "Bán hàng B2B" })],
      [],
    );
    expect(filterPeople(people, { ...DEFAULT_PEOPLE_FILTER, query: "excel" }).map((p) => p.applications[0].id)).toEqual(["a"]);
  });
});
