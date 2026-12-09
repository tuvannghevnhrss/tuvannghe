"use client";

/** Tab "So sánh kỳ": kỳ đang chọn ở bộ lọc so với một kỳ đối chiếu. */
import { useState, type Ref } from "react";
import { compareBreakdown, compareSummary, comparisonPeriod, type Change, type CompareMode, type Period } from "@/lib/recruiter/compare";
import { formatDate, formatNumber } from "@/lib/recruiter/dates";
import { DIMENSIONS, METRICS, type Dimension, type Metric, type MetricFormat } from "@/lib/recruiter/pivot";
import type { ReportFilter } from "@/lib/recruiter/report";
import type { Dataset } from "@/lib/recruiter/types";
import { formatMetric } from "./PivotView";
import { Card, Field, inputClass } from "./ui";

const BREAKDOWNS: Dimension[] = ["source", "job", "department", "owner", "grade", "reason"];

const range = (p: Period) => `${formatDate(p.from)} – ${formatDate(p.to)}`;

/** Mũi tên + chữ, không chỉ dựa vào màu. */
function Delta({ change, format }: { change: Change; format: MetricFormat }) {
  if (change.delta == null) return <span className="rp-muted">—</span>;
  if (!change.delta) return <span className="rp-muted">không đổi</span>;
  const size = Math.abs(change.delta);
  const amount = format === "percent" ? `${formatNumber(size * 100)} điểm %` : formatNumber(size);
  const relative = change.relative == null ? "" : ` (${formatNumber(Math.abs(change.relative) * 100)}%)`;
  return (
    <span className={change.better ? "rp-good" : "rp-late"}>
      {change.delta > 0 ? "▲ tăng" : "▼ giảm"} {amount}{relative}
    </span>
  );
}

export default function CompareView({ data, filter, viewRef }: { data: Dataset; filter: ReportFilter; viewRef: Ref<HTMLDivElement> }) {
  const [mode, setMode] = useState<CompareMode>("previous");
  const [custom, setCustom] = useState<Period>({ from: "", to: "" });
  const [dimension, setDimension] = useState<Dimension>("source");
  const [metric, setMetric] = useState<Metric>("cv");

  const valid = (from = "", to = "") => (from && to && from <= to ? { from, to } : null);
  const current = valid(filter.from, filter.to);
  const previous = !current ? null : mode === "custom" ? valid(custom.from, custom.to) : comparisonPeriod(current, mode);

  const controls = (
    <Card className="print:hidden">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="So với">
          <select className={inputClass} value={mode}
            onChange={(e) => {
              const next = e.target.value as CompareMode;
              // bắt đầu tự chọn từ kỳ đang đối chiếu cho khỏi phải nhập từ đầu
              if (next === "custom" && !custom.from && previous) setCustom(previous);
              setMode(next);
            }}>
            <option value="previous">Kỳ liền trước</option>
            <option value="lastYear">Cùng kỳ năm trước</option>
            <option value="custom">Khoảng tự chọn</option>
          </select>
        </Field>
        {mode === "custom" && (
          <>
            <Field label="Kỳ đối chiếu từ ngày">
              <input type="date" className={inputClass} value={custom.from} onChange={(e) => setCustom((p) => ({ ...p, from: e.target.value }))} />
            </Field>
            <Field label="Kỳ đối chiếu đến ngày">
              <input type="date" className={inputClass} value={custom.to} onChange={(e) => setCustom((p) => ({ ...p, to: e.target.value }))} />
            </Field>
          </>
        )}
        <Field label="Chi tiết theo">
          <select className={inputClass} value={dimension} onChange={(e) => setDimension(e.target.value as Dimension)}>
            {DIMENSIONS.filter(([key]) => BREAKDOWNS.includes(key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </Field>
        <Field label="Chỉ số chi tiết">
          <select className={inputClass} value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
            {Object.entries(METRICS).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
          </select>
        </Field>
      </div>
    </Card>
  );

  if (!current || !previous) {
    return (
      <>
        {controls}
        <Card><p className="text-sm text-slate-500">Hãy chọn đủ ngày bắt đầu và kết thúc cho cả hai kỳ để so sánh.</p></Card>
      </>
    );
  }

  const summary = compareSummary(data, filter, current, previous);
  const breakdown = compareBreakdown(data, filter, current, previous, dimension, metric);
  const dimensionLabel = DIMENSIONS.find(([key]) => key === dimension)![1];

  const head = (first: string) => (
    <thead>
      <tr>
        <th>{first}</th>
        <th className="rp-num">Kỳ này</th>
        <th className="rp-num">Kỳ đối chiếu</th>
        <th>Thay đổi</th>
      </tr>
    </thead>
  );
  const line = (key: string, label: string, change: Change, format: MetricFormat, total = false) => (
    <tr key={key} className={total ? "rp-total" : undefined}>
      <td>{label}</td>
      <td className="rp-num"><b>{formatMetric(change.current, format)}</b></td>
      <td className="rp-num">{formatMetric(change.previous, format)}</td>
      <td><Delta change={change} format={format} /></td>
    </tr>
  );

  return (
    <>
      {controls}
      <div ref={viewRef} className="rp">
        <section className="rp-card">
          <h2 style={{ margin: 0 }}>So sánh hai kỳ</h2>
          <div className="rp-muted">Kỳ này: {range(current)} · Kỳ đối chiếu: {range(previous)}</div>
          <div className="rp-muted">
            Lưu ý: ứng viên nhận gần đây chưa kịp đi hết quy trình, nên số phỏng vấn, offer và nhận việc của kỳ mới thường thấp hơn.
          </div>
        </section>
        <section className="rp-card">
          <h2>Chỉ số chung</h2>
          <div className="rp-scroll">
            <table aria-label="Chỉ số chung">
              {head("Chỉ số")}
              <tbody>{summary.map((s) => line(s.key, s.label, s, s.format))}</tbody>
            </table>
          </div>
        </section>
        <section className="rp-card">
          <h2>{METRICS[metric].label} theo {dimensionLabel.toLowerCase()}</h2>
          <div className="rp-scroll">
            <table aria-label="So sánh chi tiết">
              {head(dimensionLabel)}
              <tbody>
                {breakdown.rows.map((r) => line(r.key, r.label, r, breakdown.format))}
                {breakdown.rows.length ? (
                  line("__total", "Tổng", breakdown.total, breakdown.format, true)
                ) : (
                  <tr><td colSpan={4} className="rp-muted">Chưa có dữ liệu ở cả hai kỳ</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
