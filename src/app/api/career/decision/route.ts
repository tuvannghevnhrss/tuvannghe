import { NextResponse } from "next/server";
import { userHasCareerBundle } from "@/lib/career/access";
import { isPlanTaskOf, planKind } from "@/lib/career/compare";
import { parseDecision, patchKnowdell } from "@/lib/career/extras";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lưu quyết định sau khi thử nghề và đánh dấu xong việc cuối của kế hoạch. */
export async function POST(req: Request) {
  const supabase = await createSupabaseRouteServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "AUTH" }, { status: 401 });
  if (!(await userHasCareerBundle(supabase, user.id))) {
    return NextResponse.json({ error: "PAYMENT_REQUIRED" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const [{ data: goal, error: goalError }, { data: actions, error: actionsError }] = await Promise.all([
    supabase.from("career_goal").select("job").eq("user_id", user.id).maybeSingle(),
    supabase.from("career_actions").select("id, what").eq("user_id", user.id).eq("done", false),
  ]);
  if (goalError || actionsError) return NextResponse.json({ error: "DB_GET" }, { status: 500 });

  const job = String(goal?.job ?? "").trim();
  const decision = parseDecision({ choice: body?.choice, reason: body?.reason, job, at: new Date().toISOString() });
  if (!decision) return NextResponse.json({ error: "INVALID" }, { status: 400 });

  const error = await patchKnowdell(supabase, user.id, () => ({ decision }));
  if (error) {
    console.error("decision save error:", error);
    return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
  }

  const last = (actions ?? []).find((item) => planKind(item.what) === "decide" && isPlanTaskOf(item.what, job));
  if (last) {
    const { error: doneError } = await supabase.from("career_actions").update({ done: true }).eq("id", last.id).eq("user_id", user.id);
    if (doneError) console.error("decision done error:", doneError); // quyết định đã lưu, chỉ còn dấu "đã xong" chưa cập nhật
  }
  return NextResponse.json({ ok: true });
}
