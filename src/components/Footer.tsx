"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const COLUMNS = [
  {
    title: "Tìm hiểu thêm",
    links: [
      { label: "Blog", href: "/blog" },
      { label: "Tin tuyển dụng", href: "/tuyendung" },
      { label: "Dành cho nhà tuyển dụng", href: "/nhatuyendung" },
    ],
  },
  {
    title: "Liên hệ",
    links: [
      { label: "Zalo 0919 122 225", href: "https://zalo.me/0919122225" },
      { label: "vnhrss@gmail.com", href: "mailto:vnhrss@gmail.com" },
    ],
  },
  { title: "Quy định", links: [{ label: "Quyền riêng tư", href: "/privacy" }] },
];

/** Màn hình làm việc (luyện phỏng vấn, quản trị, ứng dụng tuyển dụng) chỉ cần một dòng chân trang. */
const COMPACT = ["/admin", "/nhatuyendung/app", "/interview/session", "/interview/live", "/interview/module-3/live", "/holland/quiz", "/mbti/quiz"];

export default function Footer() {
  const pathname = usePathname();
  const year = new Date().getFullYear();

  if (COMPACT.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return <footer className="py-6 text-center text-sm text-muted">© {year} Tư vấn nghề nghiệp</footer>;
  }

  return (
    <footer className="bg-brand-green-dark py-11 text-[15px] text-[#e5efe6]">
      <div className="mx-auto grid max-w-[1180px] gap-8 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="mb-2 font-bold text-white">Tư vấn nghề nghiệp</p>
          <p>Hướng nghiệp và luyện phỏng vấn cho người Việt.</p>
          <p className="mt-4 text-sm">© {year}</p>
        </div>
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <p className="mb-2 font-bold text-white">{column.title}</p>
            <ul className="space-y-1.5">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}
