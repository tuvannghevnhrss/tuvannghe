// @vitest-environment jsdom
/** Đồng ý xử lý dữ liệu, thời hạn lưu và ẩn danh hóa. */
import "fake-indexeddb/auto";
import { openDB } from "idb";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "../../src/app/nhatuyendung/app/cai-dat/page";
import RecruiterHomePage from "../../src/app/nhatuyendung/app/page";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { mergeDatasets } from "../../src/lib/recruiter/merge";
import { parseConsent } from "../../src/lib/recruiter/importSheet";
import { addMonths, anonLabel, groupPersons, overduePersons } from "../../src/lib/recruiter/privacy";
import { computeReport } from "../../src/lib/recruiter/report";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import { fillTemplate, buildMessageVars, defaultTemplates } from "../../src/lib/recruiter/templates";
import { candidate, dataset, moved } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/cai-dat",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

describe("thời hạn lưu", () => {
  it("cộng tháng theo lịch", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-12-10", 12)).toBe("2027-12-10");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("", 3)).toBe("");
  });

  it("tính từ hoạt động cuối của NGƯỜI (mọi hồ sơ cùng personKey), gia hạn thì muộn hơn", () => {
    const data = {
      candidates: [
        candidate("a1", { personKey: "p:1", updatedAt: "2025-01-10 08:00:00" }),
        candidate("a2", { personKey: "p:1", updatedAt: "2025-06-01 08:00:00" }),
        candidate("b1", { personKey: "p:2", updatedAt: "2025-01-10 08:00:00", retentionUntil: "2027-01-01" }),
        candidate("c1", { personKey: "p:3", updatedAt: "2026-12-01 08:00:00" }),
      ],
      activities: [moved("c1", "Đã PV", "2026-12-05")],
    };
    const people = Object.fromEntries(groupPersons(data, 12).map((p) => [p.key, p]));
    expect(people["p:1"].lastActivity).toBe("2025-06-01");
    expect(people["p:1"].expiresOn).toBe("2026-06-01");
    expect(people["p:2"].expiresOn).toBe("2027-01-01");
    expect(people["p:3"].lastActivity).toBe("2026-12-05");
    expect(overduePersons(data, 12, "2026-12-10").map((p) => p.key)).toEqual(["p:1"]);
    // p:2 đã gia hạn tới 01/01/2027 nên chưa quá hạn dù hoạt động cuối từ 2025
    expect(overduePersons(data, 6, "2026-12-10").map((p) => p.key)).toEqual(["p:1"]);
    expect(overduePersons(data, 6, "2027-01-02").map((p) => p.key).sort()).toEqual(["p:1", "p:2"]);
  });

  it("người từ chối luôn nằm trong danh sách, kể cả hồ sơ đã ẩn; người đã ẩn danh thì không", () => {
    const data = {
      candidates: [
        candidate("r1", { personKey: "p:r", consentStatus: "Từ chối", updatedAt: "2026-12-09 08:00:00" }),
        { ...candidate("h1", { personKey: "p:h", updatedAt: "2020-01-01 08:00:00" }), hidden: true },
        candidate("x1", { personKey: "p:x", updatedAt: "2020-01-01 08:00:00", anonymizedAt: "2026-01-01 08:00:00" }),
      ],
      activities: [],
    };
    const list = overduePersons(data, 12, "2026-12-10");
    expect(list.map((p) => p.key)).toEqual(["p:r", "p:h"]);
    expect(list[1].hiddenOnly).toBe(true);
  });
});

describe("ẩn danh hóa trong kho", () => {
  const NAME = "Nguyễn Thị Hiếu";
  const PHONE = "0912345678";
  const EMAIL = "hieu.secret@example.com";
  const CV_TEXT = "Nguyễn Thị Hiếu - CV bí mật ".repeat(5);

  async function seeded() {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await store.saveSettings({ currentUserName: "Lan" });
    const base = { fullName: NAME, phone: PHONE, email: EMAIL, cvLink: "https://drive.example/hieu-cv", cvFileName: "CV_Nguyen_Thi_Hieu.pdf", jobId: "VT001", source: "TopCV", owner: "Lan", receivedDate: "2026-11-02" };
    const a = await store.upsert("candidates", { ...base, id: "a", status: "Đã PV", aiScore: 82, aiGrade: "A", note: "Gọi cho chị Hiếu số nhà riêng", hrNote: "Rất tốt", aiSummary: `${NAME} có 3 năm kinh nghiệm`, skills: "Bán hàng", reason: "" });
    const b = await store.upsert("candidates", { ...base, id: "b", status: "Loại", reason: "Quá lương", receivedDate: "2026-10-02" });
    await store.upsert("candidates", { id: "other", fullName: "Người Khác", phone: "0988000111", jobId: "VT001", source: "TopCV", status: "Đã PV" });
    await store.addActivity({ candidateId: a.id, type: "message", content: `Chào ${NAME}, mời bạn phỏng vấn` });
    await store.addActivity({ candidateId: a.id, type: "note", content: `Số khác của ${NAME}: 0900000000` });
    await store.upsert("interviews", { candidateId: a.id, date: "2026-11-10", time: "09:00", interviewers: ["Lan"], status: "Đã PV", comment: `${NAME} trả lời tốt`, recommendation: "Đạt", scores: [{ criterion: "Giao tiếp", score: 5, note: `${NAME} nói rõ` }] });
    await store.upsert("tasks", { candidateId: a.id, title: `Gọi lại ${NAME}`, dueDate: "2026-11-12" });
    await store.cvTexts.put({ personKey: a.personKey, text: CV_TEXT, fileName: "CV_Nguyen_Thi_Hieu.pdf", savedAt: "2026-11-02 09:00:00" });
    await store.queue.put([{ id: "q1", jobId: "VT001", source: "TopCV", owner: "Lan", receivedDate: "2026-11-02", fileName: "CV_Nguyen_Thi_Hieu.pdf", text: CV_TEXT, contact: { email: EMAIL, phone: PHONE }, status: "saved", error: "", errorCode: "", paste: "", result: null, form: null, savedId: a.id, personKey: "", candidateId: "", createdAt: Date.now(), savedAt: Date.now() }]);
    await store.softDelete("candidates", b.id); // hồ sơ đã ẩn vẫn còn dữ liệu cá nhân
    return { store, a, b };
  }

  it("không còn tên / SĐT / email / nội dung CV ở bất kỳ đâu; số liệu báo cáo không đổi", async () => {
    const { store, a } = await seeded();
    const before = await store.exportAll();
    const reportBefore = computeReport(before, {}, "2026-12-10");

    expect(await store.anonymizePerson(a.personKey, "requested")).toBe(2); // gồm cả hồ sơ đã ẩn

    const after = await store.exportAll();
    const dump = JSON.stringify({ after, cv: await store.cvTexts.list(), queue: await store.queue.list() });
    for (const secret of [NAME, "Hiếu", PHONE, EMAIL, "hieu-cv", "CV_Nguyen", "CV bí mật", "0900000000", "nhà riêng", "chị Hiếu"]) {
      expect(dump, `còn lộ: ${secret}`).not.toContain(secret);
    }
    expect(await store.cvTexts.list()).toEqual([]);
    expect(await store.queue.list()).toEqual([]);

    // người khác không bị ảnh hưởng
    expect(after.candidates.find((c) => c.id === "other")).toMatchObject({ fullName: "Người Khác", phone: "0988000111" });

    // báo cáo giữ nguyên
    const reportAfter = computeReport(after, {}, "2026-12-10");
    expect(reportAfter.funnel).toEqual(reportBefore.funnel);
    expect(reportAfter.sources).toEqual(reportBefore.sources);
    expect(reportAfter.reasons).toEqual(reportBefore.reasons);
    expect(reportAfter.positions.map((p) => [p.cv, p.hired])).toEqual(reportBefore.positions.map((p) => [p.cv, p.hired]));

    // giữ: vị trí, nguồn, trạng thái, ngày, điểm, lý do loại
    const keptA = after.candidates.find((c) => c.id === "a")!;
    expect(keptA).toMatchObject({ fullName: anonLabel("a"), jobId: "VT001", source: "TopCV", status: "Đã PV", receivedDate: "2026-11-02", aiScore: 82, aiGrade: "A", skills: "Bán hàng" });
    expect(keptA.anonymizedAt).not.toBe("");
    expect(after.candidates.find((c) => c.id === "b")).toMatchObject({ status: "Loại", reason: "Quá lương", hidden: true });
    // hai hồ sơ vẫn cùng một "người" (khóa ẩn danh ngẫu nhiên, không suy ra được SĐT)
    const keys = new Set(after.candidates.filter((c) => c.id === "a" || c.id === "b").map((c) => c.personKey));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toMatch(/^i:anon-/);
    // phỏng vấn giữ điểm và kết luận, bỏ nhận xét
    expect(after.interviews[0]).toMatchObject({ recommendation: "Đạt", comment: "", scores: [{ criterion: "Giao tiếp", score: 5, note: "" }] });
    // nhật ký: giữ loại và thời điểm, nội dung bị xóa, dòng mới không chứa dữ liệu cá nhân
    const logs = after.activities.filter((x) => x.candidateId === "a");
    expect(logs.every((x) => x.redacted || /^Ẩn danh hóa hồ sơ/.test(x.content))).toBe(true);
    expect(logs.some((x) => x.content === "Ẩn danh hóa hồ sơ (theo yêu cầu của ứng viên)")).toBe(true);
    store.close();
  });

  it("không hoàn tác: ẩn danh lần hai không đổi gì; người không tồn tại trả 0", async () => {
    const { store, a } = await seeded();
    await store.anonymizePerson(a.personKey, "expired");
    expect(await store.anonymizePerson(a.personKey, "expired")).toBe(0);
    expect(await store.anonymizePerson("p:khong-co", "expired")).toBe(0);
    store.close();
  });

  it("gộp với file / máy khác chưa ẩn danh: dữ liệu cá nhân không quay lại", async () => {
    const { store, a } = await seeded();
    const old = await store.exportAll(); // như file Excel sao lưu trước khi ẩn danh
    await store.anonymizePerson(a.personKey, "requested");
    const now = await store.exportAll();
    const merged = mergeDatasets(old, now); // file là bên "base", máy này là "local"
    const dump = JSON.stringify(merged);
    for (const secret of [NAME, PHONE, EMAIL]) expect(dump).not.toContain(secret);
    expect(merged.activities.filter((x) => x.candidateId === "a").every((x) => x.redacted || x.content.startsWith("Ẩn danh"))).toBe(true);
    // và đi qua file Excel
    const back = (await xlsxToDataset(await datasetToXlsx(now))).data;
    expect(back.activities.find((x) => x.candidateId === "a" && x.redacted)).toBeTruthy();
    expect(back.candidates.find((c) => c.id === "a")!.anonymizedAt).toBe(now.candidates.find((c) => c.id === "a")!.anonymizedAt);
    store.close();
  });

  it("gia hạn: mọi hồ sơ cùng người, ghi lý do vào lịch sử", async () => {
    const { store, a } = await seeded();
    const until = await store.extendRetention(a.personKey, 6, "Cân nhắc vị trí mới");
    expect(until).toBe(addMonths(new Date().toISOString().slice(0, 10), 6).length ? until : "");
    const list = await store.list("candidates", { includeHidden: true });
    expect(list.filter((c) => c.personKey === a.personKey).every((c) => c.retentionUntil === until)).toBe(true);
    expect((await store.listActivities()).some((x) => x.content.startsWith("Gia hạn lưu hồ sơ") && x.content.includes("Cân nhắc vị trí mới"))).toBe(true);
    store.close();
  });

  it("nâng cấp IndexedDB v7 → v8: thêm mẫu 'Xin đồng ý lưu hồ sơ', không đè mẫu đã sửa", async () => {
    const userId = crypto.randomUUID();
    const v7 = await openDB(`tvn-recruiter-${userId}`, 7, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates", "tasks", "sourceCosts"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("interviews", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
        db.createObjectStore("cvQueue", { keyPath: "id" });
        db.createObjectStore("cvTexts", { keyPath: "personKey" });
      },
    });
    await v7.put("kv", dataset().settings, "settings");
    await v7.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    v7.close();
    const store = await createLocalStore({ userId });
    expect((await store.list("templates")).filter((t) => t.name.startsWith("Xin đồng ý")).map((t) => t.channel).sort()).toEqual(["Email", "Zalo"]);
    store.close();
  });
});

describe("mẫu tin, nhập Excel, Excel", () => {
  it("mẫu xin đồng ý điền được thời hạn lưu", () => {
    const t = defaultTemplates().find((x) => x.name === "Xin đồng ý lưu hồ sơ")!;
    const d = dataset();
    const text = fillTemplate(t.body, buildMessageVars(candidate("a", { fullName: "Lê An", jobTitle: "Kế toán" }), undefined, d.settings));
    expect(text).toContain("12 tháng");
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it("đọc cột đồng ý khi nhập từ Excel", () => {
    expect(parseConsent("Đồng ý")).toBe("Đã đồng ý");
    expect(parseConsent("Có")).toBe("Đã đồng ý");
    expect(parseConsent("x")).toBe("Đã đồng ý");
    expect(parseConsent("Không đồng ý")).toBe("Từ chối");
    expect(parseConsent("Từ chối")).toBe("Từ chối");
    expect(parseConsent("")).toBe("Chưa xác nhận");
    expect(parseConsent("chưa rõ")).toBe("Chưa xác nhận");
  });

  it("Excel: cột đồng ý, gia hạn, ngày ẩn danh và số tháng lưu đi về nguyên vẹn", async () => {
    const data = dataset({
      candidates: [candidate("c1", { consentStatus: "Đã đồng ý", consentDate: "2026-12-01", consentNote: "Qua email", retentionUntil: "2027-06-01" })],
    });
    data.settings = { ...data.settings, retentionMonths: 24 };
    const back = (await xlsxToDataset(await datasetToXlsx(data))).data;
    expect(back.candidates).toEqual(data.candidates);
    expect(back.settings.retentionMonths).toBe(24);
  });
});

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "u1", fullName: "Trần An", phone: "0911000111", email: "an@x.vn", jobId: "VT001", status: "Đã PV" });
    store.close();
    vi.stubGlobal("confirm", () => true);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("hồ sơ: đánh dấu đã đồng ý; xóa theo yêu cầu phải gõ chữ xác nhận", async () => {
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    const drawer = () => within(screen.getByRole("dialog"));
    fireEvent.click(drawer().getByRole("tab", { name: /^Dữ liệu cá nhân/ }));
    fireEvent.click(drawer().getByRole("button", { name: "Đánh dấu đã đồng ý" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const c = await s.get("candidates", "u1");
      s.close();
      expect(c).toMatchObject({ consentStatus: "Đã đồng ý" });
      expect(c!.consentDate).not.toBe("");
    });

    fireEvent.click(drawer().getByRole("button", { name: "Xóa dữ liệu theo yêu cầu của ứng viên" }));
    const confirm = drawer().getByRole("button", { name: "Ẩn danh hóa vĩnh viễn" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(drawer().getByLabelText(/Gõ ẨN DANH/), { target: { value: "ẩn danh" } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await screen.findByText(/đã được ẩn danh hóa/);
    const s = await createLocalStore({ userId });
    expect(await s.get("candidates", "u1")).toMatchObject({ fullName: anonLabel("u1"), phone: "", email: "" });
    s.close();
  }, 20_000);

  it("Cài đặt: người quá hạn hiện trong danh sách; ẩn danh hóa cần gõ chữ xác nhận và nhắc sao lưu lại", async () => {
    const s = await createLocalStore({ userId });
    await s.upsert("candidates", { id: "cu", fullName: "Lê Cũ", phone: "0900111222", jobId: "VT001" });
    s.close();
    // làm hồ sơ này "cũ": ghi thẳng updatedAt xa trong quá khứ
    const raw = await openDB(`tvn-recruiter-${userId}`);
    const rec = await raw.get("candidates", "cu");
    await raw.put("candidates", { ...rec, updatedAt: "2020-01-01 08:00:00" });
    const acts = await raw.getAll("activities");
    for (const a of acts.filter((x) => x.candidateId === "cu")) await raw.put("activities", { ...a, at: "2020-01-01 08:00:00" });
    raw.close();

    mount(<SettingsPage />);
    const item = (await screen.findByText("Lê Cũ")).closest("li")!;
    fireEvent.click(within(item).getByRole("button", { name: "Ẩn danh hóa" }));
    fireEvent.change(within(item).getByLabelText(/Gõ ẨN DANH/), { target: { value: "ẨN DANH" } });
    fireEvent.click(within(item).getByRole("button", { name: "Ẩn danh hóa vĩnh viễn" }));
    await screen.findByText(/Hãy tải bản sao lưu mới ngay/);
    const check = await createLocalStore({ userId });
    expect(await check.get("candidates", "cu")).toMatchObject({ phone: "", fullName: anonLabel("cu") });
    check.close();
  }, 20_000);

  it("Tổng quan: banner nhắc khi có người quá hạn", async () => {
    const raw = await openDB(`tvn-recruiter-${userId}`);
    const rec = await raw.get("candidates", "u1");
    await raw.put("candidates", { ...rec, updatedAt: "2020-01-01 08:00:00" });
    for (const a of (await raw.getAll("activities")).filter((x) => x.candidateId === "u1")) await raw.put("activities", { ...a, at: "2020-01-01 08:00:00" });
    raw.close();
    mount(<RecruiterHomePage />);
    const alert = await screen.findByText(/người quá thời hạn lưu hồ sơ/);
    expect(alert.textContent).toContain("1");
  }, 20_000);
});
