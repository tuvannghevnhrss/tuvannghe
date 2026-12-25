import { NextResponse } from "next/server";
import { userHasCareerBundle } from "@/lib/career/access";
import { analyseKnowdell, cardsToMarkdown } from "@/lib/career/analyseKnowdell";
import { choicesBasis } from "@/lib/career/basis";
import { parseSuggestions, patchKnowdell } from "@/lib/career/extras";
import { suggestJobs } from "@/lib/career/matchJobs";
import { isHollandScore } from "@/lib/holland";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";
import { toText } from "@/lib/toText";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Tạo 5 thẻ nghề. Chỉ gọi AI lại khi người dùng đã đổi lựa chọn. */
export async function POST() {
  const supabase = await createSupabaseRouteServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "AUTH" }, { status: 401 });
  if (!(await userHasCareerBundle(supabase, user.id))) {
    return NextResponse.json({ error: "PAYMENT_REQUIRED" }, { status: 403 });
  }

  const [{ data: profile, error }, values, skills, interests] = await Promise.all([
    supabase.from("career_profiles").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("lookup_values").select("value_key, vi"),
    supabase.from("lookup_skills").select("skill_key, vi"),
    supabase.from("lookup_interests").select("interest_key, vi"),
  ]);
  if (error) {
    console.error("analyse read error:", error);
    return NextResponse.json({ error: "DB_GET" }, { status: 500 });
  }
  const kb = profile?.knowdell;
  if (!isHollandScore(profile?.holland_profile) || !kb?.interests?.length) {
    return NextResponse.json({ error: "MISSING_CHOICES" }, { status: 400 });
  }

  const basis = choicesBasis(profile.holland_profile, kb);
  if (parseSuggestions(kb.suggestions)?.basis === basis) return NextResponse.json({ ok: true });

  const dict = (rows: Record<string, string>[] | null, key: string) => Object.fromEntries((rows ?? []).map((row) => [row[key], row.vi]));
  try {
    const [cards, jobs] = await Promise.all([
      analyseKnowdell(
        {
          holland: profile.holland_profile,
          values: toText(kb.values, [dict(values.data, "value_key")]),
          skills: toText(kb.skills, [dict(skills.data, "skill_key")]),
          interests: toText(kb.interests, [dict(interests.data, "interest_key")]),
        },
        user.id,
      ),
      suggestJobs(profile),
    ]);
    const saveError = await patchKnowdell(supabase, user.id, () => ({ suggestions: { cards, basis } }), {
      knowdell_summary: cardsToMarkdown(cards),
      suggested_jobs: jobs,
    });
    if (saveError) {
      console.error("analyse save error:", saveError);
      return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("analyse error:", err);
    return NextResponse.json({ error: "AI_FAILED" }, { status: 502 });
  }
}
