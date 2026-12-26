import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function startOfTodayVN(): string {
  const now = new Date();
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  const midnightVN = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()));
  return new Date(midnightVN.getTime() - VN_OFFSET_MS).toISOString();
}

function startOfMonthVN(): string {
  const now = new Date();
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  const monthStartVN = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1));
  return new Date(monthStartVN.getTime() - VN_OFFSET_MS).toISOString();
}

const PAGE_SIZE = 1000;

/** Supabase chỉ trả tối đa 1.000 dòng mỗi lần, nên phải đọc từng trang để tổng không bị thiếu. */
async function readUsage<T>(columns: string, since: string): Promise<T[]> {
  const supabase = createSupabaseAdminClient();
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("ai_usage_logs")
      .select(columns)
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}

export type AiUsageSummary = {
  costToday: number;
  costMtd: number;
  callsToday: number;
  errorCallsToday: number;
  byRoute: { route: string; cost: number; calls: number }[];
  byModel: { model: string; cost: number; calls: number }[];
};

export async function getAiUsageSummary(): Promise<AiUsageSummary> {
  const [todayRows, mtdRows] = await Promise.all([
    readUsage<{ cost_usd: number; route: string; model: string; status: string }>("cost_usd, route, model, status", startOfTodayVN()),
    readUsage<{ cost_usd: number }>("cost_usd", startOfMonthVN()),
  ]);

  const byRouteMap = new Map<string, { cost: number; calls: number }>();
  const byModelMap = new Map<string, { cost: number; calls: number }>();
  let errorCallsToday = 0;

  for (const r of todayRows) {
    const route = byRouteMap.get(r.route) ?? { cost: 0, calls: 0 };
    route.cost += r.cost_usd ?? 0;
    route.calls += 1;
    byRouteMap.set(r.route, route);

    const model = byModelMap.get(r.model) ?? { cost: 0, calls: 0 };
    model.cost += r.cost_usd ?? 0;
    model.calls += 1;
    byModelMap.set(r.model, model);

    if (r.status === "error") errorCallsToday += 1;
  }

  return {
    costToday: todayRows.reduce((s, r) => s + (r.cost_usd ?? 0), 0),
    costMtd: mtdRows.reduce((s, r) => s + (r.cost_usd ?? 0), 0),
    callsToday: todayRows.length,
    errorCallsToday,
    byRoute: Array.from(byRouteMap.entries())
      .map(([route, v]) => ({ route, ...v }))
      .sort((a, b) => b.cost - a.cost),
    byModel: Array.from(byModelMap.entries())
      .map(([model, v]) => ({ model, ...v }))
      .sort((a, b) => b.cost - a.cost),
  };
}

type UsageRow = { cost_usd: number; route: string; user_id: string | null; session_id: string | null };

/** Các tính năng tính chi phí theo lượt dùng; một lượt gồm mọi lời gọi AI của cùng một buổi. */
const TURN_LABELS: Record<string, string> = {
  "interview.trial": "Góp ý thử (cả buổi luyện thử)",
  "interview.practice": "Luyện từng câu",
  "interview.live": "Phỏng vấn thử với AI",
  "interview.real": "Phỏng vấn như thật",
  chat: "Chat (cả cuộc trò chuyện)",
};

export type TurnCost = { label: string; turns: number; average: number; highest: number };

export function toTurnCosts(rows: UsageRow[]): TurnCost[] {
  return Object.entries(TURN_LABELS).flatMap(([route, label]) => {
    const turns = new Map<string, number>();
    for (const row of rows) {
      if (row.route !== route || !row.session_id) continue;
      const key = `${row.user_id}:${row.session_id}`;
      turns.set(key, (turns.get(key) ?? 0) + Number(row.cost_usd ?? 0));
    }
    const costs = [...turns.values()];
    if (!costs.length) return [];
    return [{ label, turns: costs.length, average: costs.reduce((sum, cost) => sum + cost, 0) / costs.length, highest: Math.max(...costs) }];
  });
}

/** Chi phí mỗi lượt dùng trong 30 ngày gần nhất. */
export async function getTurnCosts(): Promise<TurnCost[]> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  return toTurnCosts(await readUsage<UsageRow>("cost_usd, route, user_id, session_id", since));
}

export type RecentAiCall = {
  id: string;
  route: string;
  model: string;
  costUsd: number;
  latencyMs: number | null;
  status: string;
  createdAt: string;
};

export async function listRecentAiCalls(limit = 30): Promise<RecentAiCall[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("ai_usage_logs")
    .select("id, route, model, cost_usd, latency_ms, status, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    route: r.route,
    model: r.model,
    costUsd: r.cost_usd,
    latencyMs: r.latency_ms,
    status: r.status,
    createdAt: r.created_at,
  }));
}

/** Ngưỡng cảnh báo chi phí AI/ngày (USD) — tĩnh cho tới khi có System Settings (M5). */
export const AI_DAILY_BUDGET_USD = 20;
