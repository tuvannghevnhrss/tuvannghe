export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import nextDynamic from "next/dynamic";
import type { PropsWithChildren } from "react";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import StepTabs from "@/components/StepTabs";
import HollandRadar from "@/components/HollandRadarClient";

// Chỉ tải JS của tab đang mở (mỗi tab render tuỳ theo `step`) — tránh gộp
// cả 4 tab (kể cả recharts trong PlanTab/GanttMini) vào 1 bundle ban đầu.
const OptionsTab = nextDynamic(() => import("@/components/OptionsTab"));
const FocusTab = nextDynamic(() => import("@/components/FocusTab"));
const PlanTab = nextDynamic(() => import("@/components/PlanTab"));
const CompareTab = nextDynamic(() => import("@/components/CompareTab"));
import { MBTI_MAP } from "@/lib/mbtiDescriptions";
import { HOLLAND_MAP } from "@/lib/hollandDescriptions";
import { toText } from "@/lib/toText";
import { btn } from "@/components/site/ui";
import { buildCriteria, parseCompare } from "@/lib/career/compare";
import { journeySteps, nextJourneyStep } from "@/lib/career/journey";
import { hasCareerBundle } from "@/lib/entitlements";
import { isHollandScore, readHolland } from "@/lib/holland";

type StepKey = "trait" | "options" | "compare" | "focus" | "plan";

function toDict<T extends Record<string, any>>(rows: T[] | null, key: keyof T) {
  return Object.fromEntries((rows ?? []).map((row) => [row[key] as string, row.vi]));
}

function getCurrentStep(raw: string | string[] | undefined): StepKey {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "options" || value === "compare" || value === "focus" || value === "plan") return value;
  return "trait";
}

export default async function Profile({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const sp = await searchParams;
  const step = getCurrentStep(sp?.step);

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/signup?redirectedFrom=/profile");

  const [
    profileRes,
    valuesRes,
    skillsRes,
    interestsRes,
    paymentsRes,
    goalRes,
    actionsRes,
  ] = await Promise.all([
    supabase
      .from("career_profiles")
      .select("mbti_type, holland_profile, knowdell_summary, knowdell, suggested_jobs")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("lookup_values").select("value_key, vi"),
    supabase.from("lookup_skills").select("skill_key, vi"),
    supabase.from("lookup_interests").select("interest_key, vi"),
    supabase.from("payments").select("product").eq("user_id", user.id).eq("status", "paid"),
    supabase
      .from("career_goal")
      .select("job, goals, activities, start_date, end_date, supporters")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("career_actions")
      .select("id, what, who, deadline, done")
      .eq("user_id", user.id)
      .order("deadline", { ascending: true }),
  ]);

  // Chưa có dòng hồ sơ thì hiển thị như hồ sơ trống, để người vừa mua trọn bộ vẫn dùng được ngay.
  const profile = profileRes.data ?? { mbti_type: null, holland_profile: null, knowdell_summary: null, knowdell: null, suggested_jobs: null };

  const valueDict = toDict(valuesRes.data, "value_key");
  const skillDict = toDict(skillsRes.data, "skill_key");
  const interestDict = toDict(interestsRes.data, "interest_key");

  const kb = (profile.knowdell ?? {}) as { values?: { value_key?: string }[]; skills?: unknown[]; interests?: unknown[]; compare?: unknown };
  const valuesVI = toText(kb.values, [valueDict]);
  const skillsVI = toText(kb.skills, [skillDict]);
  const interestsVI = toText(kb.interests, [interestDict]);

  type Radar = { name: string; score: number };
  const hollandRadar: Radar[] = [];
  let hollandCode: string | null = null;

  if (profile.holland_profile) {
    Object.entries(profile.holland_profile).forEach(([name, score]) => {
      hollandRadar.push({ name, score: score as number });
    });

    hollandCode = [...hollandRadar]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.name)
      .join("");
  }

  const holland = isHollandScore(profile.holland_profile) ? readHolland(profile.holland_profile) : null;
  const hollandUnclear = Boolean(holland?.flat || holland?.low);

  const hollandSections = hollandCode && !hollandUnclear
    ? hollandCode.split("").map((code) => ({
        code,
        info: HOLLAND_MAP[code as keyof typeof HOLLAND_MAP],
      }))
    : [];

  const mbtiCode: string | null = profile.mbti_type ?? null;
  const mbtiInfo = mbtiCode ? MBTI_MAP[mbtiCode as keyof typeof MBTI_MAP] : null;

  const hasBundle = hasCareerBundle((paymentsRes.data ?? []).map((item) => item.product));
  const canAnalyse = Boolean(hollandCode && interestsVI.length);
  const hasAnalysed =
    typeof profile.knowdell_summary === "string" && profile.knowdell_summary.trim().length > 0;

  const goal = goalRes.data ?? null;
  const actions = actionsRes.data ?? [];
  const compare = parseCompare(kb.compare);
  const topValues = (kb.values ?? [])
    .slice(0, 3)
    .flatMap((item) => (item.value_key ? [{ id: item.value_key, label: valueDict[item.value_key] ?? item.value_key }] : []));

  const flags = {
    hasHolland: Boolean(hollandCode),
    hasBundle,
    hasKnowdell: Boolean(valuesVI.length || skillsVI.length || interestsVI.length),
    hasCompare: compare.jobs.some(Boolean),
    hasPlan: actions.length > 0,
  };
  const nextStep = nextJourneyStep(flags);
  const displayName = user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "bạn";

  return (
    <DashboardShell>
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Hồ sơ hướng nghiệp của {displayName}</h1>
      </header>

      <NextStepCard {...nextStep} />
      <ProgressTimeline steps={journeySteps(flags)} />

      <nav className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
        <StepTabs current={step} />
      </nav>

      {step === "trait" && (
        <section className="grid gap-5 lg:grid-cols-3">
          <CompactResultCard
            eyebrow="Holland"
            title={!hollandCode ? "Chưa có Holland" : hollandUnclear ? "Holland: chưa rõ nhóm nổi bật" : `Holland: ${hollandCode}`}
            actionHref={!hollandCode ? "/holland/quiz" : "/holland/result"}
            actionLabel={!hollandCode ? "Làm miễn phí" : "Xem đầy đủ"}
          >
            {hollandCode ? (
              <div className="space-y-4">
                {hollandRadar.length > 0 && (
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <HollandRadar data={hollandRadar} />
                  </div>
                )}
                <PreviewList
                  title="Nhóm nổi bật"
                  items={hollandSections.map(({ code, info }) =>
                    info?.intro ? `${code}: ${info.intro}` : code
                  )}
                  limit={3}
                />
              </div>
            ) : (
              <EmptyState text="Holland giúp xác định nhóm nghề và môi trường công việc phù hợp hơn." />
            )}
          </CompactResultCard>

          <CompactResultCard
            eyebrow="Trọn bộ hướng nghiệp"
            title={flags.hasKnowdell ? "Điều quan trọng với bạn" : "Chưa chọn điều quan trọng với bạn"}
            actionHref={!flags.hasKnowdell ? "/knowdell" : undefined}
            actionLabel={!flags.hasKnowdell ? (hasBundle ? "Bắt đầu" : "Tìm hiểu") : undefined}
          >
            {flags.hasKnowdell ? (
              <div className="space-y-5">
                <PreviewList title="Giá trị cốt lõi" items={valuesVI} limit={5} />
                <PreviewList title="Kỹ năng động lực" items={skillsVI} limit={4} />
                <PreviewList title="Sở thích nghề nghiệp" items={interestsVI} limit={4} />
              </div>
            ) : (
              <EmptyState text="Phần này giúp làm rõ điều bạn ưu tiên khi chọn nghề và môi trường làm việc." />
            )}
          </CompactResultCard>

          <CompactResultCard
            eyebrow="MBTI"
            title={mbtiCode ? `MBTI: ${mbtiCode}` : "Chưa có MBTI"}
            actionHref={!mbtiCode ? "/mbti" : undefined}
            actionLabel={!mbtiCode ? "Làm MBTI" : undefined}
          >
            {mbtiCode && mbtiInfo ? (
              <>
                <p className="text-sm leading-7 text-slate-600">{mbtiInfo.intro}</p>
                <PreviewList title="Thế mạnh nổi bật" items={mbtiInfo.strengths} limit={3} />
              </>
            ) : (
              <EmptyState text="Bài thêm về kiểu tính cách, miễn phí. Không bắt buộc." />
            )}
          </CompactResultCard>
        </section>
      )}

      {step === "options" && (
        <Panel title="Gợi ý nghề" text="AI đọc kết quả Holland và điều quan trọng với bạn để gợi ý. Hãy coi đây là điểm bắt đầu để tìm hiểu.">
          {hasBundle ? <OptionsTab canAnalyse={canAnalyse} hasAnalysed={hasAnalysed} /> : <BundleGate />}
        </Panel>
      )}

      {step === "compare" && (
        <Panel title="So sánh 3 nghề" text="Điền các nghề bạn đang cân nhắc rồi chấm từng dòng. Dòng nào chưa rõ thì để “Chưa biết”.">
          {hasBundle ? <CompareTab initial={compare} criteria={buildCriteria(topValues)} /> : <BundleGate />}
        </Panel>
      )}

      {step === "plan" && (
        <Panel title="Kế hoạch 30 ngày" text="Làm từng việc nhỏ để biết nghề này có hợp với bạn không trước khi quyết định lớn.">
          {hasBundle || flags.hasPlan ? <PlanTab actions={actions} /> : <BundleGate />}
        </Panel>
      )}

      {step === "focus" && (
        <Panel title="Mục tiêu" text="Ghi lại nghề bạn chọn và điều cần đạt được.">
          <FocusTab existing={goal} />
        </Panel>
      )}
    </DashboardShell>
  );
}

function DashboardShell({ children }: PropsWithChildren) {
  return (
    <div className="bg-white text-ink">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {children}
      </div>
    </div>
  );
}

function BundleGate() {
  return (
    <div className="rounded-2xl bg-brand-green-soft p-6">
      <p className="mb-4">Phần này nằm trong trọn bộ hướng nghiệp.</p>
      <Link href="/pricing" className={btn.green}>
        Xem trọn bộ
      </Link>
    </div>
  );
}

function NextStepCard({ title, description, ctaLabel, ctaHref }: ReturnType<typeof nextJourneyStep>) {
  return (
    <section className="grid gap-5 rounded-2xl bg-brand-navy p-6 text-white sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
      <div>
        <p className="font-semibold text-brand-yellow">Việc nên làm tiếp</p>
        <h2 className="mt-1 text-2xl font-bold">{title}</h2>
        <p className="mt-2 max-w-3xl">{description}</p>
      </div>
      <Link href={ctaHref} className={btn.yellow}>
        {ctaLabel}
      </Link>
    </section>
  );
}

function ProgressTimeline({ steps }: { steps: { label: string; done: boolean }[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((step) => (
        <li key={step.label} className={`border-t-4 pt-3 ${step.done ? "border-brand-green" : "border-line"}`}>
          <p className="font-bold">{step.label}</p>
          <p className={step.done ? "text-brand-green" : "text-muted"}>{step.done ? "Đã xong" : "Chưa làm"}</p>
        </li>
      ))}
    </ol>
  );
}

function Panel({ title, text, children }: PropsWithChildren<{ title: string; text: string }>) {
  return (
    <section className="space-y-6 rounded-2xl border border-line bg-white p-5 sm:p-8">
      <div className="max-w-3xl">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <p className="mt-2 text-muted">{text}</p>
      </div>
      {children}
    </section>
  );
}

function CompactResultCard({
  eyebrow,
  title,
  children,
  actionHref,
  actionLabel,
}: PropsWithChildren<{
  eyebrow: string;
  title: string;
  actionHref?: string;
  actionLabel?: string;
}>) {
  return (
    <article className="rounded-2xl border border-white/70 bg-white/90 p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-600">{eyebrow}</p>
          <h2 className="mt-2 text-xl font-bold text-slate-950">{title}</h2>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {actionLabel}
          </Link>
        )}
      </div>
      <div className="mt-5 space-y-5">{children}</div>
    </article>
  );
}

function PreviewList({
  title,
  items,
  limit,
}: {
  title: string;
  items?: string[];
  limit: number;
}) {
  const visible = (items ?? []).filter(Boolean).slice(0, limit);

  if (visible.length === 0) return null;

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
      <ul className="mt-3 space-y-2">
        {visible.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm leading-6 text-slate-700">
            <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="line-clamp-2">{item}</span>
          </li>
        ))}
      </ul>
      {(items?.length ?? 0) > limit && (
        <p className="mt-2 text-xs font-medium text-slate-400">
          +{(items?.length ?? 0) - limit} mục khác
        </p>
      )}
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-500">
      {text}
    </div>
  );
}
