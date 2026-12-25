import type { ComponentType, SVGProps } from "react";
import { MicrophoneIcon, PlayCircleIcon, SignalIcon } from "@heroicons/react/24/outline";

export type InterviewModuleNavItem = {
  href: string;
  label: string;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

export const interviewModules: InterviewModuleNavItem[] = [
  { href: "/interview/module-1", label: "Luyện từng câu", description: "Ghi âm, nhận góp ý", icon: MicrophoneIcon },
  { href: "/interview/module-2", label: "Phỏng vấn thử với AI", description: "Hỏi đáp theo lượt", icon: SignalIcon },
  { href: "/interview/module-3", label: "Phỏng vấn như thật", description: "Trò chuyện liên tục, có video", icon: PlayCircleIcon },
];

export const INTERVIEW_SIDEBAR_STORAGE_KEY = "interview_sidebar_collapsed";

// Màn hình cần tập trung tối đa (ghi âm/live/mô phỏng) — sidebar mặc định
// thu gọn khi mới vào, nhưng chỉ khi user chưa từng tự chọn trạng thái nào.
export function isInterviewFocusPage(pathname: string): boolean {
  return (
    pathname.startsWith("/interview/session/") ||
    pathname.startsWith("/interview/live/") ||
    pathname.startsWith("/interview/module-3/live")
  );
}
