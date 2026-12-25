import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/** Nút dùng chung cho các trang giới thiệu. */
const base =
  "inline-flex min-h-[52px] items-center justify-center rounded-xl px-6 py-3 text-center text-base font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy";

export const btn = {
  green: `${base} bg-brand-green text-white hover:bg-brand-green-dark`,
  navy: `${base} bg-brand-navy text-white hover:bg-[#182750]`,
  yellow: `${base} bg-brand-yellow text-ink hover:bg-[#f5bd10]`,
  outline: `${base} border-2 border-ink text-ink hover:bg-ink hover:text-white`,
};

export function Wrap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1180px] px-5 sm:px-8 ${className}`}>{children}</div>;
}

export function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <svg viewBox="0 0 20 20" className="mt-1 h-4 w-4 shrink-0 text-brand-green" fill="none" aria-hidden>
            <path d="M3 10.5l4.5 4.5L17 5.5" stroke="currentColor" strokeWidth="3" />
          </svg>
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div>
      {items.map((item) => (
        <details key={item.q} className="group border-t border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {item.q}
            <span className="text-2xl leading-none text-brand-green transition group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="max-w-[680px] pb-6 text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

/** Dải giới thiệu người tư vấn, có ảnh Phong. */
export function MentorBand({ title, text, as: Heading = "h2", children }: { title: string; text: string; as?: "h1" | "h2"; children: ReactNode }) {
  return (
    <section className="bg-[#ebebeb]">
      <Wrap className="grid items-center gap-6 md:grid-cols-[340px_1fr] md:gap-14">
        <div className="order-2 self-end md:order-1">
          <Image
            src="/avatar-phongtran.jpg"
            alt="Trần Thanh Phong"
            width={680}
            height={860}
            sizes="(min-width: 768px) 340px, 250px"
            className="mx-auto h-auto w-[250px] mix-blend-darken md:w-full"
          />
        </div>
        <div className="order-1 pt-10 md:order-2 md:py-14">
          <Heading className={`text-balance font-extrabold leading-tight tracking-tight ${Heading === "h1" ? "text-[32px] sm:text-[46px]" : "text-[26px] sm:text-[34px]"}`}>
            {title}
          </Heading>
          <p className="mb-7 mt-4 max-w-[620px] text-lg text-muted">{text}</p>
          {children}
        </div>
      </Wrap>
    </section>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-brand-green underline decoration-2 underline-offset-4 hover:text-brand-green-dark">
      {children}
    </Link>
  );
}
