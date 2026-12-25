import type { Metadata } from "next";
import { hasCareerBundle } from "@/lib/entitlements";
import { isHollandScore } from "@/lib/holland";
import { STATUS } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import ResultClient from "./ResultClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kết quả Holland | Tư vấn nghề nghiệp" };

type Props = { searchParams: Promise<{ luu?: string }> };

export default async function HollandResultPage({ searchParams }: Props) {
  const { luu } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return <ResultClient loggedIn={false} savedScore={null} hasBundle={false} autoSave={false} />;

  const [{ data: profile }, { data: payments }] = await Promise.all([
    supabase.from("career_profiles").select("holland_profile").eq("user_id", user.id).maybeSingle(),
    supabase.from("payments").select("product").eq("user_id", user.id).eq("status", STATUS.PAID),
  ]);

  return (
    <ResultClient
      loggedIn
      savedScore={isHollandScore(profile?.holland_profile) ? profile.holland_profile : null}
      hasBundle={hasCareerBundle((payments ?? []).map((row) => row.product))}
      autoSave={luu === "1"}
    />
  );
}
