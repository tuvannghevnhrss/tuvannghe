import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import RecruiterShell from "@/components/recruiter/RecruiterShell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Nhà tuyển dụng | Tư vấn nghề",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function RecruiterAppLayout({ children }: { children: ReactNode }) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/signup?redirectedFrom=/nhatuyendung/app");

  // key theo user: đổi tài khoản thì mở lại kho dữ liệu khác
  return (
    <RecruiterShell key={user.id} userId={user.id}>
      {children}
    </RecruiterShell>
  );
}
