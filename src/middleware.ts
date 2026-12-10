/* -------------------------------------------------------------------------- *
 * Middleware: làm mới phiên Supabase + áp chính sách truy cập (src/lib/routePolicy.ts).
 *
 * LƯU Ý: dự án dùng thư mục `src/app`, nên Next.js chỉ nạp middleware ở `src/middleware.ts`
 * (file cùng tên ở thư mục gốc bị bỏ qua). `scripts/check-middleware.mjs` chạy sau mỗi lần build để
 * chắc chắn middleware thật sự được nạp.
 *
 * Không ghi log thông tin cá nhân hay token.
 * -------------------------------------------------------------------------- */
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/admin/getAdminUser";
import { STATUS } from "@/lib/constants";
import { policyFor, type Product } from "@/lib/routePolicy";
import { safeInternalPath } from "@/lib/safeRedirect";

export const config = {
  // bỏ qua: file tĩnh, ảnh tối ưu, favicon, robots/sitemap, và hai API do bên ngoài gọi (không cần phiên, không được chuyển hướng)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/payments/webhook|api/supabase-ping|.*\\..*).*)"],
};

/** Cookie phiên của Supabase: `sb-<ref>-auth-token` (có thể chia thành `.0`, `.1`). */
const SESSION_COOKIE = /^sb-.+-auth-token/;

const noStore = { "Cache-Control": "no-store" };

/** Giữ lại cookie phiên vừa được làm mới khi trả về một phản hồi khác (chuyển hướng, 401, 404). */
function withCookies(target: NextResponse, from: NextResponse): NextResponse {
  from.cookies.getAll().forEach((cookie) => target.cookies.set(cookie));
  return target;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  /* Có ?code= ở trang khác → chuyển về /auth/callback (đăng nhập bằng PKCE) */
  if (req.nextUrl.searchParams.has("code") && pathname !== "/auth/callback") {
    const callbackUrl = req.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    callbackUrl.searchParams.set("redirectedFrom", safeInternalPath(pathname || "/"));
    return NextResponse.redirect(callbackUrl);
  }

  const { policy } = policyFor(pathname);
  const hasSessionCookie = req.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name));

  const toSignup = () => {
    const url = req.nextUrl.clone();
    url.pathname = "/signup";
    url.search = "";
    url.searchParams.set("redirectedFrom", safeInternalPath(`${pathname}${search}`));
    return NextResponse.redirect(url);
  };
  const guestDenied = () =>
    policy.kind === "api-auth"
      ? NextResponse.json({ error: "AUTH_REQUIRED", message: "Vui lòng đăng nhập." }, { status: 401, headers: noStore })
      : toSignup();

  /* Khách không có cookie phiên: không cần hỏi Supabase */
  if (!hasSessionCookie) return policy.kind === "public" ? NextResponse.next() : guestDenied();

  /* ------------------------------------------------------------------ *
   * Có cookie phiên: tạo client theo mẫu @supabase/ssr để làm mới cookie
   * ------------------------------------------------------------------ */
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookiesToSet) => {
        /* cập nhật vào cả request lẫn response để các lớp sau thấy cùng một phiên */
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  /* getUser() xác thực với máy chủ Supabase (không tin cookie) và làm mới token hết hạn */
  let user: User | null = null;
  try {
    user = (await supabase.auth.getUser()).data.user;
  } catch {
    user = null;
  }

  if (policy.kind === "public") return res;
  if (!user) return withCookies(guestDenied(), res);
  if (policy.kind === "auth" || policy.kind === "api-auth") return res;

  /* Back Office: phải có trong admin_users hoặc ADMIN_EMAILS (bootstrap). Người khác nhận 404, không lộ route. */
  if (policy.kind === "admin") {
    const admin = await getAdminUser(supabase, user).catch(() => null);
    return admin ? res : withCookies(new NextResponse("Not Found", { status: 404, headers: noStore }), res);
  }

  /* Trả phí: có bản ghi payments đã thanh toán của một trong các sản phẩm. Lỗi truy vấn thì CHẶN (không cho qua). */
  const products: Product[] = policy.products;
  const payUrl = (extra?: Record<string, string>) => {
    const url = req.nextUrl.clone();
    url.pathname = "/payment";
    url.search = "";
    url.searchParams.set("product", products[0]);
    Object.entries(extra ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
    return withCookies(NextResponse.redirect(url), res);
  };

  const { data, error } = await supabase
    .from("payments")
    .select("id")
    .eq("user_id", user.id)
    .in("product", products)
    .eq("status", STATUS.PAID)
    .limit(1);

  if (error) {
    console.error("middleware: không đọc được trạng thái thanh toán", error.code ?? "");
    return payUrl({ error: "1" });
  }
  return data && data.length > 0 ? res : payUrl();
}
