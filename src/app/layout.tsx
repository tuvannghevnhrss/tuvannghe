import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

import Header from "@/components/HeaderSafe";
import Footer from "@/components/Footer";

const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Tư vấn nghề nghiệp | Trắc nghiệm hướng nghiệp và luyện phỏng vấn",
  description:
    "Làm trắc nghiệm Holland miễn phí để tìm nhóm nghề hợp với bạn, hoặc luyện trả lời phỏng vấn và nhận góp ý từng câu.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={sans.variable} suppressHydrationWarning>
      <head />
      <body className="bg-white font-sans antialiased">
        <Header />
        <main className="min-h-screen pt-16 sm:pt-20">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
