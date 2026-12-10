/**
 * Kiểm tra quyền ở phía trang (server component). Đây là lớp phòng thủ THỨ HAI sau middleware:
 * nếu middleware cấu hình sai hay không được nạp, các trang trả phí / cần đăng nhập vẫn không lộ nội dung.
 * Dùng chung một chỗ để điều kiện "đã trả phí" không bị viết lại ở nhiều nơi.
 */
import { redirect } from "next/navigation";
import { STATUS } from "@/lib/constants";
import type { Product } from "@/lib/routePolicy";
import { safeInternalPath } from "@/lib/safeRedirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Chưa đăng nhập → chuyển tới /signup (quay lại `returnTo` sau khi đăng nhập). */
export async function requireUser(returnTo: string) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/signup?redirectedFrom=${encodeURIComponent(safeInternalPath(returnTo))}`);
  return { supabase, user };
}

/** Chưa đăng nhập → /signup; chưa trả phí (hoặc không đọc được) → /payment. Trả phí MỘT trong các sản phẩm là đủ. */
export async function requirePaid(products: Product[], returnTo: string) {
  const { supabase, user } = await requireUser(returnTo);
  const { data, error } = await supabase
    .from("payments")
    .select("id")
    .eq("user_id", user.id)
    .in("product", products)
    .eq("status", STATUS.PAID)
    .limit(1);
  if (error || !data?.length) redirect(`/payment?product=${products[0]}${error ? "&error=1" : ""}`);
  return { supabase, user };
}
