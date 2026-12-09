/**
 * Tích hợp: route handler thật → hàm recruiter_hit thật chạy trên Postgres (PGlite).
 * Chỉ giả lập phần Supabase client (đăng nhập và cầu nối RPC); chưa thay cho việc chạy trên Supabase của dự án.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as testKey } from "../../src/app/api/nhatuyendung/ai/test/route";
import { POST as analyze } from "../../src/app/api/nhatuyendung/ai/analyze/route";
import { RATE_LIMITS, resetRateLimits } from "../../src/lib/recruiter/server/api";

const MIGRATION = readFileSync(new URL("../../supabase/migrations/20261209_recruiter_rate_limits.sql", import.meta.url), "utf8");
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const KEY = "sk-test-INTEGRATION-123456";

let db: PGlite;
let user: { id: string } | null;
let rpcCalls = 0;

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseRouteServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    // cầu nối RPC → Postgres thật, chạy với vai trò authenticated và auth.uid() của người dùng hiện tại
    rpc: async (name: string, args: { p_bucket: string; p_limit: number; p_window: string }) => {
      rpcCalls++;
      try {
        await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user?.id ?? ""]);
        await db.exec("set role authenticated");
        const result = await db.query(`select * from ${name}($1, $2, $3)`, [args.p_bucket, args.p_limit, args.p_window]);
        return { data: result.rows, error: null };
      } catch (err) {
        return { data: null, error: { message: err instanceof Error ? err.message : "lỗi" } };
      } finally {
        await db.exec("reset role");
      }
    },
  }),
}));

const fetchMock = vi.fn<typeof fetch>();
const consoleSpies = (["warn", "log", "error"] as const).map((m) => vi.spyOn(console, m));

async function freshDatabase(withMigration: boolean) {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  if (withMigration) await db.exec(MIGRATION);
}

const post = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json", "x-user-ai-key": KEY }, body: JSON.stringify(body) });
const body = { provider: "openai", model: "gpt-6-luna" };

beforeEach(() => {
  user = { id: USER_A };
  rpcCalls = 0;
  resetRateLimits();
  consoleSpies.forEach((s) => s.mockImplementation(() => {}));
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("đã chạy migration", () => {
  beforeAll(async () => {
    await freshDatabase(true);
  });
  afterAll(() => db.close());

  it("đủ số lượt thì cho qua, lượt kế tiếp bị 429 kèm Retry-After; không gọi nhà cung cấp AI nữa", async () => {
    const limit = RATE_LIMITS.test.hour!;
    for (let i = 0; i < limit; i++) expect((await testKey(post(body))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(limit);

    const blocked = await testKey(post(body));
    expect(blocked.status).toBe(429);
    const retry = Number(blocked.headers.get("retry-after"));
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(3600);
    expect(await blocked.json()).toMatchObject({ error: "RATE_LIMIT" });
    expect(fetchMock).toHaveBeenCalledTimes(limit);
    expect(console.warn).not.toHaveBeenCalled(); // không dùng đường dự phòng
  });

  it("khởi động lại server (xóa bộ nhớ) không làm mất giới hạn", async () => {
    resetRateLimits();
    const blocked = await testKey(post(body));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  it("người dùng khác không bị ảnh hưởng; loại API khác tính riêng", async () => {
    user = { id: USER_B };
    expect((await testKey(post(body))).status).toBe(200);
    user = { id: USER_A };
    const other = await analyze(post({ jd: { title: "Sales" }, cvText: "CV", ...body }));
    expect(other.status).not.toBe(429);
  });

  it("số lượt nằm trong database, theo từng khung giờ", async () => {
    const rows = await db.query<{ n: number }>("select sum(count)::int as n from recruiter_rate_limits where user_id = $1 and bucket = 'test'", [USER_A]);
    expect(rows.rows[0].n).toBeGreaterThanOrEqual(RATE_LIMITS.test.hour!);
  });

  it("chưa đăng nhập thì không chạm vào database", async () => {
    user = null;
    const before = rpcCalls;
    expect((await testKey(post(body))).status).toBe(401);
    expect(rpcCalls).toBe(before);
  });
});

describe("chưa chạy migration (hàm chưa có)", () => {
  beforeAll(async () => {
    await freshDatabase(false);
  });
  afterAll(() => db.close());

  it("API vẫn dùng được, giới hạn dự phòng trong bộ nhớ vẫn chặn, và log đúng một cảnh báo vận hành", async () => {
    const limit = RATE_LIMITS.test.hour!;
    for (let i = 0; i < limit; i++) expect((await testKey(post(body))).status).toBe(200);
    expect((await testKey(post(body))).status).toBe(429);
    const warnings = vi.mocked(console.warn).mock.calls.filter(([message]) => String(message).includes("recruiter_hit"));
    expect(warnings).toHaveLength(1);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(KEY);
  });
});
