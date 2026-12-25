import { NextResponse } from "next/server";
import { userHasCareerBundle } from "@/lib/career/access";
import { parseCompare } from "@/lib/career/compare";
import { patchKnowdell } from "@/lib/career/extras";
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
  const error = await patchKnowdell(supabase, user.id, () => ({ compare }));
  if (error) {
    console.error("compare save error:", error);
    return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
