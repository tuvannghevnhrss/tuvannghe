import { fallbackExperienceLevels, fallbackRoles } from "@/app/api/interview/_lib/data";
import { saveSession, type Choice } from "./storage";

export type PracticeStart = { ok: true; href: string } | { ok: false; reason: "quota" | "error" };

/** Mở một buổi luyện từng câu và cất bộ câu hỏi để trang luyện dùng ngay. */
export async function startPractice(choice: Choice, set: number, jobDescription: string): Promise<PracticeStart> {
  try {
    const res = await fetch("/api/interview/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role_id: choice.roleId, experience_id: choice.experienceId, set, job_description: jobDescription }),
    });
    const json = await res.json();
    if (!res.ok) return { ok: false, reason: json?.error === "QUOTA_EXCEEDED" ? "quota" : "error" };
    saveSession(json.session_id, {
      role: fallbackRoles.find((item) => item.id === choice.roleId)?.name ?? "",
      level: fallbackExperienceLevels.find((item) => item.id === choice.experienceId)?.name ?? "",
      questions: json.questions,
      jobNotice: json.job_notice,
    });
    return { ok: true, href: `/interview/session/${json.session_id}` };
  } catch (error) {
    console.error("start practice failed", error);
    return { ok: false, reason: "error" };
  }
}
