"use client";

/** Biểu đồ CV theo kỳ — tách riêng để trang Tổng quan không phải tải thư viện biểu đồ. */
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/lib/recruiter/dates";
import type { Report, TrendRow } from "@/lib/recruiter/report";
import { CHART_BLUE, CHART_GREEN } from "@/lib/recruiter/reportExport";
import { Th } from "./reportCells";

const periodLabel = (key: string, byWeek: boolean) =>
  byWeek ? `Tuần từ ${formatDate(key)}` : `Tháng ${key.slice(5)}/${key.slice(0, 4)}`;
const tickLabel = (key: string, byWeek: boolean) =>
  byWeek ? formatDate(key).slice(0, 5) : `${key.slice(5)}/${key.slice(2, 4)}`;

function TrendTooltip({ active, payload, byWeek }: { active?: boolean; payload?: { payload: TrendRow }[]; byWeek: boolean }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rp-card" style={{ padding: "6px 10px", fontSize: 12 }}>
      <b>{periodLabel(row.key, byWeek)}</b>
      <div>{row.cv} CV, trong đó {row.hired} đã nhận việc</div>
    </div>
  );
}

export default function TrendCard({ report: r }: { report: Report }) {
  const unit = r.trendByWeek ? "tuần" : "tháng";
  // xếp chồng: phần đã nhận việc ở đáy, cả cột = tổng CV nhận
  const rows = r.trend.map((t) => ({ ...t, other: t.cv - t.hired }));
  return (
    <section className="rp-card">
      <h2>Số CV theo {unit}</h2>
      {!rows.length ? (
        <p className="rp-muted">Chưa có dữ liệu</p>
      ) : (
        <>
          <div className="rp-legend">
            <span><i style={{ background: CHART_GREEN }} />Đã nhận việc</span>
            <span><i style={{ background: CHART_BLUE }} />CV còn lại</span>
            <span>Chiều cao cột = tổng CV nhận</span>
          </div>
          <div className="rp-chart" role="img" aria-label={`Biểu đồ số CV theo ${unit}`}>
            <BarChart width={900} height={220} data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} style={{ maxWidth: "100%", height: "auto" }}>
              <CartesianGrid vertical={false} stroke="#e8ebf0" />
              <XAxis dataKey="key" tickFormatter={(k: unknown) => (typeof k === "string" ? tickLabel(k, r.trendByWeek) : "")} tick={{ fontSize: 11, fill: "#666" }} tickLine={false} stroke="#c9ced8" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: "#00000008" }} content={<TrendTooltip byWeek={r.trendByWeek} />} />
              <Bar dataKey="hired" stackId="cv" fill={CHART_GREEN} maxBarSize={36} isAnimationActive={false} />
              <Bar dataKey="other" stackId="cv" fill={CHART_BLUE} maxBarSize={36} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </div>
          <details>
            <summary>Xem dạng bảng</summary>
            <table>
              <thead><tr><Th>Kỳ</Th><Th num>CV nhận</Th><Th num>Đã nhận việc</Th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.key}><td>{periodLabel(t.key, r.trendByWeek)}</td><td className="rp-num">{t.cv}</td><td className="rp-num">{t.hired}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
