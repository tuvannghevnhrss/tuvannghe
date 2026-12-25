/** Lớp phòng thủ thứ hai (kiểm tra phía trang), chống open redirect, cron secret, và script chặn lỗi "middleware không được nạp". */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- giả lập next/navigation và Supabase server ---------------- */
type Scenario = { user: { id: string } | null; paid: string[]; error?: boolean };
let scenario: Scenario;

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: scenario.user } }) },
    from: () => {
      let products: string[] = [];
      const b: Record<string, unknown> = {
        select: () => b,
        eq: () => b,
        in: (_c: string, v: string[]) => ((products = v), b),
        limit: () => b,
        then: (resolve: (v: unknown) => unknown) =>
          resolve(scenario.error ? { data: null, error: { code: "X" } } : { data: scenario.paid.filter((p) => products.includes(p)).map((id) => ({ id })), error: null }),
      };
      return b;
    },
  }),
}));

import { requirePaid, requireUser } from "../src/lib/auth/guards";
import { safeInternalPath } from "../src/lib/safeRedirect";

const redirectOf = async (run: () => Promise<unknown>) => {
  try {
    await run();
    return "no-redirect";
  } catch (err) {
    const m = String((err as Error).message);
    if (!m.startsWith("REDIRECT:")) throw err;
    return m.slice("REDIRECT:".length);
  }
};

describe("requireUser / requirePaid", () => {
  it("khách → /signup kèm đường dẫn quay lại (đã mã hóa)", async () => {
    scenario = { user: null, paid: [] };
    expect(await redirectOf(() => requireUser("/payment?product=holland"))).toBe("/signup?redirectedFrom=%2Fpayment%3Fproduct%3Dholland");
    expect(await redirectOf(() => requirePaid(["knowdell"], "/knowdell/skills"))).toBe("/signup?redirectedFrom=%2Fknowdell%2Fskills");
  });

  it("đường dẫn quay lại không an toàn bị thay bằng /", async () => {
    scenario = { user: null, paid: [] };
    expect(await redirectOf(() => requireUser("//evil.com"))).toBe("/signup?redirectedFrom=%2F");
    expect(await redirectOf(() => requireUser("https://evil.com"))).toBe("/signup?redirectedFrom=%2F");
  });

  it("đã đăng nhập nhưng chưa trả phí → /payment?product=…", async () => {
    scenario = { user: { id: "u" }, paid: [] };
    expect(await redirectOf(() => requirePaid(["knowdell"], "/knowdell/skills"))).toBe("/payment?product=knowdell");
    expect(await redirectOf(() => requirePaid(["holland", "knowdell"], "/holland/quiz"))).toBe("/payment?product=holland");
  });

  it("trả MỘT trong các sản phẩm là đủ; sản phẩm khác không tính", async () => {
    scenario = { user: { id: "u" }, paid: ["knowdell"] };
    expect(await redirectOf(() => requirePaid(["holland", "knowdell"], "/holland/quiz"))).toBe("no-redirect");
    expect(await redirectOf(() => requirePaid(["holland"], "/holland/thanks"))).toBe("/payment?product=holland");
  });

  it("không đọc được thanh toán thì chặn, không cho qua", async () => {
    scenario = { user: { id: "u" }, paid: ["knowdell"], error: true };
    expect(await redirectOf(() => requirePaid(["knowdell"], "/knowdell/skills"))).toBe("/payment?product=knowdell&error=1");
  });
});

describe("các trang đã gắn kiểm tra phía trang", () => {
  const pages: [string, string, string][] = [
    ["../src/app/knowdell/quiz/page", "knowdell", "/knowdell/quiz"],
    ["../src/app/knowdell/skills/page", "knowdell", "/knowdell/skills"],
    ["../src/app/knowdell/interests/page", "knowdell", "/knowdell/interests"],
    ["../src/app/knowdell/thanks/page", "knowdell", "/knowdell/thanks"],
  ];

  it.each(pages)("%s: khách → /signup; chưa trả phí → /payment; đã trả phí → hiện trang", async (file, product, path) => {
    const page = (await import(file)).default as () => Promise<unknown>;
    scenario = { user: null, paid: [] };
    expect(await redirectOf(page)).toBe(`/signup?redirectedFrom=${encodeURIComponent(path)}`);
    scenario = { user: { id: "u" }, paid: [] };
    expect(await redirectOf(page)).toBe(`/payment?product=${product}`);
    scenario = { user: { id: "u" }, paid: [product] };
    expect(await redirectOf(page)).toBe("no-redirect");
  });

  it("/payment cần đăng nhập và nhớ sản phẩm", async () => {
    const page = (await import("../src/app/payment/page")).default as (p: { searchParams: Promise<{ product?: string }> }) => Promise<unknown>;
    scenario = { user: null, paid: [] };
    expect(await redirectOf(() => page({ searchParams: Promise.resolve({ product: "knowdell" }) }))).toBe("/signup?redirectedFrom=%2Fpayment%3Fproduct%3Dknowdell");
    expect(await redirectOf(() => page({ searchParams: Promise.resolve({ product: "khong-hop-le" }) }))).toBe("/signup?redirectedFrom=%2Fpayment%3Fproduct%3Dmbti");
    scenario = { user: { id: "u" }, paid: [] };
    expect(await redirectOf(() => page({ searchParams: Promise.resolve({ product: "knowdell" }) }))).toBe("no-redirect");
  });

  it("/payment?product=holland: Holland miễn phí nên vào thẳng bài làm", async () => {
    const page = (await import("../src/app/payment/page")).default as (p: { searchParams: Promise<{ product?: string }> }) => Promise<unknown>;
    scenario = { user: null, paid: [] };
    expect(await redirectOf(() => page({ searchParams: Promise.resolve({ product: "holland" }) }))).toBe("/holland/quiz");
  });
});

describe("safeInternalPath (chống open redirect)", () => {
  it.each([
    ["/", "/"], ["/knowdell/skills", "/knowdell/skills"], ["/profile?step=focus", "/profile?step=focus"], ["/a/b?x=1#frag", "/a/b?x=1#frag"],
    [undefined, "/"], [null, "/"], ["", "/"],
    ["//evil.com", "/"], ["///evil.com", "/"], ["/\\evil.com", "/"], ["https://evil.com", "/"], ["http://evil.com/x", "/"],
    ["javascript:alert(1)", "/"], ["evil.com", "/"], ["knowdell", "/"], ["/ok\r\nSet-Cookie: x=1", "/"], ["/ok\u0000", "/"],
    ["%2F%2Fevil.com", "/"], ["%2f%5cevil.com", "/"],
  ])("%j → %j", (input, expected) => expect(safeInternalPath(input as string | null | undefined)).toBe(expected));

  it("dùng fallback khi không hợp lệ", () => expect(safeInternalPath("//x", "/trang-chu")).toBe("/trang-chu"));
});

describe("/api/supabase-ping và CRON_SECRET", () => {
  beforeEach(() => vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 })));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const call = async (headers?: Record<string, string>) => {
    const { GET } = await import("../src/app/api/supabase-ping/route");
    return GET(new Request("https://www.tuvannghe.com/api/supabase-ping", { headers }));
  };

  it("chưa đặt CRON_SECRET: chạy như cũ", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(((await (await call()).json()) as { ok: boolean }).ok).toBe(true);
  });

  it("đã đặt CRON_SECRET: thiếu hoặc sai header → 401; đúng header → chạy", async () => {
    vi.stubEnv("CRON_SECRET", "bi-mat-cron");
    const none = await call();
    expect(none.status).toBe(401);
    expect(none.headers.get("cache-control")).toBe("no-store");
    expect((await call({ authorization: "Bearer sai" })).status).toBe(401);
    expect((await call({ authorization: "bi-mat-cron" })).status).toBe(401);
    expect((await call({ authorization: "Bearer bi-mat-cron" })).status).toBe(200);
  });
});

describe("scripts/check-middleware.mjs", () => {
  let dir = "";
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "mw-check-"))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const manifest = (body: unknown) => {
    mkdirSync(join(dir, ".next", "server"), { recursive: true });
    writeFileSync(join(dir, ".next", "server", "middleware-manifest.json"), typeof body === "string" ? body : JSON.stringify(body));
  };
  const run = () => spawnSync(process.execPath, [join(process.cwd(), "scripts", "check-middleware.mjs")], { cwd: dir, encoding: "utf8" });
  const entry = (regexp: string) => ({ "/": { name: "src/middleware", page: "/", matchers: [{ regexp }] } });
  const GOOD = "^/((?!_next/static|api/payments/webhook|api/supabase-ping|.*\\..*).*)$";

  it("middleware trống (bị bỏ qua vì đặt sai chỗ) → báo lỗi và thoát mã 1", () => {
    manifest({ version: 3, middleware: {} });
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("KHÔNG được nạp");
    expect(r.stderr).toContain("src/middleware.ts");
  });

  it("không có manifest (chưa build, hoặc Next đổi nơi lưu) → báo lỗi", () => {
    expect(run().status).toBe(1);
    expect(run().stderr).toContain("middleware-manifest.json");
  });

  it("manifest sai định dạng hoặc thiếu khóa middleware → báo lỗi rõ để cập nhật script", () => {
    manifest("{không phải json");
    expect(run().status).toBe(1);
    manifest({ version: 4, edgeFunctions: {} });
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("định dạng");
  });

  it("matcher không phủ trang cần bảo vệ → lỗi", () => {
    manifest({ middleware: entry("^/$") });
    expect(run().status).toBe(1);
  });

  it("matcher phủ webhook hoặc cron → lỗi (hai API này phải ngoài middleware)", () => {
    manifest({ middleware: entry("^/(.*)$") });
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("webhook");
  });

  it("middleware được nạp đúng → thoát mã 0", () => {
    manifest({ middleware: entry(GOOD) });
    const r = run();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("đã được nạp");
  });
});
