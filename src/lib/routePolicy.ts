/**
 * Chính sách truy cập theo đường dẫn: MỘT bảng + MỘT hàm thuần cho cả middleware và test.
 * Không rải điều kiện `if` trong middleware: trang / API nào công khai, cần đăng nhập, trả phí hay chỉ admin đều khai báo ở RULES.
 *
 * Quy tắc khớp:
 * - Theo từng đoạn (segment), không so chuỗi trần: `/holland-xyz` KHÔNG khớp `/holland`.
 * - Bỏ dấu `/` thừa ở cuối, không phân biệt chữ hoa/thường (bảo vệ rộng hơn, không bao giờ hẹp hơn).
 * - Luật cụ thể (dài hơn) thắng luật chung: `/tuyendung/admin` thắng `/tuyendung/*`.
 * - Không có luật nào khớp: trang → `auth`, `/api/*` → `api-auth` (mặc định đóng, thêm trang mới phải chọn mức rõ ràng;
 *   test kiểm tra mọi trang hiện có đều có luật tường minh).
 */

import { CAREER_BUNDLE_PRODUCTS, type CareerBundleProduct } from "@/lib/entitlements";

export type Product = "holland" | "mbti" | CareerBundleProduct;

export type RoutePolicy =
  | { kind: "public" }
  | { kind: "auth" }
  | { kind: "admin" }
  /** Đã trả phí MỘT trong các sản phẩm liệt kê (khớp đúng bản ghi `payments.product`). */
  | { kind: "paid"; products: Product[] }
  /** API cần đăng nhập: chưa đăng nhập thì trả JSON 401, không chuyển trang. */
  | { kind: "api-auth" };

type Rule = {
  /** Đường dẫn gốc của luật. */
  path: string;
  /** true: áp dụng cho cả cây con (`/blog` → `/blog/abc`). false: chỉ đúng đường dẫn đó. */
  subtree?: boolean;
  policy: RoutePolicy;
};

const PUBLIC: RoutePolicy = { kind: "public" };
const AUTH: RoutePolicy = { kind: "auth" };
const ADMIN: RoutePolicy = { kind: "admin" };
const API_AUTH: RoutePolicy = { kind: "api-auth" };
const paid = (...products: Product[]): RoutePolicy => ({ kind: "paid", products });

export const RULES: Rule[] = [
  /* ---------- Công khai (trang giới thiệu, SEO, pháp lý, đăng nhập) ---------- */
  { path: "/", policy: PUBLIC },
  { path: "/signup", policy: PUBLIC },
  { path: "/auth", subtree: true, policy: PUBLIC }, // callback, confirm, update-password (trang tự xử lý khi chưa có phiên)
  { path: "/blog", subtree: true, policy: PUBLIC },
  { path: "/phongtran", subtree: true, policy: PUBLIC },
  { path: "/tuyendung", subtree: true, policy: PUBLIC },
  { path: "/nhatuyendung", policy: PUBLIC }, // chỉ trang giới thiệu; /nhatuyendung/app/* ở dưới
  { path: "/career", policy: PUBLIC },
  { path: "/pricing", policy: PUBLIC },
  { path: "/privacy", policy: PUBLIC },
  { path: "/terms", policy: PUBLIC },
  { path: "/refund", policy: PUBLIC },
  { path: "/mbti", policy: PUBLIC },
  { path: "/mbti/thanks", policy: PUBLIC },
  { path: "/holland", policy: PUBLIC },
  { path: "/holland/quiz", policy: PUBLIC }, // miễn phí, khách làm được ngay; đăng nhập chỉ để lưu kết quả
  { path: "/holland/result", policy: PUBLIC },
  { path: "/knowdell", policy: PUBLIC },
  { path: "/interview", subtree: true, policy: PUBLIC }, // có chế độ khách; các trang / API tự kiểm tra

  /* ---------- Cần đăng nhập ---------- */
  { path: "/account", subtree: true, policy: AUTH },
  { path: "/profile", subtree: true, policy: AUTH },
  { path: "/chat", subtree: true, policy: AUTH },
  { path: "/payment", subtree: true, policy: AUTH },
  { path: "/mbti/quiz", policy: AUTH }, // MBTI miễn phí, chỉ cần đăng nhập
  { path: "/mbti/result", policy: AUTH },
  { path: "/nhatuyendung/app", subtree: true, policy: AUTH },

  /* ---------- Đã trả phí ---------- */
  // trọn bộ hướng nghiệp: mua riêng hoặc có trong gói phỏng vấn (src/lib/entitlements.ts)
  { path: "/knowdell/quiz", policy: paid(...CAREER_BUNDLE_PRODUCTS) },
  { path: "/knowdell/skills", policy: paid(...CAREER_BUNDLE_PRODUCTS) },
  { path: "/knowdell/interests", policy: paid(...CAREER_BUNDLE_PRODUCTS) },
  { path: "/knowdell/thanks", policy: paid(...CAREER_BUNDLE_PRODUCTS) },

  /* ---------- Quản trị ---------- */
  { path: "/admin", subtree: true, policy: ADMIN },
  { path: "/tuyendung/admin", subtree: true, policy: ADMIN },

  /* ---------- API ---------- */
  { path: "/api/auth", subtree: true, policy: PUBLIC },
  { path: "/api/interview", subtree: true, policy: PUBLIC }, // chế độ khách; các route tự kiểm tra
  { path: "/api/payments/webhook", policy: PUBLIC }, // cổng thanh toán gọi vào, route tự kiểm tra secret
  { path: "/api/supabase-ping", policy: PUBLIC }, // cron của Vercel, route tự kiểm tra CRON_SECRET
  { path: "/api", subtree: true, policy: API_AUTH },
];

const segmentsOf = (pathname: string) => pathname.toLowerCase().split("/").filter(Boolean);

/** Đường dẫn chuẩn hóa dùng để khớp (chữ thường, bỏ dấu `/` thừa). */
export const normalizePath = (pathname: string) => `/${segmentsOf(pathname).join("/")}`;

const PARSED = RULES.map((rule) => ({ rule, segments: segmentsOf(rule.path) }));

function matches(rule: { segments: string[]; rule: Rule }, segments: string[]): boolean {
  const base = rule.segments;
  if (segments.length < base.length) return false;
  if (!rule.rule.subtree && segments.length !== base.length) return false;
  return base.every((s, i) => segments[i] === s);
}

export type PolicyMatch = {
  policy: RoutePolicy;
  /** Luật đã khớp; null nếu dùng mặc định (chưa có luật tường minh). */
  rule: string | null;
};

export function policyFor(pathname: string): PolicyMatch {
  const segments = segmentsOf(pathname);
  let best: (typeof PARSED)[number] | null = null;
  for (const candidate of PARSED) {
    if (!matches(candidate, segments)) continue;
    // luật dài hơn (cụ thể hơn) thắng; cùng độ dài thì luật không-subtree (đúng đường dẫn) thắng
    if (!best || candidate.segments.length > best.segments.length) best = candidate;
  }
  if (best) return { policy: best.rule.policy, rule: best.rule.path };
  return { policy: segments[0] === "api" ? API_AUTH : AUTH, rule: null };
}

export const routePolicy = (pathname: string): RoutePolicy => policyFor(pathname).policy;
