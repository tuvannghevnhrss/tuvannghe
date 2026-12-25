/** Tạo một buổi "Luyện từng câu" và ghi cấu hình để trang luyện đọc lại. Dùng ở trang giới thiệu và trang cấu hình. */
export type PracticeOption = { id: string | number; name: string };

export type PracticeConfig = {
  questionMode: "industry" | "classic";
  languageCode: string;
  /** id số trong ngân hàng câu hỏi, dùng để chọn câu */
  role: { id: number; name: string };
  difficulty: { id: number; name: string };
  experience: { id: number; name: string };
  /** id của lựa chọn trên giao diện (có thể là UUID trong DB) */
  selected?: { roleId: string | number; difficultyLevelId: string | number; experienceLevelId: string | number };
};

export type PracticeStart = { ok: true; href: string } | { ok: false; reason: "quota" | "error" };

export async function startPractice(config: PracticeConfig): Promise<PracticeStart> {
  const { role, difficulty, experience, languageCode, questionMode } = config;
  try {
    const res = await fetch("/api/interview/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module_type: 1,
        role_id: null,
        difficulty_level_id: null,
        experience_level_id: null,
        language_code: languageCode,
        job_title: "",
        config: {
          session_meta: {
            roleId: role.id,
            difficultyLevelId: difficulty.id,
            experienceLevelId: experience.id,
            roleName: role.name,
            difficultyName: difficulty.name,
            experienceLevelName: experience.name,
          },
          personalization: {},
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) return { ok: false, reason: json?.error === "QUOTA_EXCEEDED" ? "quota" : "error" };

    window.sessionStorage.setItem(
      `interview:module1:session:${json.session_id}`,
      JSON.stringify({
        questionMode,
        personalization: {},
        languageCode,
        roleName: role.name,
        difficultyName: difficulty.name,
        experienceLevelName: experience.name,
        roleId: config.selected?.roleId ?? role.id,
        difficultyLevelId: config.selected?.difficultyLevelId ?? difficulty.id,
        experienceLevelId: config.selected?.experienceLevelId ?? experience.id,
      })
    );
    return { ok: true, href: `/interview/session/${json.session_id}` };
  } catch (error) {
    console.error("start practice failed", error);
    return { ok: false, reason: "error" };
  }
}
