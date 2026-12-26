import Image from "next/image";
import type { ReactNode } from "react";

/** Thanh trên cùng khi đang luyện, thay cho menu của trang để người dùng tập trung. `total` là 0 thì không hiện số câu. */
export default function FocusBar({ step, total, done, children }: { step: number; total: number; done: boolean[]; children: ReactNode }) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-5 sm:h-20 sm:px-8">
        <span className="flex shrink-0 items-center gap-3 font-bold text-brand-green-dark">
          <Image src="/logo.png" alt="" width={36} height={36} />
          <span className="hidden md:inline">Tư vấn nghề nghiệp</span>
        </span>
        {total > 0 && (
          <div className="flex items-center gap-2.5 whitespace-nowrap text-[15px] font-semibold sm:gap-4 sm:text-base">
            Câu {step} trong {total}
            <span className="flex gap-1 sm:gap-1.5" aria-hidden>
              {Array.from({ length: total }, (_, index) => (
                <i key={index} className={`h-2 w-2 rounded sm:w-9 ${index === step - 1 ? "bg-brand-navy" : done[index] ? "bg-brand-green" : "bg-line"}`} />
              ))}
            </span>
          </div>
        )}
        {children}
      </div>
    </header>
  );
}
