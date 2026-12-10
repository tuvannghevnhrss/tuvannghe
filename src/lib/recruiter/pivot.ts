/**
 * Bảng tự dựng (kiểu Pivot): nhóm theo một chiều, tùy chọn chia cột theo chiều thứ hai.
 * Dùng cùng cách tính "đã tới bước X" với báo cáo tổng hợp. Dòng tổng luôn tính lại
 * từ hồ sơ gốc (không cộng các tỷ lệ).
 */
import { ALL_STATUSES, STAGE } from "./constants";
import { daysBetween, formatDate, parseDate, toIsoDate } from "./dates";
import { allocateCosts, costOf } from "./costs";
import { buildCohort, type CohortRow, type ReportFilter } from "./report";
import type { Dataset } from "./types";

export const DIMENSIONS = [
  ["source", "Nguồn"],
  ["job", "Vị trí"],
  ["department", "Phòng ban"],
  ["owner", "Người phụ trách"],
  ["status", "Trạng thái hiện tại"],
  ["grade", "Xếp loại AI"],
  ["month", "Tháng nhận CV"],
  ["week", "Tuần nhận CV"],
  ["reason", "Lý do loại / từ chối"],
] as const;
export type Dimension = (typeof DIMENSIONS)[number][0];

export type MetricFormat = "count" | "percent" | "days" | "score" | "money";

/** Dữ liệu ngoài danh sách hồ sơ mà một số chỉ số cần (chi phí đã phân bổ cho từng hồ sơ). */
export type PivotContext = { cost: Map<string, number> };
const NO_CONTEXT: PivotContext = { cost: new Map() };

const average = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const reached = (rows: CohortRow[], stage: number) => rows.filter((r) => r.reach >= stage).length;
const ratio = (a: number, b: number) => (b ? a / b : null);

export const METRICS = {
  cv: { label: "Số CV", format: "count", of: (r) => r.length },
  screened: { label: "Đạt sàng lọc", format: "count", of: (r) => reached(r, STAGE.screened) },
  interviewed: { label: "Đã phỏng vấn", format: "count", of: (r) => reached(r, STAGE.interviewed) },
  offered: { label: "Gửi offer", format: "count", of: (r) => reached(r, STAGE.offered) },
  hired: { label: "Đã nhận việc", format: "count", of: (r) => reached(r, STAGE.hired) },
  probation: { label: "Qua thử việc", format: "count", of: (r) => reached(r, STAGE.probation) },
  pctProbation: { label: "% CV → Qua thử việc", format: "percent", of: (r) => ratio(reached(r, STAGE.probation), r.length) },
  cost: { label: "Chi phí (VND)", format: "money", of: (r, ctx = NO_CONTEXT) => costOf(r, ctx.cost) },
  costPerCv: {
    label: "Chi phí / CV (VND)",
    format: "money",
    of: (r, ctx = NO_CONTEXT) => {
      const cost = costOf(r, ctx.cost);
      return cost == null || !r.length ? null : cost / r.length;
    },
  },
  costPerHire: {
    label: "Chi phí / người nhận việc (VND)",
    format: "money",
    of: (r, ctx = NO_CONTEXT) => {
      const cost = costOf(r, ctx.cost);
      const hired = reached(r, STAGE.hired);
      return cost == null || !hired ? null : cost / hired;
    },
  },
  pctScreened: { label: "% CV → Đạt sàng lọc", format: "percent", of: (r) => ratio(reached(r, STAGE.screened), r.length) },
  pctHired: { label: "% CV → Nhận việc", format: "percent", of: (r) => ratio(reached(r, STAGE.hired), r.length) },
  offerRate: {
    label: "Tỷ lệ nhận offer",
    format: "percent",
    of: (r) => {
      const accepted = reached(r, STAGE.accepted);
      return ratio(accepted, accepted + r.filter((x) => x.declinedOffer && x.reach < STAGE.accepted).length);
    },
  },
  daysToHire: {
    label: "Số ngày tuyển TB",
    format: "days",
    of: (r) =>
      average(
        r
          .filter((x) => x.reach >= STAGE.hired)
          .map((x) => daysBetween(x.c.receivedDate, x.date(STAGE.hired)))
          .filter((d): d is number => d != null && d >= 0),
      ),
  },
  aiScore: {
    label: "Điểm AI TB",
    format: "score",
    of: (r) => average(r.map((x) => x.c.aiScore).filter((s): s is number => s != null)),
  },
} satisfies Record<string, { label: string; format: MetricFormat; of: (rows: CohortRow[], ctx?: PivotContext) => number | null }>;
export type Metric = keyof typeof METRICS;

export type PivotConfig = {
  rows: Dimension;
  /** "" = không chia cột: mỗi chỉ số là một cột. */
  columns: Dimension | "";
  /** Khi chia cột chỉ dùng chỉ số đầu tiên. */
  metrics: Metric[];
};

type Group = { key: string; label: string };

function groupOf(dimension: Dimension, data: Dataset): (row: CohortRow) => Group | null {
  const jobs = new Map(data.jobs.map((j) => [j.id, j]));
  const named = (value: string, empty = "(không rõ)"): Group => ({ key: value, label: value || empty });
  switch (dimension) {
    case "source":
      return ({ c }) => named(c.source);
    case "owner":
      return ({ c }) => named(c.owner, "(chưa giao)");
    case "job":
      return ({ c }) => ({ key: c.jobId, label: jobs.get(c.jobId)?.title || c.jobTitle || "(không rõ)" });
    case "department":
      return ({ c }) => named(jobs.get(c.jobId)?.department ?? "");
    case "status":
      return ({ c }) => named(c.status);
    case "grade":
      return ({ c }) => named(c.aiGrade, "(chưa chấm)");
    case "month":
      return ({ c }) => {
        const key = c.receivedDate.slice(0, 7);
        return key ? { key, label: `${key.slice(5)}/${key.slice(0, 4)}` } : named("");
      };
    case "week":
      return ({ c }) => {
        const d = parseDate(c.receivedDate);
        if (!d) return named("");
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        const key = toIsoDate(d);
        return { key, label: `Tuần ${formatDate(key)}` };
      };
    case "reason":
      // chỉ tính hồ sơ đã kết thúc bằng loại / từ chối
      return ({ c }) =>
        c.status === "Loại" || c.status === "Từ chối offer" || c.status === "Không nhận việc" || c.status === "Không qua thử việc"
          ? named(c.reason.trim(), "(không ghi lý do)")
          : null;
  }
}

type Bucket = Group & { rows: CohortRow[] };

function bucket(cohort: CohortRow[], dimension: Dimension, data: Dataset): Bucket[] {
  const group = groupOf(dimension, data);
  const map = new Map<string, Bucket>();
  for (const row of cohort) {
    const g = group(row);
    if (!g) continue;
    const found = map.get(g.key);
    if (found) found.rows.push(row);
    else map.set(g.key, { ...g, rows: [row] });
  }
  const list = [...map.values()];
  // thời gian theo thứ tự lịch, trạng thái theo phễu, còn lại nhiều CV lên trước
  if (dimension === "month" || dimension === "week") return list.sort((a, b) => a.key.localeCompare(b.key));
  if (dimension === "status") {
    const order: readonly string[] = ALL_STATUSES;
    return list.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }
  if (dimension === "grade") return list.sort((a, b) => (a.key || "Z").localeCompare(b.key || "Z"));
  return list.sort((a, b) => b.rows.length - a.rows.length || a.label.localeCompare(b.label));
}

export type PivotTable = {
  rowTitle: string;
  columns: { key: string; label: string; format: MetricFormat }[];
  rows: { key: string; label: string; values: (number | null)[] }[];
  totals: (number | null)[];
  /** true: cột là các giá trị của chiều thứ hai, cột cuối là tổng hàng. */
  split: boolean;
};

export function buildPivot(data: Dataset, filter: ReportFilter, config: PivotConfig): PivotTable {
  let cohort = buildCohort(data, filter);
  // chiều "lý do" loại bớt hồ sơ, nên áp cho cả bảng để tổng khớp
  if (config.rows === "reason" || config.columns === "reason") {
    const keep = groupOf("reason", data);
    cohort = cohort.filter((r) => keep(r));
  }
  const metrics: Metric[] = config.metrics.length ? config.metrics : ["cv"];
  const ctx: PivotContext = { cost: allocateCosts(data.sourceCosts ?? [], data.candidates).perCandidate };
  const rowBuckets = bucket(cohort, config.rows, data);
  const rowTitle = DIMENSIONS.find(([key]) => key === config.rows)![1];

  if (!config.columns || config.columns === config.rows) {
    const values = (rows: CohortRow[]) => metrics.map((m) => METRICS[m].of(rows, ctx));
    return {
      rowTitle,
      split: false,
      columns: metrics.map((m) => ({ key: m, label: METRICS[m].label, format: METRICS[m].format })),
      rows: rowBuckets.map((b) => ({ key: b.key, label: b.label, values: values(b.rows) })),
      totals: values(cohort),
    };
  }

  const metric = METRICS[metrics[0]];
  const columnBuckets = bucket(cohort, config.columns, data);
  const columnOf = groupOf(config.columns, data);
  const values = (rows: CohortRow[]) => [
    ...columnBuckets.map((col) => {
      const cell = rows.filter((r) => columnOf(r)?.key === col.key);
      return cell.length ? metric.of(cell, ctx) : metric.format === "count" ? 0 : null;
    }),
    metric.of(rows, ctx),
  ];
  return {
    rowTitle,
    split: true,
    columns: [
      ...columnBuckets.map((c) => ({ key: c.key, label: c.label, format: metric.format as MetricFormat })),
      { key: "__total", label: "Tổng", format: metric.format },
    ],
    rows: rowBuckets.map((b) => ({ key: b.key, label: b.label, values: values(b.rows) })),
    totals: values(cohort),
  };
}

/** Sắp theo một cột; ô trống luôn nằm cuối. */
export function sortRows(rows: PivotTable["rows"], column: number, descending: boolean): PivotTable["rows"] {
  return [...rows].sort((a, b) => {
    const x = a.values[column];
    const y = b.values[column];
    if (x == null || y == null) return (x == null ? 1 : 0) - (y == null ? 1 : 0);
    return descending ? y - x : x - y;
  });
}

export async function pivotToXlsx(table: PivotTable, title: string): Promise<ArrayBuffer> {
  const mod = await import("exceljs");
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BaoCao");
  ws.addRow([title]).font = { bold: true };
  ws.addRow([table.rowTitle, ...table.columns.map((c) => c.label)]).font = { bold: true };
  const formats: Record<MetricFormat, string> = { count: "#,##0", percent: "0.0%", days: "0.0", score: "0.0", money: "#,##0" };
  const lines = [...table.rows.map((r) => ({ label: r.label, values: r.values })), { label: "Tổng", values: table.totals }];
  for (const { label, values } of lines) {
    const row = ws.addRow([label, ...values]);
    table.columns.forEach((c, i) => (row.getCell(i + 2).numFmt = formats[c.format]));
  }
  ws.getColumn(1).width = 30;
  table.columns.forEach((_, i) => (ws.getColumn(i + 2).width = 18));
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
