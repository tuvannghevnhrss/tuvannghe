/** Tạo đơn chỉ được ghi bằng service-role; phiên của người dùng chỉ đọc. */
import { beforeEach, describe, expect, it, vi } from "vitest";

let user: { id: string } | null;
let coupon: { discount: number; product: null; expires_at: null } | null;
let writeError: { code: string } | null;
let writes: { client: string; row: Record<string, unknown> }[];

const client = (name: string) => ({
  auth: { getUser: async () => ({ data: { user } }) },
  from: (table: string) => {
    const query: Record<string, unknown> = {
      select: () => query,
      eq: () => query,
      insert: (row: Record<string, unknown>) => (writes.push({ client: name, row }), query),
      upsert: (row: Record<string, unknown>) => (writes.push({ client: name, row }), query),
      maybeSingle: async () => ({ data: table === "coupons" ? coupon : null, error: null }),
      single: async () => ({ data: writeError ? null : { id: 1 }, error: writeError }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: writeError }),
    };
    return query;
  },
});

vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => client("user") }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => client("admin") }));
vi.mock("@/lib/settings/flags", () => ({ isFeatureEnabled: async () => false }));

import { POST } from "../src/app/api/payments/checkout/route";

const checkout = (body: unknown) => POST(new Request("http://localhost/api/payments/checkout", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  user = { id: "u1" };
  coupon = null;
  writeError = null;
  writes = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("tạo đơn", () => {
  it("đơn chờ thanh toán: ghi bằng service-role, bỏ qua user_id, số tiền và trạng thái do trình duyệt gửi", async () => {
    const res = await checkout({ product: "interview_pro", user_id: "nguoi-khac", amount: 1, status: "paid" });
    expect(res.status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(writes[0].client).toBe("admin");
    expect(writes[0].row).toMatchObject({ user_id: "u1", status: "pending", amount: 199_000 });
  });

  it("mã giảm 100%: ghi bằng service-role, và báo lỗi nếu ghi không được", async () => {
    coupon = { discount: 999_999, product: null, expires_at: null };
    expect(await (await checkout({ product: "knowdell", coupon: "FREE" })).json()).toEqual({ free: true });
    expect(writes[0]).toMatchObject({ client: "admin", row: { status: "paid", amount: 0, promo_code: "FREE" } });
    writeError = { code: "X" };
    expect((await checkout({ product: "knowdell", coupon: "FREE" })).status).toBe(500);
  });

  it("sản phẩm miễn phí không tạo đơn; khách chưa đăng nhập bị từ chối", async () => {
    await checkout({ product: "mbti" });
    await checkout({ product: "holland" });
    expect(writes).toEqual([]);
    user = null;
    expect((await checkout({ product: "knowdell" })).status).toBe(401);
  });
});
