/**
 * Interview access control helpers
 *
 * DB module_type mapping (legacy, do not change — would break existing records):
 *   1 → Module 1  (audio recording + feedback)
 *   3 → Module 2  (live turn-by-turn with TTS)
 *   2 → Module 3  (realtime WebRTC — tracked when session is created)
 */
import { INTERVIEW_PACKAGES } from "@/lib/constants";
import type { InterviewModuleId } from "@/lib/interview/types";
import { createInterviewSupabaseClient } from "./supabase";

const DB_MODULE_TYPE = { module1: 1, module2: 3, module3: 2 } as const;

const PACKAGE_PRIORITY: Record<string, number> = {
  interview_premium: 3,
  interview_pro: 2,
  interview_starter: 1,
};

export type AccessInfo = {
  package: string | null;
  packageName: string | null;
  limits: { module1: number | "unlimited"; module2: number | "unlimited"; module3: number | "unlimited" };
  used: { module1: number; module2: number; module3: number };
  remaining: { module1: number | null; module2: number | null; module3: number | null };
};

export async function getInterviewAccess(userId: string): Promise<AccessInfo> {
  const supabase = createInterviewSupabaseClient();

  const { data: payments } = await supabase
    .from("payments")
    .select("product")
    .eq("user_id", userId)
    .eq("status", "paid")
    .in("product", ["interview_starter", "interview_pro", "interview_premium"]);

  const bestPackageId =
    (payments ?? [])
      .sort((a, b) => (PACKAGE_PRIORITY[b.product] ?? 0) - (PACKAGE_PRIORITY[a.product] ?? 0))[0]
      ?.product ?? null;

  const packageMeta = INTERVIEW_PACKAGES.find((p) => p.id === bestPackageId) ?? null;
  const limits = packageMeta?.limits ?? { module1: 0, module2: 0, module3: 0 };

  const [m1, m2, m3] = await Promise.all(
    (["module1", "module2", "module3"] as const).map((key) => {
      const sessions = supabase
        .from("interview_sessions_v2")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("module_type", DB_MODULE_TYPE[key]);
      // Buổi còn "draft" là chưa có câu nào được góp ý, nên chưa tính lượt.
      // Phỏng vấn như thật tính ngay khi mở phòng vì không có bước đó.
      return (key === "module3" ? sessions : sessions.neq("status", "draft")).then(({ count }) => count ?? 0);
    })
  );

  const used = { module1: m1, module2: m2, module3: m3 };

  const remaining = {
    module1: limits.module1 === "unlimited" ? null : Math.max(0, (limits.module1 as number) - m1),
    module2: limits.module2 === "unlimited" ? null : Math.max(0, (limits.module2 as number) - m2),
    module3: limits.module3 === "unlimited" ? null : Math.max(0, (limits.module3 as number) - m3),
  };

  return { package: bestPackageId, packageName: packageMeta?.name ?? null, limits, used, remaining };
}

type ModuleKey = "module1" | "module2" | "module3";

/** "no_package": chưa mua gói, hoặc gói không gồm cách luyện này. "no_quota": gói có nhưng đã dùng hết lượt. */
export async function checkModule(userId: string, moduleKey: ModuleKey): Promise<"ok" | "no_package" | "no_quota"> {
  const access = await getInterviewAccess(userId);
  const rem = access.remaining[moduleKey];
  if (rem === null /* unlimited */ || rem > 0) return "ok";
  return access.limits[moduleKey] === 0 ? "no_package" : "no_quota";
}

/** Mở buổi có gọi AI nhưng chưa tính lượt cho tới câu trả lời đầu tiên, nên giới hạn số buổi bỏ dở trong 24 giờ. */
const MAX_DRAFTS_PER_DAY = 10;
export async function tooManyDrafts(userId: string, moduleKey: ModuleKey): Promise<boolean> {
  const { count, error } = await createInterviewSupabaseClient()
    .from("interview_sessions_v2")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("module_type", DB_MODULE_TYPE[moduleKey])
    .eq("status", "draft")
    .gte("started_at", new Date(Date.now() - 86_400_000).toISOString());
  if (error) throw error;
  return (count ?? 0) >= MAX_DRAFTS_PER_DAY;
}

/** Phản hồi 403 khi không dùng được cách luyện; trang giá dựa vào `error` để giải thích đúng lý do. */
export function moduleDenied(reason: "no_package" | "no_quota", moduleName: string): Response {
  return reason === "no_package"
    ? Response.json({ error: "PACKAGE_REQUIRED", message: `${moduleName} cần có gói phù hợp.` }, { status: 403 })
    : Response.json({ error: "QUOTA_EXCEEDED", message: `Bạn đã dùng hết lượt ${moduleName}.` }, { status: 403 });
}

/** Mã module trên giao diện ("module-1"…"module-3") từ `module_type` trong DB. */
export function moduleIdFromDb(moduleType: number | null | undefined): InterviewModuleId {
  if (moduleType === DB_MODULE_TYPE.module2) return "module-2";
  if (moduleType === DB_MODULE_TYPE.module3) return "module-3";
  return "module-1";
}

export { DB_MODULE_TYPE };
