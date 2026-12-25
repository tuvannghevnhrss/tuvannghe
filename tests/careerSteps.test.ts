/** Năm bước hồ sơ: chuyển nghề giữa các bước, tính điểm công bằng, kế hoạch theo nghề, và lưu không làm mất dữ liệu cũ. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- Supabase giả trong bộ nhớ ---------------- */
type Row = Record<string, unknown>;
let user: { id: string } | null;
let tables: Record<string, Row[]>;
let failRead: string | null;

function query(table: string) {
  const filters: [string, unknown[]][] = [];
  let action: "select" | "insert" | "update" = "select";
  let values: Row | Row[] = {};
  let single = false;
  const rows = () => (tables[table] ??= []).filter((row) => filters.every(([key, allowed]) => allowed.includes(row[key])));
  const q: Record<string, unknown> = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (key: string, value: unknown) => (filters.push([key, [value]]), q),
    in: (key: string, value: unknown[]) => (filters.push([key, value]), q),
    maybeSingle: () => ((single = true), q),
    insert: (value: Row | Row[]) => ((action = "insert"), (values = value), q),
    update: (value: Row) => ((action = "update"), (values = value), q),
    upsert: async (value: Row) => {
      const old = (tables[table] ??= []).find((row) => row.user_id === value.user_id);
      if (old) Object.assign(old, value);
      else tables[table].push({ ...value });
      return { error: null };
    },
    then: (resolve: (value: unknown) => unknown) => {
      if (action === "select" && failRead === table) return resolve({ data: null, error: { code: "X" } });
      if (action === "insert") for (const row of [values].flat()) (tables[table] ??= []).push({ id: `${table}-${tables[table].length + 1}`, done: false, ...row });
      if (action === "update") rows().forEach((row) => Object.assign(row, values));
      return resolve({ data: single ? (rows()[0] ?? null) : rows(), error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseRouteServerClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, from: query }),
  createSupabaseServerClient: async () => ({ from: query }),
}));
const chat = vi.fn();
vi.mock("@/lib/openai", () => ({ createChatCompletion: (...args: unknown[]) => chat(...args) }));

import { POST as analyse } from "../src/app/api/career/analyse/route";
import { POST as saveCompare } from "../src/app/api/career/compare/route";
import { POST as decide } from "../src/app/api/career/decision/route";
import { POST as saveNote } from "../src/app/api/career/note/route";
import { POST as plan30 } from "../src/app/api/career/plan30/route";
import { choicesBasis } from "../src/lib/career/basis";
import { bestJobs, buildCriteria, buildPlan30, isDecisionOpen, isPlanTaskOf, parseCompare, setCompareJobs, splitPlan, summarise } from "../src/lib/career/compare";
import { parseCards, parseDecision } from "../src/lib/career/extras";
import { nextJourneyStep } from "../src/lib/career/journey";

const send = (handler: (req: Request) => Promise<Response>, body: unknown) =>
  handler(new Request("https://x.test", { method: "POST", body: JSON.stringify(body) }));
const kb = () => tables.career_profiles[0].knowdell as Record<string, any>;

beforeEach(() => {
  user = { id: "u" };
  failRead = null;
  chat.mockReset();
  tables = {
    payments: [{ id: 1, user_id: "u", product: "knowdell", status: "paid" }],
    career_profiles: [
      {
        user_id: "u",
        holland_profile: { R: 5, I: 10, A: 20, S: 30, E: 22, C: 8 },
        knowdell: { values: [{ value_key: "v1" }], skills: [{ skill_key: "s1" }], interests: [{ interest_key: "i1" }] },
      },
    ],
    lookup_values: [{ value_key: "v1", vi: "Tự chủ" }],
    lookup_skills: [{ skill_key: "s1", vi: "Lắng nghe" }],
    lookup_interests: [{ interest_key: "i1", vi: "Nhân sự" }],
    jobs: [],
  };
});

describe("so sánh nghề", () => {
  const criteria = buildCriteria([]); // 5 dòng
  it("“Chưa biết” không kéo điểm xuống", () => {
    const [job] = summarise(parseCompare({ jobs: ["A"], ratings: { interest: ["fit"], skills: ["ok"] } }), criteria);
    expect([job.points, job.max, job.known]).toEqual([3, 4, 2]);
  });
  it("chưa đề cao nghề nào khi còn nghề thiếu thông tin", () => {
    const some = { interest: ["fit", "ok"], skills: ["fit", "ok"] };
    expect(bestJobs(summarise(parseCompare({ jobs: ["A", "B"], ratings: some }), criteria), 5)).toEqual([]);
    const all = { ...some, study: ["fit", "no"] };
    expect(bestJobs(summarise(parseCompare({ jobs: ["A", "B"], ratings: all }), criteria), 5)).toEqual([0]);
  });
  it("đổi danh sách nghề vẫn giữ điểm của nghề còn lại", () => {
    const old = parseCompare({ jobs: ["A", "B", "C"], ratings: { interest: ["fit", "ok", "no"] } });
    expect(setCompareJobs(old, ["c", "D", "A"])).toEqual({ jobs: ["c", "D", "A"], ratings: { interest: ["no", "unknown", "fit"] } });
  });
});

describe("kế hoạch theo nghề", () => {
  const tasks = (job: string) => buildPlan30(job, []).map((item, index) => ({ id: `${job}${index}`, what: item.what, deadline: "2099-01-01", done: false }));
  it("không nhầm Kế toán với Kế toán trưởng", () => {
    const [read] = tasks("Kế toán trưởng");
    expect(isPlanTaskOf(read.what, "Kế toán trưởng")).toBe(true);
    expect(isPlanTaskOf(read.what, "Kế toán")).toBe(false);
  });
  it("tách việc của nghề đã thử trước, giữ việc tự thêm", () => {
    const own = { id: "x", what: "Gọi cho cô giáo cũ", deadline: "2099-01-01", done: false };
    const { current, past } = splitPlan([...tasks("A"), ...tasks("B"), own], "B");
    expect(current).toHaveLength(5);
    expect(past).toHaveLength(4);
  });
  it("mở Quyết định khi xong ba việc đầu hoặc tới ngày 30", () => {
    const list = tasks("A");
    expect(isDecisionOpen(list)).toBe(false);
    expect(isDecisionOpen(list.map((item, index) => ({ ...item, done: index < 3 })))).toBe(true);
    expect(isDecisionOpen(list.map((item) => ({ ...item, deadline: "2026-01-01" })))).toBe(true);
    expect(isDecisionOpen([])).toBe(false);
  });
  it("bấm lại không tạo trùng, kể cả khi đã xong việc đầu", async () => {
    await send(plan30, { job: "Nhân sự", unknown: [] });
    tables.career_actions[0].done = true;
    await send(plan30, { job: "Nhân sự", unknown: ["Thu nhập"] });
    expect(tables.career_actions).toHaveLength(4);
    await send(plan30, { job: "Kế toán", unknown: [] });
    expect(tables.career_actions).toHaveLength(8);
    expect(tables.career_goal[0].job).toBe("Kế toán");
  });
});

describe("lưu hồ sơ", () => {
  it("lưu bảng so sánh, ghi chú và quyết định mà không mất lựa chọn cũ", async () => {
    expect((await send(saveCompare, { jobs: ["Nhân sự"], ratings: {} })).status).toBe(200);
    await send(plan30, { job: "Nhân sự", unknown: [] });
    const [first] = tables.career_actions;
    expect((await send(saveNote, { id: first.id, note: " Cần tiếng Anh " })).status).toBe(200);
    expect((await send(decide, { choice: "go", reason: "Thấy hợp" })).status).toBe(200);
    expect(kb()).toMatchObject({
      values: [{ value_key: "v1" }],
      compare: { jobs: ["Nhân sự", "", ""] },
      notes: { [String(first.id)]: "Cần tiếng Anh" },
      decision: { job: "Nhân sự", choice: "go", reason: "Thấy hợp" },
    });
    expect(tables.career_actions.map((row) => row.done)).toEqual([false, false, false, true]);
  });
  it("không ghi khi đọc lỗi", async () => {
    failRead = "career_profiles";
    expect((await send(saveCompare, { jobs: ["X"] })).status).toBe(500);
    expect(kb().compare).toBeUndefined();
  });
  it("không ghi chú được vào việc của người khác", async () => {
    tables.career_actions = [{ id: "z", user_id: "khac", what: "x" }];
    expect((await send(saveNote, { id: "z", note: "hi" })).status).toBe(404);
  });
  it("chặn người chưa đăng nhập, chưa mua, và lựa chọn sai", async () => {
    tables.career_goal = [{ user_id: "u", job: "Nhân sự" }];
    expect((await send(decide, { choice: "hack" })).status).toBe(400);
    tables.payments = [];
    expect((await send(decide, { choice: "go" })).status).toBe(403);
    expect((await analyse()).status).toBe(403);
    user = null;
    expect((await send(decide, { choice: "go" })).status).toBe(401);
    expect((await send(saveNote, { id: "z", note: "hi" })).status).toBe(401);
  });
});

describe("gợi ý nghề", () => {
  const card = (job: string) => ({ job, why: "Vì hợp", check: ["a", "b", "c"], start: "Thử" });
  const reply = (cards: unknown) => ({ choices: [{ message: { content: JSON.stringify({ cards }) } }] });

  it("gửi tên tiếng Việt cho AI, lưu thẻ, và không gọi lại khi lựa chọn chưa đổi", async () => {
    chat.mockResolvedValue(reply([card("A"), card("B"), card("C")]));
    expect((await analyse()).status).toBe(200);
    expect(chat.mock.calls[0][0].messages[1].content).toContain("Tự chủ");
    expect(kb().suggestions.cards).toHaveLength(3);
    expect(kb().values).toHaveLength(1);
    await analyse();
    expect(chat).toHaveBeenCalledTimes(1);
    kb().values = [{ value_key: "v2" }];
    await analyse();
    expect(chat).toHaveBeenCalledTimes(2);
  });
  it("AI trả sai thì báo lỗi và giữ thẻ cũ", async () => {
    kb().suggestions = { cards: [card("Cũ")], basis: "cũ" };
    chat.mockResolvedValue(reply([{ job: "" }]));
    expect((await analyse()).status).toBe(502);
    expect(kb().suggestions.cards[0].job).toBe("Cũ");
  });
  it("làm sạch thẻ và quyết định", () => {
    expect(parseCards([card("A"), null, { job: "B" }, "x"])).toEqual([{ ...card("A"), check: ["a", "b"] }]);
    expect(parseDecision({ job: "A", choice: "khac" })).toBeNull();
  });
  it("thứ tự ba điều quan trọng đổi thì được tạo lại, thứ tự nghề thì không", () => {
    const base = { values: [{ value_key: "a" }, { value_key: "b" }], interests: [{ interest_key: "1" }, { interest_key: "2" }] };
    expect(choicesBasis({}, base)).toBe(choicesBasis({}, { ...base, interests: [...base.interests].reverse() }));
    expect(choicesBasis({}, base)).not.toBe(choicesBasis({}, { ...base, values: [...base.values].reverse() }));
  });
});

it("còn kế hoạch dở thì mời làm tiếp, quyết định xong mới mời luyện phỏng vấn", () => {
  const all = { hasHolland: true, hasBundle: true, hasKnowdell: true, hasCompare: true, hasPlan: true, hasDecision: false };
  expect(nextJourneyStep(all).ctaHref).toBe("/profile?step=plan");
  expect(nextJourneyStep({ ...all, hasDecision: true }).ctaHref).toBe("/interview");
});
