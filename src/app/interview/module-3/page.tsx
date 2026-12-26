"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROOM_MINUTES } from "@/lib/interview/limits";
import InterviewSetup, { type SetupConfig } from "@/components/interview/InterviewSetup";

const VOICES = [
  { value: "shimmer", label: "Giọng nữ, điềm đạm" },
  { value: "alloy", label: "Giọng trung tính" },
];

export default function RealInterviewSetupPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const start = (config: SetupConfig) => {
    setBusy(true);
    sessionStorage.setItem("interview:rt:config", JSON.stringify({ ...config, languageCode: "vi" }));
    router.push("/interview/module-3/live");
  };

  return (
    <InterviewSetup
      title="Phỏng vấn như thật"
      lead="Bạn và người phỏng vấn nói chuyện liền mạch, không cần bấm nút sau mỗi câu."
      steps={["Trang sẽ xin quyền dùng máy ảnh và micro. Hình của bạn không được gửi đi.", "Bạn có thể ngắt lời, như khi nói chuyện bình thường.", "Bấm Kết thúc khi muốn dừng, rồi xem góp ý từng câu.", `Mỗi lần mở phòng dài tối đa ${ROOM_MINUTES} phút và tính một lượt trong gói.`]}
      voices={VOICES}
      start="Vào phòng phỏng vấn"
      starting="Đang mở phòng..."
      busy={busy}
      error=""
      onStart={start}
    />
  );
}
