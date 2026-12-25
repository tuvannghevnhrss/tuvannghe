import { NextResponse } from "next/server";
import { userHasCareerBundle } from "@/lib/career/access";
import { buildPlan30, isPlanTaskOf, planKind } from "@/lib/career/compare";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Tạo bốn việc thử nghề trong 30 ngày và đặt nghề đó làm mục tiêu. Bấm lại không tạo trùng. */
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
  const job = typeof body?.job === "string" ? body.job.trim().slice(0, 80) : "";
  if (!job) return NextResponse.json({ error: "MISSING_JOB" }, { status: 400 });
  const unknown = Array.isArray(body?.unknown)
    ? body.unknown.filter((item: unknown): item is string => typeof item === "string").map((item: string) => item.slice(0, 120))
    : [];

  const plan = buildPlan30(job, unknown);
  const [{ data: current, error: readError }, { data: goal, error: goalReadError }] = await Promise.all([
    supabase.from("career_actions").select("what").eq("user_id", user.id),
    supabase.from("career_goal").select("job").eq("user_id", user.id).maybeSingle(),
  ]);
  if (readError || goalReadError) {
    console.error("plan30 read error:", readError ?? goalReadError);
    return NextResponse.json({ error: "DB_GET" }, { status: 500 });
  }

  const missing = plan.filter((item) => !(current ?? []).some((row) => isPlanTaskOf(String(row.what), job) && planKind(String(row.what)) === planKind(item.what)));
  if (missing.length) {
    const { error } = await supabase
      .from("career_actions")
      .insert(missing.map((item) => ({ user_id: user.id, goal_id: null, what: item.what, who: "", deadline: item.deadline })));
    if (error) {
      console.error("plan30 insert error:", error);
      return NextResponse.json({ error: "DB_INSERT" }, { status: 500 });
    }
  }

  const updated_at = new Date().toISOString();
  const { error: goalError } = goal
    ? await supabase.from("career_goal").update({ job, updated_at }).eq("user_id", user.id)
    : await supabase
        .from("career_goal")
        .insert({ user_id: user.id, job, goals: `Thử nghề ${job} trong 30 ngày rồi quyết định`, end_date: plan[3].deadline, updated_at });
  if (goalError) {
    console.error("plan30 goal error:", goalError);
    return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
