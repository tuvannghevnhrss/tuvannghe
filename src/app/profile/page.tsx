export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import nextDynamic from "next/dynamic";
import type { PropsWithChildren } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import StepTabs from "@/components/StepTabs";
import ResultTab from "@/components/profile/ResultTab";

// Chỉ tải JS của bước đang mở.
const OptionsTab = nextDynamic(() => import("@/components/OptionsTab"));
const CompareTab = nextDynamic(() => import("@/components/CompareTab"));
const PlanTab = nextDynamic(() => import("@/components/PlanTab"));
const DecisionTab = nextDynamic(() => import("@/components/profile/DecisionTab"));
import { toText } from "@/lib/toText";
import { btn } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";
import { choicesBasis } from "@/lib/career/basis";
import { buildCriteria, isDecisionOpen, parseCompare, sameJob, splitPlan, summarise } from "@/lib/career/compare";
import { parseDecision, parseNotes, parseSuggestions } from "@/lib/career/extras";
import { hasCareerBundle } from "@/lib/entitlements";
import { isHollandScore } from "@/lib/holland";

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

  if (!user) redirect(`/signup?redirectedFrom=${encodeURIComponent(`/profile?step=${step}`)}`);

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
      .select("mbti_type, holland_profile, knowdell_summary, knowdell")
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
  const profile = profileRes.data ?? { mbti_type: null, holland_profile: null, knowdell_summary: null, knowdell: null };

  const valueDict = toDict(valuesRes.data, "value_key");
  const kb = (profile.knowdell ?? {}) as {
    values?: { value_key?: string }[];
    skills?: { skill_key?: string }[];
    interests?: { interest_key?: string }[];
    compare?: unknown;
    suggestions?: unknown;
    notes?: unknown;
    decision?: unknown;
  };
  const values = toText(kb.values, [valueDict]);
  const skills = toText(kb.skills, [toDict(skillsRes.data, "skill_key")]);
  const jobs = toText(kb.interests, [toDict(interestsRes.data, "interest_key")]);
  const topValues = (kb.values ?? [])
    .slice(0, 3)
    .flatMap((item) => (item.value_key ? [{ id: item.value_key, label: valueDict[item.value_key] ?? item.value_key }] : []));

  const holland = isHollandScore(profile.holland_profile) ? profile.holland_profile : null;
  const hasBundle = hasCareerBundle((paymentsRes.data ?? []).map((item) => item.product));

  const suggestions = parseSuggestions(kb.suggestions);
  const compare = parseCompare(kb.compare);
  const criteria = buildCriteria(topValues);
  const summary = summarise(compare, criteria);

  const goal = goalRes.data ?? null;
  const goalJob = goal?.job?.trim() || null;
  const actions = actionsRes.data ?? [];
  const plan = splitPlan(actions, goalJob);
  const notes = parseNotes(kb.notes);
  const savedDecision = parseDecision(kb.decision);
  // Quyết định của nghề đã thử trước không áp dụng cho nghề đang thử.
  const decision = savedDecision && goalJob && sameJob(savedDecision.job, goalJob) ? savedDecision : null;

  // Nghề để điền nhanh vào bảng so sánh: gợi ý trước, rồi đến nghề đã đánh dấu.
  const candidates = [...(suggestions?.cards.map((card) => card.job) ?? []), ...jobs].filter(
    (job, index, all) => all.findIndex((item) => sameJob(item, job)) === index,
  );

  const rated = summary.length > 0 && summary.every((item) => item.known > 0);
  const decisionOpen = Boolean(goalJob) && isDecisionOpen(plan.current);
  const planDone = plan.current.filter((item) => item.done).length;
  const locked = (state: string) => (hasBundle ? state : "Trong trọn bộ");
  const tabs = [
    { key: "trait", label: "Kết quả", state: holland ? "Đã có" : "Chưa làm", done: Boolean(holland) },
    { key: "options", label: "Gợi ý nghề", state: locked(suggestions ? "Đã có" : "Chưa xem"), done: hasBundle && Boolean(suggestions) },
    { key: "compare", label: "So sánh 3 nghề", state: locked(rated ? "Đã chấm" : summary.length ? "Đang chấm" : "Chưa làm"), done: hasBundle && rated },
    {
      key: "plan",
      label: "Kế hoạch 30 ngày",
      state: plan.current.length ? `Xong ${planDone}/${plan.current.length} việc` : locked("Chưa làm"),
      done: plan.current.length > 0 && planDone === plan.current.length,
    },
    { key: "focus", label: "Quyết định", state: locked(decision ? "Đã chọn" : decisionOpen ? "Sẵn sàng" : "Chưa tới"), done: hasBundle && Boolean(decision) },
  ];
  const displayName = user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "bạn";

  return (
    <div className="bg-white text-ink">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <p className="mb-4 text-lg font-semibold text-muted">Hồ sơ hướng nghiệp của {displayName}</p>
        <StepTabs current={step} tabs={tabs} />

        <div className="mt-8">
          {step === "trait" && (
            <ResultTab holland={holland} values={values} skills={skills} jobs={jobs} compare={compare} hasBundle={hasBundle} mbti={profile.mbti_type ?? null} />
          )}

          {step === "options" && (
            <Step title="Có những nghề nào hợp với bạn?" text="Năm nghề nên tìm hiểu, kèm lý do và điều cần kiểm chứng.">
              {hasBundle ? (
                <OptionsTab
                  hasHolland={Boolean(holland)}
                  hasChoices={jobs.length > 0}
                  cards={suggestions?.cards ?? []}
                  stale={Boolean(suggestions && suggestions.basis !== choicesBasis(holland, kb))}
                  oldSummary={typeof profile.knowdell_summary === "string" ? profile.knowdell_summary.trim() : ""}
                  compare={compare}
                />
              ) : (
                <BundleGate />
              )}
            </Step>
          )}

          {step === "compare" && (
            <Step title="Nên thử nghề nào trước?" text="Chấm từng dòng cho mỗi nghề. Dòng nào chưa rõ thì để “Chưa biết”, dòng đó không bị trừ điểm.">
              {hasBundle ? <CompareTab initial={compare} criteria={criteria} candidates={candidates} /> : <BundleGate />}
            </Step>
          )}

          {step === "plan" && (
            <Step title="Nghề này thật sự thế nào?" text="Làm từng việc nhỏ trong 30 ngày và ghi lại điều bạn học được.">
              {hasBundle || actions.length ? <PlanTab actions={plan.current} past={plan.past} notes={notes} job={goalJob} /> : <BundleGate />}
            </Step>
          )}

          {step === "focus" && (
            <Step title="Đi tiếp hay đổi hướng?" text="Xem lại điều bạn đã học được khi thử nghề, rồi chọn bước tiếp theo.">
              {hasBundle ? (
                <DecisionTab
                  key={goalJob}
                  job={goalJob}
                  open={decisionOpen}
                  actions={plan.current}
                  notes={notes}
                  decision={decision}
                />
              ) : (
                <BundleGate />
              )}
              {goal && <SavedGoal goal={goal} />}
            </Step>
          )}
        </div>
      </div>
    </div>
  );
}

function BundleGate() {
  return (
    <div className="rounded-2xl bg-brand-green-soft p-6">
      <p className="mb-5 text-lg">Bước này nằm trong trọn bộ hướng nghiệp {dong(PRICES.knowdell)}.</p>
      <Link href="/pricing" className={btn.green}>
        Xem trọn bộ
      </Link>
    </div>
  );
}

function Step({ title, text, children }: PropsWithChildren<{ title: string; text: string }>) {
  return (
    <section className="space-y-8">
      <div className="max-w-3xl">
        <h1 className="text-balance text-[30px] font-extrabold leading-tight tracking-tight sm:text-[42px]">{title}</h1>
        <p className="mt-3 text-lg text-muted">{text}</p>
      </div>
      {children}
    </section>
  );
}

type Goal = { job: string | null; goals: string | null; activities: string | null; start_date: string | null; end_date: string | null; supporters: string | null };

/** Mục tiêu người dùng đã ghi ở phiên bản trước, chỉ để xem lại. */
function SavedGoal({ goal }: { goal: Goal }) {
  // Dòng do kế hoạch 30 ngày tự tạo, không phải người dùng ghi
  if (!goal.activities && goal.goals === `Thử nghề ${goal.job} trong 30 ngày rồi quyết định`) return null;
  const rows = [
    ["Nghề", goal.job],
    ["Mục tiêu", goal.goals],
    ["Hoạt động", goal.activities],
    ["Người hỗ trợ", goal.supporters],
    ["Bắt đầu", goal.start_date?.split("-").reverse().join("/")],
    ["Hoàn thành", goal.end_date?.split("-").reverse().join("/")],
  ].filter(([, value]) => value);
  if (!rows.length) return null;
  return (
    <details className="border-t border-line pt-6">
      <summary className="cursor-pointer font-semibold text-brand-green">Xem mục tiêu đã ghi</summary>
      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[140px_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd className="whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
