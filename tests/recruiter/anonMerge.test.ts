/**
 * Ẩn danh hóa phải "dính": gộp với bản sửa MỚI HƠN từ máy khác, file liên kết, file sao lưu có nội dung CV,
 * hoặc nhập "Thay thế" bằng file cũ đều không được đưa dữ liệu cá nhân trở lại.
 */
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { syncWithFile, type LinkedFile } from "../../src/lib/recruiter/fileLink";
import { mergeDatasets } from "../../src/lib/recruiter/merge";
import { cvTextsToImport } from "../../src/lib/recruiter/privacy";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore } from "../../src/lib/recruiter/store/RecruiterStore";
import type { Dataset } from "../../src/lib/recruiter/types";

const NAME = "Nguyễn Văn Bí Mật";
const PHONE = "0912345678";
const EMAIL = "x@y.vn";

let clock = new Date(2026, 11, 9, 8, 0, 0);
const tick = (n = 1) => (clock = new Date(clock.getTime() + n * 60_000));
const opened: RecruiterStore[] = [];
const open = async (userId: string) => {
  const s = await createLocalStore({ userId, now: () => clock });
  opened.push(s);
  return s;
};
afterEach(() => opened.splice(0).forEach((s) => s.close()));

/** Máy A có người này; "machineB" là bản chụp trước khi ẩn danh. */
async function scenario(userId: string) {
  const a = await open(userId);
  const job = (await a.list("jobs"))[0];
  const c = await a.upsert("candidates", { fullName: NAME, phone: PHONE, email: EMAIL, jobId: job.id, source: "TopCV", note: "ghi chú riêng", cvLink: "https://drive.example/cv" });
  await a.upsert("interviews", { candidateId: c.id, date: "2026-12-10", time: "09:00", status: "Đã PV", comment: `${NAME} trả lời tốt`, scores: [{ criterion: "Giao tiếp", score: 4, note: `${NAME} nói rõ` }] });
  await a.upsert("tasks", { candidateId: c.id, title: `Gọi lại ${NAME}`, dueDate: "2026-12-12" });
  await a.cvTexts.put({ personKey: c.personKey, text: `CV của ${NAME}`, fileName: "cv.pdf", savedAt: "2026-12-09 08:00:00" });
  const machineB = await a.exportAll();
  tick();
  await a.anonymizePerson(c.personKey, "requested");
  tick(2);
  return { a, c, machineB };
}

/** Máy B sửa hồ sơ SAU khi A ẩn danh (dấu thời gian mới hơn). */
const editedByB = (b: Dataset, id: string): Dataset => ({
  ...b,
  candidates: b.candidates.map((x) => (x.id === id ? { ...x, note: "gọi lại", status: "Đã liên hệ" as const, updatedAt: "2026-12-09 08:10:00" } : x)),
  interviews: b.interviews.map((i) => ({ ...i, comment: `${NAME} bổ sung`, updatedAt: "2026-12-09 08:10:00" })),
  tasks: b.tasks.map((t) => ({ ...t, title: `Gọi lại ${NAME} lần 2`, updatedAt: "2026-12-09 08:10:00" })),
});

const noPii = (d: unknown) => {
  const dump = JSON.stringify(d);
  for (const s of [NAME, "Bí Mật", PHONE, EMAIL, "drive.example", "ghi chú riêng"]) expect(dump, `còn lộ: ${s}`).not.toContain(s);
};

describe("gộp với bản sửa mới hơn", () => {
  it("hồ sơ đã ẩn danh vẫn ẩn danh khi gộp với bản sửa mới hơn của đồng nghiệp", async () => {
    const { a, c, machineB } = await scenario("u-anon-merge");
    await a.importAll(editedByB(machineB, c.id), "merge");
    const r = (await a.exportAll()).candidates.find((x) => x.id === c.id)!;
    expect(r.anonymizedAt).not.toBe("");
    expect(r.fullName).not.toContain("Bí Mật");
    expect(r.phone).toBe("");
    expect(r.email).toBe("");
    expect(r.note).toBe(""); // ghi chú tự do của bản mới cũng không được mang PII vào
    expect(r.personKey).toMatch(/^i:anon-/);
    // thay đổi không phải thông tin cá nhân của bản mới hơn được giữ
    expect(r.status).toBe("Đã liên hệ");
    noPii(await a.exportAll());
  });

  it("phỏng vấn, việc cần làm và nhật ký của người đã ẩn danh cũng không bị bản mới hơn mang PII vào", async () => {
    const { a, c, machineB } = await scenario("u-anon-children");
    await a.importAll({ ...editedByB(machineB, c.id), activities: [...machineB.activities, { ...machineB.activities[0], id: "late", content: `Gọi ${NAME}`, at: "2026-12-09 08:20:00" }] }, "merge");
    const data = await a.exportAll();
    noPii(data);
    expect(data.interviews[0]).toMatchObject({ comment: "", scores: [{ criterion: "Giao tiếp", score: 4, note: "" }] });
    expect(data.tasks[0].title).toBe("Việc của hồ sơ ẩn danh");
    expect(data.activities.filter((x) => x.candidateId === c.id).every((x) => x.redacted || x.content.startsWith("Ẩn danh hóa hồ sơ"))).toBe(true);
  });

  it.each([
    ["base = file cũ, local = máy đã ẩn danh", true],
    ["base = máy đã ẩn danh, local = file cũ", false],
  ])("hàm gộp thuần, đúng ở cả hai thứ tự đối số: %s", async (_name, fileIsBase) => {
    const { a, c, machineB } = await scenario("u-anon-order");
    const anonymized = await a.exportAll();
    const file = editedByB(machineB, c.id);
    const merged = fileIsBase ? mergeDatasets(file, anonymized) : mergeDatasets(anonymized, file);
    noPii(merged);
    expect(merged.candidates.find((x) => x.id === c.id)!.anonymizedAt).not.toBe("");
    // người khác không ảnh hưởng, và gộp hai lần cho cùng kết quả
    expect(mergeDatasets(merged, merged)).toEqual(merged);
  });
});

describe("file liên kết", () => {
  it("đồng bộ với file do máy khác sửa sau khi ẩn danh vẫn không đưa dữ liệu cá nhân trở lại", async () => {
    const { a, c, machineB } = await scenario("u-anon-link");
    const bytes = await datasetToXlsx(editedByB(machineB, c.id));
    let written: ArrayBuffer | null = null;
    const file: LinkedFile = {
      name: "tuyendung.xlsx",
      getFile: async () => ({ size: bytes.byteLength, arrayBuffer: async () => bytes }),
      createWritable: async () => ({ write: async (d) => void (written = d), close: async () => {} }),
    };
    await syncWithFile(a, file);
    noPii(await a.exportAll());
    // và file vừa được ghi ra cũng không còn dữ liệu cá nhân
    noPii((await xlsxToDataset(written!)).data);
  });
});

describe("nội dung CV trong file sao lưu", () => {
  it("không nhập lại nội dung CV của người đã ẩn danh (cả khi file có sheet NoiDungCV)", async () => {
    const { a, c, machineB } = await scenario("u-anon-cv");
    const key = machineB.candidates.find((x) => x.id === c.id)!.personKey;
    const incoming = { data: machineB, cvTexts: [{ personKey: key, text: `CV của ${NAME}`, fileName: "cv.pdf", savedAt: "2026-12-09 08:00:00" }, { personKey: "p:khac", text: "CV người khác", fileName: "k.pdf", savedAt: "2026-12-09 08:00:00" }] };
    const allowed = cvTextsToImport(incoming.cvTexts, incoming.data.candidates, (await a.exportAll()).candidates);
    expect(allowed.map((x) => x.personKey)).toEqual(["p:khac"]);
    expect(await a.cvTexts.get(key)).toBeUndefined(); // máy A đã xóa khi ẩn danh
  });
});

describe('nhập chế độ "Thay thế" bằng file cũ có dữ liệu của người đã ẩn danh', () => {
  it("mặc định giữ ẩn danh", async () => {
    const { a, c, machineB } = await scenario("u-anon-replace");
    await a.importAll(machineB, "replace");
    noPii(await a.exportAll());
    expect((await a.get("candidates", c.id))!.anonymizedAt).not.toBe("");
  });

  it("chỉ khi người dùng chọn rõ mới khôi phục", async () => {
    const { a, c, machineB } = await scenario("u-anon-restore");
    await a.importAll(machineB, "replace", { restoreAnonymized: true });
    expect((await a.get("candidates", c.id))!).toMatchObject({ fullName: NAME, phone: PHONE });
  });
});
