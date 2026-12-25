import type { Metadata } from "next";
import { isHollandScore } from "@/lib/holland";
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

  if (!user) return <ResultClient loggedIn={false} hasSaved={false} autoSave={false} />;

  const { data: profile } = await supabase.from("career_profiles").select("holland_profile").eq("user_id", user.id).maybeSingle();

  return <ResultClient loggedIn hasSaved={isHollandScore(profile?.holland_profile)} autoSave={luu === "1"} />;
}
