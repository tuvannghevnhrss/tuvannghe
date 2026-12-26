/** Luyện phỏng vấn: bộ câu hỏi, góp ý, AI lỗi, tính lượt và giới hạn lời gọi AI. OpenAI được giả lập, không gọi thật. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- Supabase giả trong bộ nhớ ---------------- */
type Row = Record<string, any>;
let user: { id: string } | null;
let tables: Record<string, Row[]>;
let nextId = 0;

function query(table: string) {
  const filters: ((row: Row) => boolean)[] = [];
  let action: "select" | "insert" | "update" | "delete" = "select";
  let values: Row = {};
  let single = false;
  let count = false;
  let max = Infinity;
  let added: Row[] | null = null;
  const all = () => (tables[table] ??= []);
  const filter = (test: (row: Row) => boolean) => (filters.push(test), q);
  const q: Record<string, unknown> = {
    select: (_columns?: string, options?: { count?: string }) => ((count = Boolean(options?.count)), q),
    order: () => q,
    limit: (value: number) => ((max = value), q),
    eq: (key: string, value: unknown) => filter((row) => (key === "config->>sessionId" ? row.config?.sessionId : row[key]) === value),
    neq: (key: string, value: unknown) => filter((row) => row[key] !== value),
    gte: () => q,
    lte: (key: string, value: number) => filter((row) => row[key] <= value),
    in: (key: string, value: unknown[]) => filter((row) => value.includes(row[key])),
    is: (key: string) => filter((row) => row[key] == null),
    not: (key: string) => filter((row) => row[key] != null),
    single: () => ((single = true), q),
    maybeSingle: () => ((single = true), q),
    insert: (value: Row) => ((action = "insert"), (values = value), q),
    update: (value: Row) => ((action = "update"), (values = value), q),
    delete: () => ((action = "delete"), q),
    upsert: async () => ({ error: null }),
    then: (resolve: (value: unknown) => unknown) => {
      if (action === "insert") {
        added = [{ id: `id-${++nextId}`, ...values }];
        all().push(...added);
      }
      const rows = (added ?? all().filter((row) => filters.every((test) => test(row)))).slice(0, max);
      if (action === "update") rows.forEach((row) => Object.assign(row, values));
      if (action === "delete") tables[table] = all().filter((row) => !rows.includes(row));
      return resolve({ data: single ? (rows[0] ?? null) : rows, count: count ? rows.length : null, error: null });
    },
  };
  return q;
}
const storage = {
  from: () => ({
    upload: async () => ({ error: null }),
    download: async () => ({ data: new Blob(["x"], { type: "audio/webm" }), error: null }),
    createSignedUrl: async () => ({ data: { signedUrl: "https://x.test/a" } }),
  }),
};
/** Giống hai hàm trong supabase/migrations/20261226_interview_ai_trials.sql */
const rpc = async (name: string, args: Row) => {
  const all = (tables.interview_ai_trials ??= []);
  let row = all.find((item) => item.user_id === args.p_user);
  if (!row) all.push((row = { user_id: args.p_user, used: 0, calls: 0 }));
  if (name === "interview_trial_refund") {
    row.used -= 1;
    if (!args.p_keep_call) row.calls -= 1;
    return { data: null, error: null };
  }
  if (row.used >= args.p_limit || row.calls >= args.p_max_calls) return { data: null, error: null };
  row.used += 1;
  row.calls += 1;
  return { data: args.p_limit - row.used, error: null };
};
vi.mock("../src/app/api/interview/_lib/supabase", () => ({ createInterviewSupabaseClient: () => ({ from: query, storage, rpc }) }));
vi.mock("../src/app/api/interview/_lib/auth", () => ({
  requireInterviewUser: async () => {
    if (!user) throw new Error("AUTH_REQUIRED");
    return user;
  },
}));

const chat = vi.fn();
const listen = vi.fn();
const speak = vi.fn();
vi.mock("@/lib/openai", () => ({ createChatCompletion: (...args: unknown[]) => chat(...args) }));
vi.mock("openai", () => ({
  default: class {
    audio = { transcriptions: { create: (...args: unknown[]) => listen(...args) }, speech: { create: (...args: unknown[]) => speak(...args) } };
  },
}));

import { parseFeedback } from "../src/app/api/interview/_lib/ai";
import { createTrialSessionId, fallbackExperienceLevels, fallbackRoles, parseTrialSessionId } from "../src/app/api/interview/_lib/data";
import { GET as progress } from "../src/app/api/interview/dashboard/route";
import { POST as finishLive } from "../src/app/api/interview/live/[id]/complete/route";
import { POST as liveTurn } from "../src/app/api/interview/live/[id]/turn/route";
import { POST as openLive } from "../src/app/api/interview/live/session/route";
import { POST as finishReal } from "../src/app/api/interview/module-3/complete/route";
import { POST as openReal } from "../src/app/api/interview/module-3/session/route";
import { POST as openSession } from "../src/app/api/interview/session/route";
import { POST as answer } from "../src/app/api/interview/session/[id]/answers/route";
import { POST as finishSession } from "../src/app/api/interview/session/[id]/complete/route";
import { trialLeft } from "../src/app/api/interview/_lib/trial";
import { GUIDES } from "../src/lib/interview/guides";
import { buildPracticeSet } from "../src/lib/interview/practiceSet";
import { commonMissing, gainedParts, hasReview, isReady, toAnswerReview } from "../src/lib/interview/review";

type Handler = (req: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
const reply = async (res: Response) => ({ status: res.status, ...(await res.json()) }) as Row;
const json = async (handler: (req: Request, context: any) => Promise<Response>, body: unknown, id = "") =>
  reply(await handler(new Request("https://x.test", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) }));
const form = async (handler: Handler, id: string, fields: Record<string, string | File>) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  return reply(await handler(new Request("https://x.test", { method: "POST", body }), { params: Promise.resolve({ id }) }));
};
const says = (content: unknown) => ({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] });
const feedback = (oks: boolean[]) => ({ headline: "Nói thêm kết quả", parts: oks.map((ok) => ({ ok, note: "" })), quote: "khá tốt", rewrite: "Sau [mấy tuần] có [bao nhiêu] bạn." });
const audio = (bytes = 10) => new File([new Uint8Array(bytes)], "a.webm", { type: "audio/webm" });
const buy = (product: string) => tables.payments.push({ user_id: "u", status: "paid", product });
const TEXT = "Em phụ trách fanpage và kết quả khá tốt ạ";

beforeEach(() => {
  user = null;
  tables = { payments: [] };
  vi.stubEnv("OPENAI_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  chat.mockReset().mockResolvedValue(says(feedback([true, true, true, false])));
  listen.mockReset().mockResolvedValue({ text: TEXT });
  speak.mockReset().mockRejectedValue(new Error("off"));
});

describe("bộ câu hỏi", () => {
  it("mọi ngành và cấp bậc đều có 5 câu khác nhau, kết thúc bằng câu hỏi lại", () => {
    for (const role of fallbackRoles)
      for (const level of fallbackExperienceLevels)
        for (const set of [0, 1, 2, 7]) {
          const questions = buildPracticeSet(role.id, level.id, set);
          expect(new Set(questions.map((item) => item.content)).size).toBe(5);
          expect(questions[0].kind).toBe("intro");
          expect(questions[4].kind).toBe("ask");
        }
  });
  it("mã buổi luyện thử đọc ngược lại được", () => {
    expect(parseTrialSessionId(createTrialSessionId(4, 2, 7))).toMatchObject({ roleId: 4, experienceId: 2, set: 7 });
    expect(parseTrialSessionId("local-jd-abc")).toBeNull();
  });
});

describe("đọc góp ý", () => {
  it("điểm là tỉ lệ ý đã có, chỉ tô đoạn có thật trong câu trả lời", () => {
    const parsed = parseFeedback(feedback([true, true, true, false]), "story", TEXT);
    expect(parsed.score).toBe(75);
    expect(parsed.raw_ai_json.quote).toBe("khá tốt");
    expect(parseFeedback({ ...feedback([true, false, true, true]), quote: "bịa ra" }, "story", TEXT).raw_ai_json.quote).toBe("");
  });
  it("thiếu ý hoặc sai dạng thì coi như AI lỗi", () => {
    expect(() => parseFeedback(feedback([true]), "story", TEXT)).toThrow("AI_UNAVAILABLE");
    expect(() => parseFeedback({}, "story", TEXT)).toThrow("AI_UNAVAILABLE");
  });
  it("góp ý giả của bản cũ không được tính", () => {
    const old = toAnswerReview("A", TEXT, { score: 78, weaknesses: ["Can them so lieu"], raw_ai_json: { fallback: true } });
    expect([hasReview(old), isReady(old)]).toEqual([false, false]);
  });
  it("so sánh hai lần và tìm ý hay thiếu", () => {
    const make = (oks: boolean[]) => toAnswerReview("A", TEXT, parseFeedback(feedback(oks), "story", TEXT));
    const [before, after] = [make([true, true, true, false]), make([true, true, true, true])];
    expect(gainedParts(before, after)).toEqual(["Kết quả"]);
    expect([isReady(before), isReady(after)]).toEqual([false, true]);
    expect(commonMissing([before, before, after])).toEqual({ title: "Kết quả", count: 2 });
    expect(commonMissing([before, after])).toBeNull();
  });
});

describe("chưa đăng nhập", () => {
  it("mọi đường gọi AI đều trả 401 và không gọi OpenAI", async () => {
    const fields = { question: "Q", answer_text: TEXT, turn_order: "0" };
    const calls = [
      form(answer, "local-4-2-2-0", fields),
      form(answer, "local-jd-abc", fields),
      form(answer, "bat-ky", fields),
      json(openLive, {}),
      form(liveTurn, "local-live-1", fields),
      json(finishLive, { turns: [{ question: "Q", transcript: TEXT }] }, "local-live-1"),
      json(openReal, {}),
      json(finishReal, { transcript: [{ role: "ai", text: "Q" }, { role: "user", text: TEXT }] }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(401);
    const opened = await json(openSession, { role_id: 4, experience_id: 2, job_description: "x".repeat(500) });
    expect(opened).toMatchObject({ status: 200, job_notice: "package" });
    for (const spy of [chat, listen, speak]) expect(spy).not.toHaveBeenCalled();
  });
});

describe("luyện thử, đã đăng nhập nhưng chưa có gói", () => {
  beforeEach(() => {
    user = { id: "u" };
  });
  const ask = { question: "Hãy kể một việc.", kind: "story", role: "Marketing", level: "Mới tốt nghiệp" };
  it("mở buổi không gọi AI và không ghi gì", async () => {
    const res = await json(openSession, { role_id: 4, experience_id: 2, set: 0 });
    expect(res.session_id).toBe("local-4-2-2-0");
    expect(res.questions).toHaveLength(5);
    expect(chat).not.toHaveBeenCalled();
    expect(tables.interview_sessions_v2 ?? []).toHaveLength(0);
  });
  it("được đúng 3 lượt, kể cả khi gửi cùng lúc", async () => {
    const all = await Promise.all(Array.from({ length: 5 }, () => form(answer, "local-4-2-2-0", { ...ask, answer_text: TEXT })));
    expect(all.filter((res) => res.status === 200)).toHaveLength(3);
    expect(all.filter((res) => res.error === "TRIAL_USED")).toHaveLength(2);
    expect(chat).toHaveBeenCalledTimes(3);
    expect(await trialLeft("u")).toBe(0);
  });
  it("AI lỗi không mất lượt; bản ghi trống không mất lượt nhưng không gửi mãi được", async () => {
    chat.mockRejectedValueOnce(new Error("down"));
    await form(answer, "local-4-2-2-0", { ...ask, answer_text: TEXT });
    expect(tables.interview_ai_trials[0]).toMatchObject({ used: 0, calls: 0 });
    await form(answer, "local-4-2-2-0", { ...ask, answer_text: "Ừ" });
    expect(tables.interview_ai_trials[0].calls).toBe(0);

    listen.mockResolvedValue({ text: "" });
    const statuses = [];
    for (let i = 0; i < 14; i += 1) statuses.push((await form(answer, "local-4-2-2-0", { ...ask, audio: audio() })).status);
    expect(statuses.filter((status) => status === 422)).toHaveLength(12);
    expect(listen).toHaveBeenCalledTimes(12);
  });
  it("góp ý câu nói và câu gõ", async () => {
    const spoken = await form(answer, "local-4-2-2-0", { ...ask, audio: audio(), seconds: "52" });
    expect(spoken.review).toMatchObject({ transcript: TEXT, headline: "Nói thêm kết quả", seconds: 52 });
    const typed = await form(answer, "local-4-2-2-0", { ...ask, answer_text: TEXT });
    expect(typed.review.seconds).toBeNull();
    expect(listen).toHaveBeenCalledTimes(1);
  });
  it("AI lỗi thì báo 503, không có điểm nào", async () => {
    chat.mockRejectedValue(new Error("401 deactivated"));
    const res = await form(answer, "local-4-2-2-0", { ...ask, answer_text: TEXT });
    expect(res).toEqual({ status: 503, error: "AI_UNAVAILABLE" });
  });
  it("im lặng hoặc lời máy tự bịa thì không góp ý", async () => {
    for (const text of ["", "Ừ", "Hãy subscribe cho kênh Ghiền Mì Gõ để không bỏ lỡ video"]) {
      listen.mockResolvedValue({ text });
      expect((await form(answer, "local-4-2-2-0", { ...ask, audio: audio() })).status).toBe(422);
    }
    expect(chat).not.toHaveBeenCalled();
  });
  it("tệp quá lớn bị chặn trước khi gọi AI, câu quá dài bị cắt", async () => {
    expect((await form(answer, "local-4-2-2-0", { ...ask, audio: audio(4 * 1024 * 1024 + 1) })).status).toBe(413);
    expect(listen).not.toHaveBeenCalled();
    await form(answer, "local-4-2-2-0", { ...ask, answer_text: "chữ ".repeat(50_000), role: "x".repeat(50_000) });
    expect(JSON.stringify(chat.mock.calls[0]).length).toBeLessThan(9_000);
    expect(chat.mock.calls[0][0].max_tokens).toBeGreaterThan(0);
  });
});

describe("buổi luyện trong gói", () => {
  beforeEach(() => {
    user = { id: "u" };
    buy("interview_starter");
  });
  const open = async () => (await json(openSession, { role_id: 4, experience_id: 2, module_type: 3 })).session_id as string;

  it("chỉ tính lượt sau câu đầu tiên có góp ý", async () => {
    const id = await open();
    const session = tables.interview_sessions_v2[0];
    expect(session).toMatchObject({ module_type: 1, status: "draft" });
    chat.mockRejectedValueOnce(new Error("down"));
    expect((await form(answer, id, { answer_index: "2", answer_text: TEXT })).status).toBe(503);
    expect(session.status).toBe("draft");
    expect(tables.interview_answers).toBeUndefined();

    expect((await form(answer, id, { answer_index: "2", answer_text: TEXT })).status).toBe(200);
    expect(session.status).toBe("recording");
  });
  it("nói lại chỉ cập nhật một hàng, kết thúc rồi hiện ở tiến độ", async () => {
    const id = await open();
    await form(answer, id, { answer_index: "2", answer_text: TEXT });
    chat.mockResolvedValue(says(feedback([true, true, true, true])));
    await form(answer, id, { answer_index: "2", answer_text: `${TEXT} hơn` });
    expect(tables.interview_answers).toHaveLength(1);
    expect(tables.interview_answer_feedback).toHaveLength(1);
    expect((await json(finishSession, {}, id)).result_id).toBe(id);
    expect((await reply(await progress())).sessions[0]).toMatchObject({ done: true, answered: 1, ready: 1, weak: [] });
  });
  it("hết lượt thì không mở và không góp ý buổi mới", async () => {
    const id = await open();
    for (let i = 0; i < 6; i += 1) tables.interview_sessions_v2.push({ id: `old-${i}`, user_id: "u", module_type: 1, status: "completed" });
    expect((await form(answer, id, { answer_index: "0", answer_text: TEXT })).error).toBe("QUOTA_EXCEEDED");
    expect((await json(openSession, { role_id: 4, experience_id: 2 })).error).toBe("QUOTA_EXCEEDED");
    expect(chat).not.toHaveBeenCalled();
  });
  it("một buổi không gọi AI quá 30 lần, và không mở được buổi của người khác", async () => {
    const id = await open();
    tables.interview_sessions_v2[0].config.review_count = 30;
    expect((await form(answer, id, { answer_index: "0", answer_text: TEXT })).error).toBe("REVIEW_LIMIT");
    user = { id: "other" };
    expect((await form(answer, id, { answer_index: "0", answer_text: TEXT })).status).toBe(404);
    expect(chat).not.toHaveBeenCalled();
  });
});

describe("phỏng vấn thử", () => {
  const setup = { role_name: "Marketing", experience_level_name: "Nhân viên" };
  it("AI lỗi lúc mở thì không tạo buổi", async () => {
    user = { id: "u" };
    buy("interview_starter");
    chat.mockRejectedValue(new Error("down"));
    expect((await json(openLive, setup)).status).toBe(503);
    expect(tables.interview_sessions_v2 ?? []).toHaveLength(0);
  });
  it("mở quá nhiều buổi bỏ dở thì dừng, không gọi thêm AI", async () => {
    user = { id: "u" };
    buy("interview_starter");
    chat.mockResolvedValue(says("Chào bạn?"));
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await json(openLive, setup)).status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(10);
    expect(chat).toHaveBeenCalledTimes(10);
  });
  it("trả lời đủ 6 câu; gửi lại câu cũ hoặc xem lại không gọi thêm AI", async () => {
    user = { id: "u" };
    buy("interview_starter");
    chat.mockResolvedValue(says("Câu tiếp theo?"));
    const { session_id: id } = await json(openLive, setup);
    for (let order = 0; order < 6; order += 1) {
      const res = await form(liveTurn, id, { turn_order: String(order), answer_text: TEXT });
      expect(res.session_complete).toBe(order === 5);
    }
    const calls = chat.mock.calls.length;
    expect((await form(liveTurn, id, { turn_order: "0", answer_text: TEXT })).status).toBe(409);
    expect((await form(liveTurn, id, { turn_order: "-9", answer_text: TEXT })).status).toBe(400);
    expect(chat).toHaveBeenCalledTimes(calls);

    chat.mockImplementation(async (params: { messages: { content: string }[] }) => says(feedback((params.messages[1].content.includes(GUIDES.ask.wants) ? GUIDES.ask : GUIDES.intro).ideas.map(() => true))));
    expect((await json(finishLive, {}, id)).result_id).toBe(id);
    expect((await json(finishLive, {}, id)).result_id).toBe(id);
    expect(chat).toHaveBeenCalledTimes(calls + 6);
  });
});

describe("phỏng vấn như thật", () => {
  it("mỗi phòng chỉ góp ý một lần; AI lỗi vẫn trả lại lời đã nói và cho gửi lại", async () => {
    user = { id: "u" };
    const body = { session_id: "rt-1", transcript: [{ role: "ai", text: "Chào bạn" }, { role: "user", text: TEXT }] };
    expect((await json(finishReal, body)).status).toBe(404);
    tables.interview_sessions_v2 = [{ id: "s", user_id: "u", module_type: 2, status: "draft", config: { sessionId: "rt-1" } }];
    chat.mockRejectedValueOnce(new Error("down"));
    expect((await json(finishReal, body)).result.answers[0]).toMatchObject({ transcript: TEXT, score: null });
    expect((await json(finishReal, body)).result.answers[0].score).toBe(75);
    expect((await json(finishReal, body)).status).toBe(404);
    expect(chat).toHaveBeenCalledTimes(2);
  });
  it("không mở được phòng thì trả lại lượt", async () => {
    user = { id: "u" };
    buy("interview_pro");
    vi.stubGlobal("fetch", async () => new Response("no", { status: 401 }));
    expect((await json(openReal, {})).status).toBe(502);
    expect(tables.interview_sessions_v2).toHaveLength(0);
    vi.stubGlobal("fetch", async () => Response.json({ client_secret: { value: "k" } }));
    expect((await json(openReal, {})).ephemeral_key).toBe("k");
    expect(tables.interview_sessions_v2).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});
