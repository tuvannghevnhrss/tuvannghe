"use client";

import { useEffect, useState } from "react";
import { isSafari, SAFARI_BANNER_KEY, safariBannerHidden, safariBannerHideUntil } from "@/lib/recruiter/onboarding";
import { Button } from "./ui";

/** Safari / iPhone / iPad có thể tự xóa dữ liệu của trang không được mở thường xuyên. */
export default function SafariBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!isSafari(navigator.userAgent, navigator.maxTouchPoints)) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(SAFARI_BANNER_KEY);
    } catch {
      // không đọc được thì cứ hiện
    }
    setShow(!safariBannerHidden(raw, Date.now()));
  }, []);

  if (!show) return null;

  function dismiss() {
    try {
      localStorage.setItem(SAFARI_BANNER_KEY, safariBannerHideUntil(Date.now()));
    } catch {
      // chỉ ẩn trong phiên này
    }
    setShow(false);
  }

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
      <span className="min-w-0 flex-1">
        Safari có thể tự xóa dữ liệu của trang web nếu bạn không mở trang thường xuyên. Hãy sao lưu Excel thường xuyên hoặc dùng Chrome/Edge.
      </span>
      <Button size="sm" onClick={dismiss}>Đã hiểu</Button>
    </div>
  );
}
