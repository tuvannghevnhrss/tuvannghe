/**
 * Chạy ĐÚNG file migration trên Postgres thật (PGlite, chạy trong tiến trình) với auth.uid() và các vai trò giả lập
 * giống Supabase. Kiểm chứng hành vi của hàm và quyền truy cập; chưa thay cho việc chạy thử trên database thật.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATION = readFileSync(new URL("../../supabase/migrations/20261209_recruiter_rate_limits.sql", import.meta.url), "utf8");
const ROLLBACK = readFileSync(new URL("../../supabase/rollbacks/20261209_recruiter_rate_limits_down.sql", import.meta.url), "utf8");
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

let db: PGlite;

const as = async (uid: string | null) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
  await db.exec("set role authenticated");
};
const hit = async (bucket: string, limit: number, window?: string) => {
  const result = window
    ? await db.query<{ allowed: boolean; retry_after_seconds: number }>("select * from recruiter_hit($1, $2, $3)", [bucket, limit, window])
    : await db.query<{ allowed: boolean; retry_after_seconds: number }>("select * from recruiter_hit($1, $2)", [bucket, limit]);
  return result.rows[0];
};
const asOwner = async () => db.exec("reset role");

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  await db.exec(MIGRATION);
});
afterAll(() => db.close());

describe("recruiter_hit", () => {
  it("cho qua tới đúng giới hạn rồi chặn, kèm số giây phải đợi", async () => {
    await as(A);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await hit("analyze", 3));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[0].retry_after_seconds).toBe(0);
    expect(results[3].retry_after_seconds).toBeGreaterThanOrEqual(1);
    expect(results[3].retry_after_seconds).toBeLessThanOrEqual(3600);
  });

  it("mỗi người và mỗi loại tính riêng", async () => {
    await as(B);
    expect((await hit("analyze", 3)).allowed).toBe(true);
    await as(A);
    expect((await hit("extract", 3)).allowed).toBe(true);
    expect((await hit("analyze", 3)).allowed).toBe(false);
  });

  it("khung giờ và khung ngày đếm riêng; khung ngày chờ tối đa 1 ngày", async () => {
    await as(A);
    expect((await hit("rewrite", 1, "hour")).allowed).toBe(true);
    expect((await hit("rewrite", 1, "hour")).allowed).toBe(false);
    expect((await hit("rewrite", 2, "day")).allowed).toBe(true);
    const blocked = await hit("rewrite", 1, "day");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retry_after_seconds).toBeLessThanOrEqual(86_400);
    await asOwner();
    const windows = await db.query<{ n: number }>("select count(*)::int n from recruiter_rate_limits where user_id = $1 and bucket = 'rewrite'", [A]);
    expect(windows.rows[0].n).toBe(2);
  });

  it("khung ngày bắt đầu lúc 00:00 giờ Việt Nam, khung giờ tròn giờ", async () => {
    await asOwner();
    const rows = await db.query<{ day_ok: boolean; hour_ok: boolean }>(`
      select (window_start at time zone 'Asia/Ho_Chi_Minh')::time = '00:00' as day_ok,
             extract(minute from window_start) = 0 and extract(second from window_start) = 0 as hour_ok
      from recruiter_rate_limits where user_id = $1 and bucket = 'rewrite' order by window_start`, [A]);
    expect(rows.rows.every((r) => r.hour_ok)).toBe(true);
    expect(rows.rows.some((r) => r.day_ok)).toBe(true);
  });

  it.each([
    ["chưa đăng nhập", null, "analyze", 5, "hour"],
    ["bucket lạ", A, "tu-tao-vo-han", 5, "hour"],
    ["khung lạ", A, "analyze", 5, "week"],
    ["giới hạn không hợp lệ", A, "analyze", 0, "hour"],
  ])("từ chối: %s", async (_, uid, bucket, limit, window) => {
    await as(uid);
    await expect(hit(bucket, limit, window)).rejects.toThrow();
  });
});

describe("quyền truy cập", () => {
  it("người dùng không đọc hay ghi trực tiếp được bảng đếm lượt", async () => {
    await as(A);
    await expect(db.query("select * from recruiter_rate_limits")).rejects.toThrow(/permission denied/);
    await expect(db.query("update recruiter_rate_limits set count = 0")).rejects.toThrow(/permission denied/);
    await expect(db.query("delete from recruiter_rate_limits")).rejects.toThrow(/permission denied/);
    await expect(db.query("insert into recruiter_rate_limits values ($1, 'analyze', now(), 0)", [A])).rejects.toThrow(/permission denied/);
  });

  it("khách (anon) không gọi được hàm; người dùng không gọi được hàm dọn dẹp", async () => {
    await asOwner();
    await db.exec("set role anon");
    await expect(db.query("select * from recruiter_hit('analyze', 5)")).rejects.toThrow(/permission denied/);
    await as(A);
    await expect(db.query("select recruiter_rate_limits_cleanup()")).rejects.toThrow(/permission denied/);
  });
});

describe("dọn dẹp", () => {
  it("xóa bản ghi cũ hơn 2 ngày, giữ bản ghi gần đây", async () => {
    await asOwner();
    await db.query(
      `insert into recruiter_rate_limits values ($1, 'test', now() - interval '3 days', 9), ($1, 'test', now() - interval '1 day', 9)`,
      [B],
    );
    const removed = await db.query<{ n: number }>("select recruiter_rate_limits_cleanup() as n");
    expect(removed.rows[0].n).toBeGreaterThanOrEqual(1);
    const left = await db.query<{ n: number }>("select count(*)::int n from recruiter_rate_limits where user_id = $1 and bucket = 'test'", [B]);
    expect(left.rows[0].n).toBe(1);
  });
});

describe("chạy lại và hoàn tác", () => {
  it("chạy migration lần hai không lỗi và không mất dữ liệu đang đếm", async () => {
    await asOwner();
    const before = await db.query<{ n: number }>("select count(*)::int n from recruiter_rate_limits");
    await db.exec(MIGRATION);
    const after = await db.query<{ n: number }>("select count(*)::int n from recruiter_rate_limits");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("file hoàn tác gỡ sạch hàm và bảng", async () => {
    await asOwner();
    await db.exec(ROLLBACK);
    const left = await db.query<{ n: number }>(
      "select (select count(*) from pg_proc where proname like 'recruiter_%') + (select count(*) from pg_tables where tablename = 'recruiter_rate_limits') as n",
    );
    expect(Number(left.rows[0].n)).toBe(0);
  });
});
