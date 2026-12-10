"use client";

/** Tab "Tự dựng bảng": chọn nhóm theo, chia cột, chỉ số; xem biểu đồ và bảng. */
import { useState, type Ref } from "react";
import { formatDate, formatNumber, toIsoDate } from "@/lib/recruiter/dates";
import {
  buildPivot,
  DIMENSIONS,
  METRICS,
  pivotToXlsx,
  sortRows,
  type Dimension,
  type Metric,
  type MetricFormat,
  type PivotConfig,
  type PivotTable,
} from "@/lib/recruiter/pivot";
import type { ReportFilter } from "@/lib/recruiter/report";
import type { Dataset } from "@/lib/recruiter/types";
import { Button, Card, Field, inputClass, useToast } from "./ui";
import { downloadFile } from "./useBackup";

export const formatMetric = (value: number | null, format: MetricFormat) =>
  value == null ? "—" : format === "percent" ? `${formatNumber(value * 100)}%` : format === "money" ? Math.round(value).toLocaleString("vi-VN") : formatNumber(value);

const PRESETS: [string, PivotConfig][] = [
  ["Hiệu quả theo nguồn", { rows: "source", columns: "", metrics: ["cv", "screened", "hired", "pctHired"] }],
  ["Nguồn × Trạng thái", { rows: "source", columns: "status", metrics: ["cv"] }],
  ["Vị trí theo tháng", { rows: "month", columns: "job", metrics: ["cv"] }],
  ["Năng suất nhân viên", { rows: "owner", columns: "", metrics: ["cv", "interviewed", "hired", "daysToHire"] }],
];

// Năm màu đầu của bảng màu đã kiểm tra mù màu; phần còn lại gộp thành "Khác"
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const OTHER_COLOR = "#9aa1ad";
const CHART_ROWS = 15;

/** Thanh ngang. Chia cột chỉ xếp chồng được với số đếm; tỷ lệ thì vẽ giá trị cả hàng. */
function PivotChart({ table }: { table: PivotTable }) {
  const column = table.split ? table.columns.length - 1 : 0;
  const { format, label } = table.columns[column];
  const stacked = table.split && format === "count";
  const parts = stacked
    ? table.columns
        .slice(0, -1)
        .map((c, i) => ({ label: c.label, index: i, total: table.totals[i] ?? 0 }))
        .sort((a, b) => b.total - a.total)
    : [];
  const shown = parts.slice(0, SERIES.length);
  const rest = parts.slice(SERIES.length);
  const rows = table.rows.slice(0, CHART_ROWS);
  const max = Math.max(...rows.map((r) => r.values[column] ?? 0), 0) || 1;

  if (!rows.length) return null;
  return (
    <section className="rp-card">
      <h2>Biểu đồ: {table.split ? "tổng theo hàng" : label}</h2>
      {stacked && (
        <div className="rp-legend">
          {shown.map((p, i) => <span key={p.index}><i style={{ background: SERIES[i] }} />{p.label}</span>)}
          {!!rest.length && <span><i style={{ background: OTHER_COLOR }} />Khác ({rest.length})</span>}
        </div>
      )}
      <div className="rp-funnel">
        {rows.map((r) => {
          const value = r.values[column] ?? 0;
          const width = `${(value / max) * 100}%`;
          const segments = stacked
            ? [
                ...shown.map((p, i) => ({ label: p.label, color: SERIES[i], value: r.values[p.index] ?? 0 })),
                { label: "Khác", color: OTHER_COLOR, value: rest.reduce((sum, p) => sum + (r.values[p.index] ?? 0), 0) },
              ].filter((s) => s.value > 0)
            : [];
          return (
            <div key={r.key} style={{ display: "contents" }}>
              <div>{r.label}</div>
              <div className="rp-track">
                {stacked ? (
                  <span className="rp-stack" style={{ width }}>
                    {segments.map((s) => (
                      <span key={s.label} title={`${r.label} · ${s.label}: ${s.value}`} style={{ flexGrow: s.value, background: s.color }} />
                    ))}
                  </span>
                ) : (
                  <span className="rp-fill" title={`${r.label}: ${formatMetric(r.values[column], format)}`} style={{ width }} />
                )}
              </div>
              <div className="rp-num"><b>{formatMetric(r.values[column], format)}</b></div>
            </div>
          );
        })}
      </div>
      {table.rows.length > rows.length && <p className="rp-muted">Biểu đồ hiện {rows.length} hàng đầu; bảng bên dưới có đủ {table.rows.length} hàng.</p>}
    </section>
  );
}

export default function PivotView({ data, filter, viewRef }: { data: Dataset; filter: ReportFilter; viewRef: Ref<HTMLDivElement> }) {
  const toast = useToast();
  const [config, setConfig] = useState<PivotConfig>(PRESETS[0][1]);
  const [sort, setSort] = useState<{ column: number; descending: boolean } | null>(null);
  const [showChart, setShowChart] = useState(true);

  const table = buildPivot(data, filter, config);
  const rows = sort && sort.column < table.columns.length ? sortRows(table.rows, sort.column, sort.descending) : table.rows;
  const split = table.split;
  const columnLabel = DIMENSIONS.find(([k]) => k === config.columns)?.[1].toLowerCase();
  const title = `Bảng theo ${table.rowTitle.toLowerCase()}${split ? ` × ${columnLabel}` : ""}`;
  const period = `CV nhận từ ${formatDate(filter.from) || "đầu"} đến ${formatDate(filter.to) || "nay"}`;

  const change = (patch: Partial<PivotConfig>) => {
    setConfig((c) => ({ ...c, ...patch }));
    setSort(null);
  };
  const toggle = (metric: Metric) => {
    const next = config.metrics.includes(metric) ? config.metrics.filter((m) => m !== metric) : [...config.metrics, metric];
    if (next.length) change({ metrics: next });
  };

  async function exportExcel() {
    try {
      const buffer = await pivotToXlsx({ ...table, rows }, `${title} — ${period}`);
      downloadFile(buffer, `BangBaoCao_${toIsoDate(new Date())}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      toast("Đã xuất file Excel");
    } catch {
      toast("Không tạo được file Excel");
    }
  }

  return (
    <>
      <Card className="print:hidden">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Mẫu nhanh:</span>
          {PRESETS.map(([name, preset]) => <Button key={name} size="sm" onClick={() => change(preset)}>{name}</Button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Nhóm theo (hàng)">
            <select className={inputClass} value={config.rows} onChange={(e) => change({ rows: e.target.value as Dimension })}>
              {DIMENSIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          <Field label="Chia cột theo">
            <select className={inputClass} value={split ? config.columns : ""} onChange={(e) => change({ columns: e.target.value as Dimension | "" })}>
              <option value="">(không chia)</option>
              {DIMENSIONS.filter(([key]) => key !== config.rows).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          {split && (
            <Field label="Chỉ số trong ô">
              <select className={inputClass} value={config.metrics[0]} onChange={(e) => change({ metrics: [e.target.value as Metric] })}>
                {Object.entries(METRICS).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
              </select>
            </Field>
          )}
        </div>
        {!split && (
          <fieldset className="mt-3">
            <legend className="text-xs font-medium text-slate-600">Chỉ số (chọn nhiều)</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {(Object.keys(METRICS) as Metric[]).map((key) => (
                <label key={key} className="flex items-center gap-1.5 text-sm text-slate-700">
                  <input type="checkbox" checked={config.metrics.includes(key)} onChange={() => toggle(key)} />
                  {METRICS[key].label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-sm text-slate-700">
            <input type="checkbox" checked={showChart} onChange={(e) => setShowChart(e.target.checked)} />
            Hiện biểu đồ
          </label>
          <span className="flex-1" />
          <Button onClick={exportExcel} disabled={!rows.length}>Xuất bảng Excel</Button>
        </div>
      </Card>

      <div ref={viewRef} className="rp">
        <section className="rp-card">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <div className="rp-muted">{period}</div>
        </section>
        {showChart && <PivotChart table={{ ...table, rows }} />}
        <section className="rp-card">
          <div className="rp-scroll">
            <table aria-label={title}>
              <thead>
                <tr>
                  <th>{table.rowTitle}</th>
                  {table.columns.map((c, i) => (
                    <th key={c.key} className="rp-num" aria-sort={sort?.column === i ? (sort.descending ? "descending" : "ascending") : undefined}>
                      <button type="button" className="rp-sort" title="Sắp xếp theo cột này"
                        onClick={() => setSort({ column: i, descending: sort?.column === i ? !sort.descending : true })}>
                        {c.label}{sort?.column === i ? (sort.descending ? " ▼" : " ▲") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td><b>{r.label}</b></td>
                    {r.values.map((v, i) => <td key={table.columns[i].key} className="rp-num">{formatMetric(v, table.columns[i].format)}</td>)}
                  </tr>
                ))}
                {!rows.length ? (
                  <tr><td colSpan={table.columns.length + 1} className="rp-muted">Chưa có dữ liệu trong kỳ này</td></tr>
                ) : (
                  <tr className="rp-total">
                    <td>Tổng</td>
                    {table.totals.map((v, i) => <td key={table.columns[i].key} className="rp-num">{formatMetric(v, table.columns[i].format)}</td>)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
