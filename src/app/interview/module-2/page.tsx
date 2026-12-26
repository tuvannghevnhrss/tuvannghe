"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import InterviewSetup, { type SetupConfig } from "@/components/interview/InterviewSetup";
import { saveLive } from "@/lib/interview/live";

const VOICES = [
  { value: "shimmer", label: "Giọng nữ, điềm đạm" },
  { value: "coral", label: "Giọng nữ, thân thiện" },
  { value: "alloy", label: "Giọng trung tính" },
];

export default function MockInterviewSetupPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async (config: SetupConfig) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/interview/live/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role_id: config.roleId,
          experience_level_id: config.experienceId,
          role_name: config.roleName,
          experience_level_name: config.experienceLevelName,
          language_code: "vi",
          interview_type: config.interviewType,
          voice: config.voice,
          job_title: config.jobTitle || null,
          job_description: config.jobDescription || null,
          candidate_summary: config.candidateSummary || null,
        }),
      });
      const json = await res.json();
      if (res.status === 401) return router.push("/signup?redirectedFrom=/interview/module-2");
      if (res.status === 403) return router.push(`/pricing?reason=${json?.error === "QUOTA_EXCEEDED" ? "quota" : "package"}`);
      if (json?.error === "TOO_MANY_DRAFTS") {
        setError("Hôm nay bạn đã mở nhiều buổi mà chưa trả lời. Bạn quay lại vào ngày mai nhé.");
        return setBusy(false);
      }
      if (!res.ok) throw new Error(json?.error);
      saveLive(json.session_id, {
        roleName: config.roleName,
        experienceLevelName: config.experienceLevelName,
        interviewType: config.interviewType,
        voice: config.voice,
        totalTurns: json.total_turns,
        turn: json.turn,
        answers: [],
      });
      router.push(`/interview/live/${json.session_id}`);
    } catch (startError) {
      console.error("start mock interview failed", startError);
      setError("Hệ thống đang gặp lỗi nên chưa mở được buổi phỏng vấn. Bạn chưa bị tính lượt, hãy thử lại sau ít phút.");
      setBusy(false);
    }
  };

  return (
    <InterviewSetup
      title="Phỏng vấn thử cả buổi"
      lead="Người phỏng vấn hỏi tiếp dựa trên điều bạn vừa nói, giống một buổi phỏng vấn thật."
      steps={["Có 6 câu hỏi, khoảng 15 phút.", "Bạn nghe câu hỏi, rồi trả lời bằng giọng nói hoặc gõ.", "Câu sau hỏi tiếp từ câu trước.", "Nếu muốn, bạn quay lại hình để tự xem. Video chỉ nằm trên máy bạn.", "Góp ý từng câu được gom lại ở cuối buổi."]}
      voices={VOICES}
      start="Bắt đầu phỏng vấn"
      starting="Đang chuẩn bị câu hỏi..."
      busy={busy}
      error={error}
      onStart={start}
    />
  );
}
