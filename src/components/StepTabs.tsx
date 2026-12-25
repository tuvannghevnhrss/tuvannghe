"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

export type StepTab = { key: string; label: string; state: string; done: boolean };

/** Hàng chuyển bước của hồ sơ, kèm trạng thái từng bước. Trên điện thoại vuốt ngang được. */
export default function StepTabs({ current, tabs }: { current: string; tabs: StepTab[] }) {
  const nav = useRef<HTMLElement>(null);
  const active = useRef<HTMLLIElement>(null);
  // Bước đang mở có thể nằm ngoài màn hình điện thoại
  useEffect(() => {
    if (nav.current && active.current) nav.current.scrollLeft = active.current.offsetLeft - nav.current.offsetLeft - 16;
  }, [current]);

  return (
    <nav ref={nav} aria-label="Các bước hướng nghiệp" className="scrollbar-hide -mx-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      <ol className="flex gap-7 whitespace-nowrap">
        {tabs.map((tab) => {
          const isActive = tab.key === current;
          return (
            <li key={tab.key} ref={isActive ? active : undefined}>
              <Link
                href={`/profile?step=${tab.key}`}
                aria-current={isActive ? "step" : undefined}
                className={`block border-b-4 pb-3 pt-1 ${isActive ? "border-brand-green" : "border-transparent hover:border-line"}`}
              >
                <span className={`block ${isActive ? "font-bold" : "font-semibold"}`}>{tab.label}</span>
                <span className={`block text-[15px] ${tab.done ? "text-brand-green" : "text-muted"}`}>{tab.state}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
