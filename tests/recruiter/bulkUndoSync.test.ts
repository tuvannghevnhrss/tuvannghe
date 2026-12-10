/**
 * Hoàn tác thao tác hàng loạt phải còn đúng sau khi đồng bộ với file liên kết.
 * File đã tự lưu (sau ~2,5 giây) trước khi bấm Hoàn tác (cửa sổ 10 giây) vẫn chứa các dòng nhật ký của thao tác;
 * lần đồng bộ kế tiếp không được đưa chúng trở lại.
 */
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { compareActivities } from "../../src/lib/recruiter/candidates";
import { mergeDatasets } from "../../src/lib/recruiter/merge";
import { buildCohort, computeReport } from "../../src/lib/recruiter/report";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import { dataset, moved } from "./fixtures";

let clock = new Date(2026, 11, 9, 8, 0, 0);
const tick = () => (clock = new Date(clock.getTime() + 60_000));
const opened: RecruiterStore[] = [];
const open = async (userId: string) => {
  const s = await createLocalStore({ userId, now: () => clock });
  opened.push(s);
  return s;
};
afterEach(() => opened.splice(0).forEach((s) => s.close()));

async function setup(userId: string) {
  const store = await open(userId);
  await store.saveSettings({ currentUserName: "Lan" });
  const job = (await store.list("jobs"))[0];
  const c = await store.upsert("candidates", { fullName: "A", jobId: job.id, source: "TopCV", owner: "Lan", receivedDate: "2026-12-01" });
  tick();
  return { store, c };
}

describe("hoàn tác hàng loạt rồi đồng bộ với file liên kết", () => {
  it("đổi trạng thái: hồ sơ, lịch sử và báo cáo đều trở lại như cũ", async () => {
    const { store, c } = await setup("u-undo-sync");
    const { undo } = await store.bulkUpdate([c.id], { status: "Đã nhận việc", note: "chọn nhầm" });
    const fileAfterAutoSave = await store.exportAll(); // file liên kết đã tự lưu
    tick();
    await store.undoBulk(undo);
    tick();
    await store.importAll(fileAfterAutoSave, "merge"); // lần đồng bộ kế tiếp
    const data = await store.exportAll();
    const row = buildCohort(data, {}).find((r) => r.c.id === c.id)!;
    expect(data.candidates.find((x) => x.id === c.id)!.status).toBe("Mới");
    expect(row.reach).toBe(0);
    expect(computeReport(data, {}, "2026-12-09").hired).toBe(0);
  });

  it("gửi tin nhóm: dòng 'Gửi tin' đã hoàn tác không tính vào cột Tin đã gửi", async () => {
    const { store, c } = await setup("u-undo-msg");
    const { undo } = await store.bulkUpdate([c.id], { messages: { [c.id]: "Tin mời" }, status: "Đã liên hệ" });
    const file = await store.exportAll();
    tick();
    await store.undoBulk(undo);
    tick();
    await store.importAll(file, "merge");
    const data = await store.exportAll();
    const sent = computeReport(data, {}, "2026-12-09").staff.find((s) => s.name === "Lan")?.messages ?? 0;
    expect(sent).toBe(0);
    expect(data.candidates.find((x) => x.id === c.id)!.status).toBe("Mới");
  });

  it("đổi người phụ trách: dòng 'Sửa: Phụ trách' đã hoàn tác không còn hiệu lực", async () => {
    const { store, c } = await setup("u-undo-owner");
    const { undo } = await store.bulkUpdate([c.id], { owner: "Minh" });
    const file = await store.exportAll();
    tick();
    await store.undoBulk(undo);
    tick();
    await store.importAll(file, "merge");
    const data = await store.exportAll();
    expect(data.candidates.find((x) => x.id === c.id)!.owner).toBe("Lan");
    expect(data.activities.filter((a) => a.candidateId === c.id && a.content === "Sửa: Phụ trách" && !a.voided)).toHaveLength(0);
  });

  it("hoàn tác ghi lại một dòng nhật ký mới, không xóa dòng cũ; các dòng cũ đánh dấu đã hoàn tác", async () => {
    const { store, c } = await setup("u-undo-log");
    const { undo } = await store.bulkUpdate([c.id], { status: "Loại", note: "nhầm" });
    tick();
    await store.undoBulk(undo);
    const logs = (await store.listActivities(c.id)).filter((a) => a.type !== "created");
    const statusLine = logs.find((a) => a.type === "status")!;
    expect(statusLine).toMatchObject({ toStatus: "Loại", voided: true });
    expect(statusLine.voidedAt).not.toBe("");
    const note = logs.find((a) => a.content === "Hoàn tác thao tác hàng loạt")!;
    expect(note).toMatchObject({ type: "update", toStatus: "", voided: false });
  });

  it("hoàn tác hai lần không làm hỏng dữ liệu", async () => {
    const { store, c } = await setup("u-undo-twice");
    const { undo } = await store.bulkUpdate([c.id], { status: "Loại", note: "nhầm" });
    await store.undoBulk(undo);
    await store.undoBulk(undo);
    expect((await store.get("candidates", c.id))!.status).toBe("Mới");
    expect((await store.listActivities(c.id)).filter((a) => a.content === "Hoàn tác thao tác hàng loạt")).toHaveLength(1);
  });
});

describe("gộp nhật ký: bản đã hoàn tác thắng ở cả hai thứ tự", () => {
  it.each([
    ["file chưa hoàn tác, máy đã hoàn tác", false],
    ["file đã hoàn tác, máy chưa", true],
  ])("%s", (_name, baseVoided) => {
    const live = moved("c", "Đã nhận việc", "2026-12-05", { id: "x1" });
    const voided = { ...live, voided: true, voidedAt: "2026-12-05 10:00:00" };
    const base = dataset({ activities: [baseVoided ? voided : live] });
    const local = dataset({ activities: [baseVoided ? live : voided] });
    for (const [a, b] of [[base, local], [local, base]] as const) {
      const merged = mergeDatasets(a, b).activities.find((x) => x.id === "x1")!;
      expect(merged.voided).toBe(true);
      expect(merged.voidedAt).toBe("2026-12-05 10:00:00");
    }
  });

  it("dòng nhật ký không đánh dấu thì giữ nguyên thứ tự và nội dung", () => {
    const a = moved("c", "Đạt sàng lọc", "2026-12-01", { id: "a1" });
    const b = moved("c", "Đã PV", "2026-12-04", { id: "a2" });
    const merged = mergeDatasets(dataset({ activities: [a] }), dataset({ activities: [b] })).activities;
    expect(merged.map((x) => x.id)).toEqual(["a1", "a2"]);
    expect([...merged].sort(compareActivities)).toEqual(merged);
  });
});
