"use client";

/** Thành phần giao diện dùng chung trong phân hệ Nhà tuyển dụng. */
import { createContext, useCallback, useContext, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

const BUTTON_VARIANTS = {
  primary: "border-blue-600 bg-blue-600 text-white hover:bg-blue-700",
  secondary: "border-slate-300 bg-white text-slate-800 hover:border-blue-600 hover:text-blue-700",
  danger: "border-red-200 bg-white text-red-700 hover:bg-red-50",
} as const;

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_VARIANTS; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap rounded-lg border font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm",
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Card({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-slate-200 bg-white p-4", className)}>
      {title && <h2 className="mb-3 text-base font-semibold text-slate-900">{title}</h2>}
      {children}
    </section>
  );
}

/** Nhãn bọc ngoài ô nhập, nên mọi input đều có label. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-600", className)}>
      {label}
      {children}
    </label>
  );
}

/** false nếu trình duyệt không cho ghi clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export type ToastAction = { label: string; onClick: () => void };
const ToastContext = createContext<(message: string, action?: ToastAction) => void>(() => {});
/** Thời gian hiện thông báo có nút hành động (vd Hoàn tác). */
export const ACTION_TOAST_MS = 10_000;
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<ToastAction | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, act?: ToastAction) => {
    setMessage(text);
    setAction(act ?? null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), act ? ACTION_TOAST_MS : 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4 print:hidden">
        {message && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
            {message}
            {action && (
              <button
                type="button"
                className="rounded border border-white/60 px-2 py-0.5 font-medium hover:bg-white/10"
                onClick={() => {
                  setMessage("");
                  action.onClick();
                }}
              >
                {action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
