"use client";

/** Hộp thoại / ngăn bên: giữ tiêu điểm bên trong, Esc để đóng, trả tiêu điểm khi đóng. */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary';

export default function Modal({
  label,
  onClose,
  side = false,
  children,
}: {
  label: string;
  onClose: () => void;
  /** true: ngăn trượt bên phải; false: hộp giữa màn hình. */
  side?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      return onClose();
    }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className={`fixed inset-0 z-[55] flex bg-slate-900/45 print:hidden ${side ? "justify-end" : "items-center justify-center p-4"}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={onKeyDown}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={
          side
            ? "h-full w-full max-w-5xl overflow-y-auto bg-white p-4 shadow-xl outline-none sm:p-5"
            : "max-h-full w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 shadow-xl outline-none"
        }
      >
        {children}
      </div>
    </div>
  );
}
