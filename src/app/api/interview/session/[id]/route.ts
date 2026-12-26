import { buildPracticeSet } from "@/lib/interview/practiceSet";
import { requireInterviewUser } from "../../_lib/auth";
import { getFallbackExperienceName, getFallbackRoleName, isLocalInterviewSessionId, parseTrialSessionId } from "../../_lib/data";
import { sessionQuestions } from "../../_lib/sessionQuestions";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (isLocalInterviewSessionId(id)) {
    const trial = parseTrialSessionId(id);
    if (!trial) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });
    return Response.json({
      role: getFallbackRoleName(trial.roleId),
      level: getFallbackExperienceName(trial.experienceId),
      questions: buildPracticeSet(trial.roleId, trial.experienceId, trial.set),
    });
  }

  try {
    const user = await requireInterviewUser();
    const { data: session, error } = await createInterviewSupabaseClient()
      .from("interview_sessions_v2")
      .select("config")
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("module_type", 1)
      .maybeSingle();
    if (error) throw error;
    if (!session) return Response.json({ error: "SESSION_NOT_FOUND" }, { status: 404 });

    const meta = session.config?.session_meta ?? {};
    return Response.json({ role: meta.roleName ?? "", level: meta.experienceLevelName ?? "", questions: sessionQuestions(session.config) });
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    console.error("GET /api/interview/session/[id]:", error);
    return Response.json({ error: "SESSION_LOAD_FAILED" }, { status: 500 });
  }
}
