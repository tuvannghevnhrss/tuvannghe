import { NextResponse } from "next/server";
import { MAX_NOTE, parseNotes, patchKnowdell } from "@/lib/career/extras";
import { createSupabaseRouteServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lưu ghi chú cho một việc trong kế hoạch của chính người dùng. Ghi chú trống nghĩa là xóa. */
export async function POST(req: Request) {
  const supabase = await createSupabaseRouteServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "AUTH" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.id || typeof body.note !== "string") return NextResponse.json({ error: "MISSING_FIELD" }, { status: 400 });
  const { data: action, error: readError } = await supabase.from("career_actions").select("id").eq("id", body.id).eq("user_id", user.id).maybeSingle();
  if (readError) return NextResponse.json({ error: "DB_GET" }, { status: 500 });
  if (!action) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const error = await patchKnowdell(supabase, user.id, (current) => ({
    notes: parseNotes({ ...parseNotes(current.notes), [String(action.id)]: body.note.slice(0, MAX_NOTE) }),
  }));
  if (error) {
    console.error("note save error:", error);
    return NextResponse.json({ error: "DB_UPDATE" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
