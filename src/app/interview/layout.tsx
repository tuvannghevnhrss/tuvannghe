import type { ReactNode } from "react";

export default function InterviewLayout({ children }: { children: ReactNode }) {
  return <div className="bg-white text-ink">{children}</div>;
}
