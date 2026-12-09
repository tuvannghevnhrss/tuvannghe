/** So sánh hai kỳ báo cáo. */
import { addDays, daysBetween, parseDate, toIsoDate } from "./dates";
import { buildPivot, METRICS, type Dimension, type Metric, type MetricFormat } from "./pivot";
import { buildCohort, type ReportFilter } from "./report";
import type { Dataset } from "./types";

export type Period = { from: string; to: string };
export type CompareMode = "previous" | "lastYear" | "custom";

const lastDayOfMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

/** Lùi n tháng; ngày cuối tháng vẫn là ngày cuối tháng. */
function shiftMonths(iso: string, months: number): string {
  const d = parseDate(iso)!;
  const isEnd = d.getDate() === lastDayOfMonth(d.getFullYear(), d.getMonth());
  const first = new Date(d.getFullYear(), d.getMonth() - months, 1);
  const last = lastDayOfMonth(first.getFullYear(), first.getMonth());
  return toIsoDate(new Date(first.getFullYear(), first.getMonth(), isEnd ? last : Math.min(d.getDate(), last)));
}

/**
 * Kỳ đối chiếu. Kỳ bắt đầu từ ngày 1 (tháng, quý, năm đang chạy) được lùi theo tháng
 * để so đúng cùng đoạn; kỳ tùy ý lùi đúng bằng số ngày của nó.
 */
export function comparisonPeriod(current: Period, mode: Exclude<CompareMode, "custom">): Period {
  if (mode === "lastYear") return { from: shiftMonths(current.from, 12), to: shiftMonths(current.to, 12) };
  const from = parseDate(current.from)!;
  const to = parseDate(current.to)!;
  if (from.getDate() === 1) {
    const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
    return { from: shiftMonths(current.from, months), to: shiftMonths(current.to, months) };
  }
  const length = Math.round(daysBetween(current.from, current.to)!) + 1;
  return { from: addDays(current.from, -length), to: addDays(current.to, -length) };
}

export type Change = {
  current: number | null;
  previous: number | null;
  /** Chênh lệch tuyệt đối; với tỷ lệ là hiệu hai tỷ lệ (0,05 = 5 điểm %). */
  delta: number | null;
  /** Tăng giảm tương đối, chỉ cho số đếm. */
  relative: number | null;
  /** true = tốt lên, false = xấu đi, null = không đổi hoặc không so được. */
  better: boolean | null;
};

function change(current: number | null, previous: number | null, format: MetricFormat): Change {
  const delta = current == null || previous == null ? null : current - previous;
  return {
    current,
    previous,
    delta,
    relative: format === "count" && delta != null && previous ? delta / previous : null,
    // số ngày tuyển càng ít càng tốt
    better: !delta ? null : format === "days" ? delta < 0 : delta > 0,
  };
}

const SUMMARY: Metric[] = ["cv", "screened", "interviewed", "offered", "hired", "pctScreened", "pctHired", "offerRate", "daysToHire", "aiScore"];

export function compareSummary(data: Dataset, filter: ReportFilter, current: Period, previous: Period) {
  const now = buildCohort(data, { ...filter, ...current });
  const before = buildCohort(data, { ...filter, ...previous });
  return SUMMARY.map((key) => {
    const m = METRICS[key];
    return { key, label: m.label, format: m.format as MetricFormat, ...change(m.of(now), m.of(before), m.format) };
  });
}

export function compareBreakdown(
  data: Dataset,
  filter: ReportFilter,
  current: Period,
  previous: Period,
  dimension: Dimension,
  metric: Metric,
) {
  const config = { rows: dimension, columns: "" as const, metrics: [metric] };
  const now = buildPivot(data, { ...filter, ...current }, config);
  const before = buildPivot(data, { ...filter, ...previous }, config);
  const format = METRICS[metric].format as MetricFormat;
  const empty = format === "count" ? 0 : null;
  const labels = new Map([...before.rows, ...now.rows].map((r) => [r.key, r.label]));
  const valueOf = (rows: typeof now.rows, key: string) => {
    const row = rows.find((r) => r.key === key);
    return row ? row.values[0] : empty;
  };
  // hàng có trong kỳ này trước (theo thứ tự bảng), rồi tới hàng chỉ có ở kỳ trước
  const keys = [...new Set([...now.rows, ...before.rows].map((r) => r.key))];
  return {
    format,
    rows: keys.map((key) => ({ key, label: labels.get(key)!, ...change(valueOf(now.rows, key), valueOf(before.rows, key), format) })),
    total: change(now.totals[0], before.totals[0], format),
  };
}
