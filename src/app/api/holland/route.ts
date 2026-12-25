import { NextRequest, NextResponse } from "next/server";
import { isHollandScore, readHolland } from "@/lib/holland";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";

/** Lưu kết quả Holland (miễn phí, chỉ cần đăng nhập). Mã ba chữ do máy chủ tính từ điểm. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!isHollandScore(body?.score)) {
    return NextResponse.json({ error: "INVALID_SCORE" }, { status: 400 });
  }
  const { R, I, A, S, E, C } = body.score;
  const score = { R, I, A, S, E, C };
  const { code } = readHolland(score);

  const supabase = await createSupabaseRouteServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauth" }, { status: 401 });

  const { error } = await supabase
    .from("career_profiles")
    .upsert(
      { user_id: user.id, holland_profile: score, holland: { code }, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  if (error) {
    console.error("holland save error:", error.code);
    return NextResponse.json({ error: "INTERNAL_SERVER_ERROR" }, { status: 500 });
  }

  // Bảng thống kê cho trang quản trị; hồ sơ ở trên mới là nguồn chính nên lỗi ở đây không chặn người dùng.
  const { error: logError } = await supabase
    .from("holland_results")
    .upsert({ user_id: user.id, code, score }, { onConflict: "user_id" });
  if (logError) console.error("holland_results error:", logError.code);

  return NextResponse.json({ ok: true, code });
}
