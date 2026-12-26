import { MODULE_NAMES } from "@/lib/constants";
import type { PracticeQuestion } from "@/lib/interview/guides";
import { buildPracticeSet, SET_LIMIT } from "@/lib/interview/practiceSet";
import { checkModule, moduleDenied, tooManyDrafts } from "../_lib/access";
import { createQuestionsFromJob } from "../_lib/ai";
import { requireInterviewUser } from "../_lib/auth";
import { createTrialSessionId, fallbackExperienceLevels, fallbackRoles } from "../_lib/data";
import { createInterviewSupabaseClient } from "../_lib/supabase";

const MIN_JOB_TEXT = 40;

/**
 * Mở một buổi luyện từng câu. Khách và người chưa mua gói luyện thử, kết quả chỉ nằm trên trình duyệt.
 * Soạn câu hỏi theo tin tuyển dụng có gọi AI nên chỉ dành cho người có gói.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const role = fallbackRoles.find((item) => item.id === Number(body?.role_id));
  const experience = fallbackExperienceLevels.find((item) => item.id === Number(body?.experience_id));
  if (!role || !experience) return Response.json({ error: "INVALID_CHOICE" }, { status: 400 });

  const set = Math.abs(Math.trunc(Number(body?.set) || 0)) % SET_LIMIT;
  const jobDescription = String(body?.job_description ?? "").trim();

  const user = await requireInterviewUser().catch(() => null);
  const access = user ? await checkModule(user.id, "module1") : "no_package";
  if (access === "no_quota") return moduleDenied(access, MODULE_NAMES["module-1"]);

  const sessionId = crypto.randomUUID();
  let questions: PracticeQuestion[] = buildPracticeSet(role.id, experience.id, set);
  let jobNotice: "package" | "failed" | null = null;
  if (jobDescription && access !== "ok") {
    jobNotice = "package";
  } else if (jobDescription) {
    try {
      if (jobDescription.length < MIN_JOB_TEXT || (user && (await tooManyDrafts(user.id, "module1")))) throw new Error("JOB_NOT_USED");
      questions = await createQuestionsFromJob({ roleName: role.name, experienceLevelName: experience.name, jobDescription, meta: { route: "interview.practice", userId: user?.id, sessionId } });
    } catch (error) {
      // Trang luyện báo cho người dùng biết đang dùng bộ câu có sẵn
      console.error("interview questions from job failed:", error);
      jobNotice = "failed";
    }
  }

  if (!user || access === "no_package") {
    return Response.json({ session_id: createTrialSessionId(role.id, experience.id, set), questions, job_notice: jobNotice });
  }

  try {
    const supabase = createInterviewSupabaseClient();
    // interview_sessions_v2.user_id trỏ tới profiles
    await supabase.from("profiles").upsert({ user_id: user.id }, { onConflict: "user_id" });
    const { data, error } = await supabase
      .from("interview_sessions_v2")
      .insert({
        id: sessionId,
        user_id: user.id,
        module_type: 1,
        language_code: "vi",
        status: "draft",
        config: { session_meta: { roleId: role.id, experienceLevelId: experience.id, roleName: role.name, experienceLevelName: experience.name }, questions },
      })
      .select("id")
      .single();
    if (error) throw error;
    return Response.json({ session_id: data.id, questions, job_notice: jobNotice });
  } catch (error) {
    console.error("POST /api/interview/session:", error);
    return Response.json({ error: "SESSION_CREATE_FAILED" }, { status: 500 });
  }
}
