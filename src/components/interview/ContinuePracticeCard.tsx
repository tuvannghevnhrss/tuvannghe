"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProgressPayload } from "@/lib/interview/types";

/** Lối về buổi luyện gần nhất nếu còn dở hoặc còn câu thiếu ý. Không có thì không hiện gì. */
export default function ContinuePracticeCard() {
  const [next, setNext] = useState<{ text: string; action: string; href: string } | null>(null);

  useEffect(() => {
    fetch("/api/interview/dashboard", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ProgressPayload>) : null))
      .then((progress) => {
        const latest = progress?.sessions.find((session) => session.moduleId === "module-1");
        if (!latest) return;
        const href = `/interview/session/${latest.id}`;
        if (!latest.done) setNext({ text: `Buổi luyện ${latest.role} của bạn còn dở.`, action: "Làm tiếp", href });
        else if (latest.weak.length)
          setNext({ text: `Buổi gần nhất còn ${latest.weak.length} câu thiếu ý.`, action: "Luyện lại", href: `${href}?cau=${latest.weak.map((index) => index + 1).join(",")}` });
      })
      .catch((error) => console.warn("latest practice unavailable", error)); // gợi ý phụ, không chặn trang
  }, []);

  if (!next) return null;
  return (
    <p className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-green-soft px-5 py-3.5">
      {next.text}
      <Link href={next.href} className="font-semibold text-brand-green underline underline-offset-4">
        {next.action}
      </Link>
    </p>
  );
}
