import { createFallbackSessionId } from "../_lib/data";
import { requireInterviewUser } from "../_lib/auth";
import { MODULE_NAMES } from "@/lib/constants";
import { checkModule, moduleDenied } from "../_lib/access";
import { createInterviewSupabaseClient } from "../_lib/supabase";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const moduleType = Number(body?.module_type) || 1;
  const roleId = body?.role_id ?? null;
  const difficultyLevelId = body?.difficulty_level_id ?? null;
  const experienceLevelId = body?.experience_level_id ?? null;
  const config = body?.config ?? {};
  let userId: string | null = null;

  // Trang luyện gửi id số trong session_meta (role_id để null vì DB dùng khóa khác),
  // nên buổi luyện thử phải lấy id ở đây thì câu hỏi mới đúng ngành đã chọn.
  const meta = config?.session_meta ?? {};
  const trialSessionId = () =>
    createFallbackSessionId(
      Number(meta.roleId) || roleId,
      Number(meta.difficultyLevelId) || difficultyLevelId,
      Number(meta.experienceLevelId) || experienceLevelId
    );

  try {
    const user = await requireInterviewUser();
    userId = user.id;

    /* ── Access control ─────────────────────────────────────────────────── */
    const access = await checkModule(userId, "module1");
    if (access === "no_quota") return moduleDenied(access, MODULE_NAMES["module-1"]);
    if (access === "no_package") {
      // Chưa mua gói: vẫn luyện thử được như khách, kết quả chỉ lưu trên trình duyệt
      return Response.json({
        local_mode: true,
        trial: true,
        user_id: userId,
        session_id: trialSessionId(),
      });
    }
    const supabase = createInterviewSupabaseClient();

    // Ensure user has a profiles row (interview_sessions_v2.user_id FK references profiles)
    await supabase.from("profiles").upsert({ user_id: user.id }, { onConflict: "user_id" });

    const { data, error } = await supabase
      .from("interview_sessions_v2")
      .insert([
        {
          user_id: user.id,
          module_type: moduleType,
          role_id: roleId,
          difficulty_level_id: difficultyLevelId,
          experience_level_id: experienceLevelId,
          job_title: body?.job_title ?? null,
          language_code: body?.language_code ?? "vi",
          config,
          status: "draft",
        },
      ])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return Response.json({ session_id: data.id });
  } catch (err) {
    console.error("POST /api/interview/session fallback:", err);
    return Response.json({
      local_mode: true,
      user_id: userId,
      session_id: trialSessionId(),
    });
  }
}
