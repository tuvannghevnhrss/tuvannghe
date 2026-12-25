import { NextResponse } from "next/server";
import { userHasCareerBundle } from "@/lib/career/access";
import { parseCompare } from "@/lib/career/compare";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lưu bảng so sánh vào career_profiles.knowdell.compare, giữ nguyên các phần còn lại. */
export async function POST(req: Request) {
  const supabase = await createSupabaseRouteServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "AUTH" }, { status: 401 });
  if (!(await userHasCareerBundle(supabase, user.id))) {
    return NextResponse.json({ error: "PAYMENT_REQUIRED" }, { status: 403 });
  }

  const compare = parseCompare(await req.json().catch(() => null));
  const { data: profile, error: readError } = await supabase
    .from("career_profiles")
    .select("knowdell")
    .eq("user_id", user.id)
    .maybeSingle();
  // Đọc lỗi mà vẫn ghi thì sẽ xóa mất giá trị, kỹ năng và sở thích đã chọn.
  if (readError) {
    console.error("compare read error:", readError);
    return NextResponse.json({ error: "DB_GET" }, { status: 500 });
  }

  const { error } = await supabase
    .from("career_profiles")
    .upsert({ user_id: user.id, knowdell: { ...(profile?.knowdell ?? {}), compare }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    console.error("compare save error:", error);
    return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
