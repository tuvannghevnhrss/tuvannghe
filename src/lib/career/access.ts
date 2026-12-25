import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS } from "@/lib/constants";
import { CAREER_BUNDLE_PRODUCTS } from "@/lib/entitlements";

/** Người dùng có quyền dùng trọn bộ hướng nghiệp không. Lỗi truy vấn thì coi như không. */
export async function userHasCareerBundle(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("payments")
    .select("id")
    .eq("user_id", userId)
    .in("product", [...CAREER_BUNDLE_PRODUCTS])
    .eq("status", STATUS.PAID)
    .limit(1);
  return !error && Boolean(data?.length);
}
