import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { middleware } from "../../src/middleware";

// Phân hệ tự kiểm tra đăng nhập ở layout và route handler, không phụ thuộc middleware.
// khách chưa đăng nhập
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) } }),
}));

const visit = (path: string) => middleware(new NextRequest(`https://www.tuvannghe.com${path}`));

describe("middleware — nhà tuyển dụng", () => {
  it.each(["/nhatuyendung", "/tuyendung"])("%s xem được không cần đăng nhập", async (path) => {
    expect((await visit(path)).headers.get("location")).toBeNull();
  });

  it.each(["/nhatuyendung/app", "/nhatuyendung/app/cai-dat", "/nhatuyendung/khac", "/tuyendung/admin"])(
    "%s chuyển tới trang đăng nhập",
    async (path) => {
      const location = new URL((await visit(path)).headers.get("location")!);
      expect(location.pathname).toBe("/signup");
      expect(location.searchParams.get("redirectedFrom")).toBe(path);
    },
  );

  it("API trả 401 JSON, không chuyển trang", async () => {
    const res = await visit("/api/nhatuyendung/extract");
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ error: "AUTH_REQUIRED" });
  });
});
