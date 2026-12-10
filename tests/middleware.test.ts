/**
 * Middleware theo 4 vai: khách, đã đăng nhập chưa trả phí, đã trả phí, admin.
 * Supabase được giả lập (không gọi mạng): kiểm tra đúng quyết định của middleware (mã, Location, JSON 401, 404).
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Scenario = {
  user: { id: string; email?: string } | null;
  adminRow?: boolean;
  paid?: string[];
  paymentsError?: boolean;
  getUserThrows?: boolean;
  /** Giả lập Supabase làm mới token: gọi setAll với cookie mới. */
  refresh?: boolean;
};
let scenario: Scenario;
const queries: { table: string; products?: string[] }[] = [];

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: { setAll: (c: { name: string; value: string; options?: object }[]) => void } }) => ({
    auth: {
      getUser: async () => {
        if (scenario.getUserThrows) throw new Error("mạng lỗi");
        if (scenario.refresh) options.cookies.setAll([{ name: "sb-test-auth-token", value: "token-moi", options: { path: "/" } }]);
        return { data: { user: scenario.user }, error: null };
      },
    },
    from: (table: string) => {
      const q: { table: string; products?: string[] } = { table };
      queries.push(q);
      const builder: Record<string, unknown> = {};
      const result = () => {
        if (table === "admin_users") return { data: scenario.adminRow ? { role: "admin" } : null, error: null };
        if (scenario.paymentsError) return { data: null, error: { code: "XX000", message: "DB lỗi" } };
        const rows = (scenario.paid ?? []).filter((p) => q.products?.includes(p)).map((p) => ({ id: p }));
        return { data: rows, error: null };
      };
      Object.assign(builder, {
        select: () => builder,
        eq: () => builder,
        in: (_col: string, values: string[]) => ((q.products = values), builder),
        limit: () => builder,
        maybeSingle: async () => result(),
        then: (resolve: (v: unknown) => unknown) => resolve(result()),
      });
      return builder;
    },
  }),
}));

import { config, middleware } from "../src/middleware";

const HOST = "https://www.tuvannghe.com";
const SESSION = "sb-abc-auth-token=giatri";
const visit = (path: string, init?: { cookie?: string; method?: string }) =>
  middleware(new NextRequest(`${HOST}${path}`, { method: init?.method, headers: init?.cookie ? { cookie: init.cookie } : undefined }));

/** Mô tả kết quả: "pass" | "404" | "401" | "-> /đích?query". */
async function outcome(res: Response): Promise<string> {
  const location = res.headers.get("location");
  if (location) {
    const u = new URL(location);
    return `-> ${u.pathname}${u.search}`;
  }
  if (res.status === 404) return "404";
  if (res.status === 401) return "401";
  return res.headers.get("x-middleware-next") === "1" ? "pass" : `status ${res.status}`;
}

beforeEach(() => {
  queries.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("ADMIN_EMAILS", "boss@example.com");
});
afterEach(() => vi.unstubAllEnvs());

describe("khách (chưa đăng nhập, không có cookie phiên)", () => {
  beforeEach(() => (scenario = { user: null }));

  it.each(["/", "/career", "/blog", "/blog/bai-viet", "/tuyendung", "/nhatuyendung", "/pricing", "/privacy", "/mbti", "/mbti/thanks", "/holland", "/knowdell", "/interview", "/auth/update-password", "/signup", "/api/interview/roles"])(
    "%s xem được",
    async (path) => expect(await outcome(await visit(path))).toBe("pass"),
  );

  it.each([
    ["/knowdell/skills", "/signup?redirectedFrom=%2Fknowdell%2Fskills"],
    ["/knowdell/interests", "/signup?redirectedFrom=%2Fknowdell%2Finterests"],
    ["/holland/quiz", "/signup?redirectedFrom=%2Fholland%2Fquiz"],
    ["/profile", "/signup?redirectedFrom=%2Fprofile"],
    ["/account", "/signup?redirectedFrom=%2Faccount"],
    ["/payment?product=holland", "/signup?redirectedFrom=%2Fpayment%3Fproduct%3Dholland"],
    ["/mbti/quiz?start=1", "/signup?redirectedFrom=%2Fmbti%2Fquiz%3Fstart%3D1"],
    ["/nhatuyendung/app", "/signup?redirectedFrom=%2Fnhatuyendung%2Fapp"],
    ["/nhatuyendung/app/cai-dat", "/signup?redirectedFrom=%2Fnhatuyendung%2Fapp%2Fcai-dat"],
    ["/admin", "/signup?redirectedFrom=%2Fadmin"],
    ["/tuyendung/admin", "/signup?redirectedFrom=%2Ftuyendung%2Fadmin"],
    ["/trang-chua-khai-bao", "/signup?redirectedFrom=%2Ftrang-chua-khai-bao"],
  ])("%s → chuyển tới đăng nhập, giữ đường dẫn và query", async (path, target) => {
    expect(await outcome(await visit(path))).toBe(`-> ${target}`);
  });

  it.each(["/api/knowdell", "/api/chat", "/api/payments/checkout", "/api/admin/jobs", "/api/nhatuyendung/extract", "/api/khong-co"])(
    "%s trả JSON 401, không chuyển trang",
    async (path) => {
      const res = await visit(path);
      expect(res.status).toBe(401);
      expect(res.headers.get("location")).toBeNull();
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(await res.json()).toMatchObject({ error: "AUTH_REQUIRED" });
    },
  );

  it("khách không có cookie thì không hỏi Supabase (nhanh)", async () => {
    await visit("/knowdell/skills");
    await visit("/");
    expect(queries).toEqual([]);
  });

  it("chặn open redirect: redirectedFrom luôn là đường dẫn nội bộ", async () => {
    // đường dẫn bắt đầu bằng // không được trở thành đích chuyển hướng ra ngoài
    const res = await middleware(new NextRequest(`${HOST}//evil.com/knowdell`));
    const location = new URL(res.headers.get("location")!);
    expect(location.host).toBe("www.tuvannghe.com");
    expect(location.pathname).toBe("/signup");
    expect(location.searchParams.get("redirectedFrom")?.startsWith("//")).toBe(false);

    const q = new URL((await visit("/profile?next=//evil.com&x=\\evil")).headers.get("location")!);
    expect(q.host).toBe("www.tuvannghe.com");
    // query lạ được giữ nguyên (không ảnh hưởng nơi đến); phần đường dẫn vẫn là nội bộ
    expect(q.searchParams.get("redirectedFrom")).toBe("/profile?next=//evil.com&x=\\evil");
  });

  it("?code= ở trang khác → /auth/callback", async () => {
    const loc = new URL((await visit("/knowdell?code=abc")).headers.get("location")!);
    expect(loc.pathname).toBe("/auth/callback");
    expect(loc.searchParams.get("redirectedFrom")).toBe("/knowdell");
    // ở chính /auth/callback thì không chuyển nữa
    expect(await outcome(await visit("/auth/callback?code=abc"))).toBe("pass");
  });
});

describe("đã đăng nhập, chưa trả phí", () => {
  beforeEach(() => (scenario = { user: { id: "u1", email: "a@x.vn" }, paid: [] }));
  const go = (path: string) => visit(path, { cookie: SESSION });

  it.each(["/", "/career", "/holland", "/knowdell", "/profile", "/payment", "/account", "/mbti/quiz", "/mbti/result", "/nhatuyendung/app", "/api/knowdell", "/api/chat", "/auth/update-password"])(
    "%s vào được",
    async (path) => expect(await outcome(await go(path))).toBe("pass"),
  );

  it.each([
    ["/holland/quiz", "/payment?product=holland"],
    ["/holland/result", "/payment?product=holland"],
    ["/holland/thanks", "/payment?product=holland"],
    ["/knowdell/quiz", "/payment?product=knowdell"],
    ["/knowdell/skills", "/payment?product=knowdell"],
    ["/knowdell/interests", "/payment?product=knowdell"],
    ["/knowdell/thanks", "/payment?product=knowdell"],
  ])("%s → %s", async (path, target) => expect(await outcome(await go(path))).toBe(`-> ${target}`));

  it.each(["/admin", "/admin/users", "/tuyendung/admin"])("%s → 404 (không lộ route)", async (path) => {
    expect(await outcome(await go(path))).toBe("404");
  });
});

describe("đã trả phí", () => {
  it("Holland trả phí vào được quiz, kết quả, cảm ơn; chưa mua Knowdell thì bị chặn ở Knowdell", async () => {
    scenario = { user: { id: "u2" }, paid: ["holland"] };
    for (const p of ["/holland/quiz", "/holland/result", "/holland/thanks"]) expect(await outcome(await visit(p, { cookie: SESSION })), p).toBe("pass");
    expect(await outcome(await visit("/knowdell/skills", { cookie: SESSION }))).toBe("-> /payment?product=knowdell");
  });

  it("Knowdell trả phí vào được các trang Knowdell, và quiz Holland (giữ điều kiện cũ: Holland hoặc Knowdell) nhưng không vào trang cảm ơn của Holland", async () => {
    scenario = { user: { id: "u3" }, paid: ["knowdell"] };
    for (const p of ["/knowdell/quiz", "/knowdell/skills", "/knowdell/interests", "/knowdell/thanks", "/holland/quiz", "/holland/result"]) {
      expect(await outcome(await visit(p, { cookie: SESSION })), p).toBe("pass");
    }
    expect(await outcome(await visit("/holland/thanks", { cookie: SESSION }))).toBe("-> /payment?product=holland");
  });

  it("truy vấn thanh toán lỗi thì CHẶN (không cho qua), kèm error=1, không log mã người dùng", async () => {
    scenario = { user: { id: "u-bi-mat-123" }, paymentsError: true };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await outcome(await visit("/knowdell/skills", { cookie: SESSION }))).toBe("-> /payment?product=knowdell&error=1");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("u-bi-mat-123");
    spy.mockRestore();
  });
});

describe("admin", () => {
  it("admin trong bảng admin_users vào được trang quản trị", async () => {
    scenario = { user: { id: "adm", email: "a@x.vn" }, adminRow: true };
    for (const p of ["/admin", "/admin/users", "/tuyendung/admin"]) expect(await outcome(await visit(p, { cookie: SESSION })), p).toBe("pass");
  });

  it("email trong ADMIN_EMAILS là admin khởi tạo; người khác thì 404", async () => {
    scenario = { user: { id: "boss", email: "BOSS@example.com" }, adminRow: false };
    expect(await outcome(await visit("/admin", { cookie: SESSION }))).toBe("pass");
    scenario = { user: { id: "x", email: "nguoi-la@example.com" }, adminRow: false };
    expect(await outcome(await visit("/admin", { cookie: SESSION }))).toBe("404");
  });
});

describe("cookie phiên", () => {
  it("cookie còn nhưng phiên không hợp lệ (hết hạn, bị thu hồi) → coi như khách", async () => {
    scenario = { user: null };
    expect(await outcome(await visit("/profile", { cookie: SESSION }))).toBe("-> /signup?redirectedFrom=%2Fprofile");
    expect((await visit("/api/chat", { cookie: SESSION })).status).toBe(401);
    expect(await outcome(await visit("/blog", { cookie: SESSION }))).toBe("pass"); // trang công khai vẫn xem được
  });

  it("lỗi mạng khi hỏi Supabase thì không làm hỏng trang công khai, và trang bảo vệ coi như khách", async () => {
    scenario = { user: { id: "u" }, getUserThrows: true };
    expect(await outcome(await visit("/", { cookie: SESSION }))).toBe("pass");
    expect(await outcome(await visit("/profile", { cookie: SESSION }))).toBe("-> /signup?redirectedFrom=%2Fprofile");
  });

  it("token được làm mới thì cookie mới đi kèm cả khi middleware chuyển hướng hay trả 404", async () => {
    scenario = { user: { id: "u" }, paid: [], refresh: true };
    const pass = await visit("/profile", { cookie: SESSION });
    expect(pass.headers.get("set-cookie")).toContain("sb-test-auth-token=token-moi");
    const redirect = await visit("/knowdell/skills", { cookie: SESSION });
    expect(redirect.headers.get("location")).toContain("/payment");
    expect(redirect.headers.get("set-cookie")).toContain("sb-test-auth-token=token-moi");
    scenario = { user: { id: "u" }, adminRow: false, refresh: true };
    const notFound = await visit("/admin", { cookie: SESSION });
    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("set-cookie")).toContain("sb-test-auth-token=token-moi");
  });
});

describe("matcher", () => {
  // Next dùng cú pháp path-to-regexp; nhóm đảo (?!…) ở đây tương đương với biểu thức chính quy sau
  const re = new RegExp(`^${config.matcher[0]}$`);

  it.each(["/", "/knowdell/skills", "/admin", "/api/chat", "/api/knowdell", "/api/interview/roles", "/nhatuyendung/app", "/api/payments/status", "/api/payments/checkout"])(
    "%s đi qua middleware",
    (path) => expect(re.test(path)).toBe(true),
  );

  it.each(["/api/payments/webhook", "/api/supabase-ping", "/favicon.ico", "/robots.txt", "/sitemap.xml", "/_next/static/chunks/a.js", "/_next/image", "/logo.png", "/images/anh.webp"])(
    "%s KHÔNG đi qua middleware (bên ngoài gọi, hoặc file tĩnh)",
    (path) => expect(re.test(path)).toBe(false),
  );
});
