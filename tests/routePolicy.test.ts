import { readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePath, policyFor, routePolicy, type RoutePolicy } from "../src/lib/routePolicy";

const PUBLIC: RoutePolicy = { kind: "public" };
const AUTH: RoutePolicy = { kind: "auth" };
const ADMIN: RoutePolicy = { kind: "admin" };
const API_AUTH: RoutePolicy = { kind: "api-auth" };
const paid = (...products: ("holland" | "knowdell" | "mbti")[]): RoutePolicy => ({ kind: "paid", products });

describe("routePolicy: bảng chính sách đã được duyệt", () => {
  it.each<[string, RoutePolicy]>([
    // công khai
    ["/", PUBLIC], ["/signup", PUBLIC], ["/auth/callback", PUBLIC], ["/auth/confirm", PUBLIC], ["/auth/update-password", PUBLIC],
    ["/blog", PUBLIC], ["/blog/mot-bai-viet", PUBLIC], ["/blog/a/b", PUBLIC], ["/phongtran", PUBLIC],
    ["/tuyendung", PUBLIC], ["/tuyendung/ten-tin", PUBLIC], ["/nhatuyendung", PUBLIC], ["/career", PUBLIC], ["/pricing", PUBLIC],
    ["/privacy", PUBLIC], ["/terms", PUBLIC], ["/refund", PUBLIC],
    ["/mbti", PUBLIC], ["/mbti/thanks", PUBLIC], ["/holland", PUBLIC], ["/knowdell", PUBLIC],
    ["/interview", PUBLIC], ["/interview/dashboard", PUBLIC], ["/interview/session/abc", PUBLIC], ["/interview/module-3/live", PUBLIC],
    // cần đăng nhập
    ["/account", AUTH], ["/profile", AUTH], ["/profile/focus", AUTH], ["/chat", AUTH], ["/payment", AUTH],
    ["/mbti/quiz", AUTH], ["/mbti/result", AUTH],
    ["/nhatuyendung/app", AUTH], ["/nhatuyendung/app/cai-dat", AUTH], ["/nhatuyendung/app/kho-ung-vien", AUTH],
    // trả phí
    ["/holland/quiz", paid("holland", "knowdell")], ["/holland/result", paid("holland", "knowdell")], ["/holland/thanks", paid("holland")],
    ["/knowdell/quiz", paid("knowdell")], ["/knowdell/skills", paid("knowdell")], ["/knowdell/interests", paid("knowdell")], ["/knowdell/thanks", paid("knowdell")],
    // quản trị
    ["/admin", ADMIN], ["/admin/users", ADMIN], ["/admin/users/abc", ADMIN], ["/admin/questions/knowdell/skills", ADMIN], ["/tuyendung/admin", ADMIN],
    // API
    ["/api/auth/anything", PUBLIC], ["/api/interview/roles", PUBLIC], ["/api/interview/session/abc/answers", PUBLIC],
    ["/api/payments/webhook", PUBLIC], ["/api/supabase-ping", PUBLIC],
    ["/api/chat", API_AUTH], ["/api/knowdell", API_AUTH], ["/api/mbti/status", API_AUTH], ["/api/holland", API_AUTH], ["/api/profile/share", API_AUTH],
    ["/api/payments/checkout", API_AUTH], ["/api/payments/status", API_AUTH], ["/api/admin/jobs", API_AUTH], ["/api/nhatuyendung/ai/jd", API_AUTH],
    ["/api/nhatuyendung/extract", API_AUTH], ["/api/career/plan", API_AUTH], ["/api/does-not-exist", API_AUTH],
  ])("%s", (path, expected) => expect(routePolicy(path)).toEqual(expected));
});

describe("routePolicy: cách khớp đường dẫn", () => {
  it("khớp theo đoạn, không theo tiền tố chuỗi: /holland-xyz không khớp /holland", () => {
    expect(policyFor("/holland-xyz")).toEqual({ policy: AUTH, rule: null });
    expect(policyFor("/knowdell-skills").rule).toBeNull();
    expect(policyFor("/administrator").rule).toBeNull();
    expect(routePolicy("/administrator")).toEqual(AUTH);
    expect(routePolicy("/apiary")).toEqual(AUTH); // không phải /api
    expect(routePolicy("/api-docs")).toEqual(AUTH);
  });

  it("bỏ dấu / thừa ở cuối và dấu / lặp", () => {
    expect(routePolicy("/admin/")).toEqual(ADMIN);
    expect(routePolicy("/admin///users//")).toEqual(ADMIN);
    expect(routePolicy("/knowdell/skills/")).toEqual(paid("knowdell"));
    expect(routePolicy("/blog/a/b/")).toEqual(PUBLIC);
    expect(normalizePath("/Admin//Users/")).toBe("/admin/users");
    expect(normalizePath("")).toBe("/");
  });

  it("không phân biệt chữ hoa/thường: bảo vệ rộng hơn, không bao giờ hẹp hơn", () => {
    expect(routePolicy("/ADMIN")).toEqual(ADMIN);
    expect(routePolicy("/Knowdell/Skills")).toEqual(paid("knowdell"));
    expect(routePolicy("/API/Chat")).toEqual(API_AUTH);
    expect(routePolicy("/Holland/Quiz")).toEqual(paid("holland", "knowdell"));
  });

  it("luật cụ thể thắng luật chung", () => {
    expect(policyFor("/tuyendung/admin/x").rule).toBe("/tuyendung/admin");
    expect(routePolicy("/tuyendung/admin/x")).toEqual(ADMIN);
    expect(routePolicy("/tuyendung/ten-tin")).toEqual(PUBLIC);
    expect(policyFor("/api/payments/webhook").rule).toBe("/api/payments/webhook");
    // chỉ đúng đường dẫn webhook là công khai
    expect(routePolicy("/api/payments/webhook/extra")).toEqual(API_AUTH);
    expect(routePolicy("/api/payments/checkout")).toEqual(API_AUTH);
    expect(routePolicy("/nhatuyendung")).toEqual(PUBLIC);
    expect(routePolicy("/nhatuyendung/app")).toEqual(AUTH);
    expect(routePolicy("/nhatuyendung/khac")).toEqual(AUTH);
  });

  it("trang chưa có luật tường minh mặc định cần đăng nhập (đóng), API mặc định api-auth", () => {
    expect(policyFor("/mot-trang-moi")).toEqual({ policy: AUTH, rule: null });
    expect(policyFor("/api/moi/route")).toEqual({ policy: API_AUTH, rule: "/api" }); // luật chung cho mọi API: đóng theo mặc định
    // chỉ trang giới thiệu công khai, mọi thứ con của /holland, /knowdell, /mbti chưa khai báo đều đóng
    expect(routePolicy("/holland/khac")).toEqual(AUTH);
    expect(routePolicy("/knowdell/khac")).toEqual(AUTH);
    expect(routePolicy("/mbti/khac")).toEqual(AUTH);
  });
});

/** Đường dẫn của mọi `page.tsx` và `route.ts` trong src/app (bỏ nhóm `(…)`, đổi `[x]` thành giá trị mẫu). */
function appRoutes(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name === "page.tsx" || name === "route.ts") {
        const rel = dir.slice(join(process.cwd(), "src", "app").length).split(sep).filter((s) => s && !/^\(.*\)$/.test(s));
        out.push(`/${rel.map((s) => (/^\[.*\]$/.test(s) ? "mau" : s)).join("/")}`);
      }
    }
  };
  walk(join(process.cwd(), "src", "app"));
  return out;
}

describe("routePolicy: mọi trang và API hiện có đều có luật tường minh", () => {
  const routes = appRoutes();

  it("tìm thấy các route của ứng dụng", () => {
    expect(routes.length).toBeGreaterThan(100);
    expect(routes).toContain("/knowdell/skills");
    expect(routes).toContain("/api/payments/webhook");
  });

  it("không TRANG nào rơi vào mặc định: thêm trang mới buộc phải chọn mức bảo vệ (API đã có luật chung /api đóng theo mặc định)", () => {
    const unruled = routes.filter((r) => !r.startsWith("/api") && policyFor(r).rule === null);
    expect(unruled, `Chưa có luật cho: ${unruled.join(", ")}. Thêm vào RULES trong src/lib/routePolicy.ts`).toEqual([]);
  });

  it("mọi trang admin và mọi route /api/admin đều bị bảo vệ", () => {
    for (const r of routes.filter((x) => x.startsWith("/admin"))) expect(routePolicy(r).kind, r).toBe("admin");
    for (const r of routes.filter((x) => x.startsWith("/api/admin"))) expect(routePolicy(r).kind, r).toBe("api-auth");
  });

  it("chỉ các API cố ý công khai mới là public", () => {
    const publicApis = routes.filter((r) => r.startsWith("/api") && routePolicy(r).kind === "public").sort();
    for (const r of publicApis) {
      expect(r.startsWith("/api/auth") || r.startsWith("/api/interview") || r === "/api/payments/webhook" || r === "/api/supabase-ping", r).toBe(true);
    }
    expect(publicApis).toContain("/api/payments/webhook");
    expect(publicApis).toContain("/api/supabase-ping");
  });
});
