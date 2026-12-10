"use client";

/**
 * Các khối báo cáo. Dùng class riêng (rp-*) thay vì Tailwind để file HTML xuất ra
 * hiển thị giống hệt trên màn hình.
 */
import type { ReactNode } from "react";
import { FUNNEL_LABELS } from "@/lib/recruiter/constants";
import { formatDate, formatNumber, formatPercent } from "@/lib/recruiter/dates";
import type { Report } from "@/lib/recruiter/report";
import { formatMoney } from "@/lib/recruiter/salary";
import type { Job } from "@/lib/recruiter/types";
import { Th } from "./reportCells";

const offerRate = (accepted: number, declined: number) => formatPercent(accepted, accepted + declined);

export function KpiRow({ report: r }: { report: Report }) {
  const items = [
    ["CV nhận", formatNumber(r.total), ""],
    ["Đạt sàng lọc", formatNumber(r.screened), `${formatPercent(r.screened, r.total)} số CV`],
    ["Đã phỏng vấn", formatNumber(r.interviewed), `${formatPercent(r.interviewed, r.total)} số CV`],
    ["Gửi offer", formatNumber(r.offered), `${formatPercent(r.offered, r.interviewed)} số đã PV`],
    ["Tỷ lệ nhận offer", offerRate(r.accepted, r.declined), `${r.accepted} nhận / ${r.declined} từ chối`],
    ["Đã nhận việc", formatNumber(r.hired), `${formatPercent(r.hired, r.total)} số CV`],
    ["Thời gian tuyển TB", r.avgDaysToHire == null ? "—" : `${formatNumber(r.avgDaysToHire)} ngày`, "từ nhận CV đến đi làm"],
    ["Tỷ lệ đến phỏng vấn", formatPercent(r.attended, r.attendanceBase), r.attendanceBase ? `${r.attended} đến / ${r.attendanceBase} vòng đã hẹn` : "chưa có vòng PV nào có kết quả"],
    ["Tỷ lệ qua thử việc", formatPercent(r.probationPassed, r.probationPassed + r.probationFailed), r.probationPassed + r.probationFailed ? `${r.probationPassed} qua / ${r.probationFailed} không qua` : "chưa có kết quả thử việc"],
    ["Chi phí / người tuyển được", r.costPerHire == null ? "—" : `${formatMoney(r.costPerHire)} đ`, r.totalCost == null ? "chưa nhập chi phí" : `tổng chi ${formatMoney(r.totalCost)} đ`],
    ["Số vòng PV / người nhận việc", r.avgRoundsPerHire == null ? "—" : formatNumber(r.avgRoundsPerHire), "trung bình, tính người đã có vòng PV ghi nhận"],
  ];
  return (
    <div className="rp-kpis">
      {items.map(([label, value, sub]) => (
        <div key={label} className="rp-kpi">
          <div className="rp-label">{label}</div>
          <div className="rp-value">{value}</div>
          <div className="rp-sub">{sub || " "}</div>
        </div>
      ))}
    </div>
  );
}

export function FunnelCard({ report: r }: { report: Report }) {
  const max = Math.max(1, r.funnel[0]);
  return (
    <section className="rp-card">
      <h2>Phễu tuyển dụng</h2>
      <div className="rp-funnel">
        {r.funnel.map((count, i) => (
          <div key={FUNNEL_LABELS[i]} style={{ display: "contents" }}>
            <div>{FUNNEL_LABELS[i]}</div>
            <div className="rp-track" title={`${FUNNEL_LABELS[i]}: ${count}`}>
              <span className="rp-fill" style={{ width: `${(count / max) * 100}%` }} />
            </div>
            <div className="rp-num">
              <b>{formatNumber(count)}</b>{" "}
              {i > 0 && <span className="rp-muted" title="so với bước trước">({formatPercent(count, r.funnel[i - 1])})</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SpeedCard({ report: r }: { report: Report }) {
  return (
    <section className="rp-card">
      <h2>Tốc độ xử lý (số ngày trung bình)</h2>
      <table>
        <tbody>
          {r.speed.map((s) => (
            <tr key={s.label}>
              <td>{s.label}</td>
              <td className="rp-num"><b>{formatNumber(s.days)}</b> ngày</td>
              <td className="rp-num rp-muted">{s.count} UV</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="rp-muted">Bước nào nhiều ngày nhất là chỗ đang bị tắc.</p>
    </section>
  );
}

const EmptyRow = ({ columns }: { columns: number }) => (
  <tr><td colSpan={columns} className="rp-muted">Chưa có dữ liệu</td></tr>
);

export function SourceCard({ report: r }: { report: Report }) {
  const max = Math.max(1, ...r.sources.map((s) => s.cv));
  return (
    <section className="rp-card">
      <h2>Chuyển đổi theo nguồn</h2>
      <div className="rp-scroll">
        <table>
          <thead>
            <tr>
              <Th>Nguồn</Th><Th>CV nhận</Th><Th num>Đạt SL</Th><Th num>Đã PV</Th><Th num>Offer</Th><Th num>Nhận việc</Th>
              <Th num>CV → Đạt SL</Th><Th num>CV → Nhận việc</Th><Th num>Nhận offer</Th><Th num>Điểm AI TB</Th>
              <Th num>Qua thử việc</Th><Th num>CV → Qua thử việc</Th>
              <Th num>Chi phí</Th><Th num>Chi phí / CV</Th><Th num>Chi phí / nhận việc</Th><Th num>Chi phí / qua thử việc</Th>
            </tr>
          </thead>
          <tbody>
            {r.sources.map((s) => (
              <tr key={s.source}>
                <td><b>{s.source}</b></td>
                <td style={{ minWidth: 140 }}>
                  <span className="rp-inline" style={{ width: Math.round((s.cv / max) * 90) }} />
                  {s.cv}
                </td>
                <td className="rp-num">{s.screened}</td>
                <td className="rp-num">{s.interviewed}</td>
                <td className="rp-num">{s.offered}</td>
                <td className="rp-num"><b>{s.hired}</b></td>
                <td className="rp-num">{formatPercent(s.screened, s.cv)}</td>
                <td className="rp-num"><b>{formatPercent(s.hired, s.cv)}</b></td>
                <td className="rp-num">{offerRate(s.accepted, s.declined)}</td>
                <td className="rp-num">{formatNumber(s.avgAiScore)}</td>
                <td className="rp-num">{s.probationPassed}</td>
                <td className="rp-num"><b>{formatPercent(s.probationPassed, s.cv)}</b></td>
                <td className="rp-num">{formatMoney(s.cost)}</td>
                <td className="rp-num">{formatMoney(s.costPerCv)}</td>
                <td className="rp-num">{formatMoney(s.costPerHire)}</td>
                <td className="rp-num">{formatMoney(s.costPerProbationPass)}</td>
              </tr>
            ))}
            {!r.sources.length && <EmptyRow columns={16} />}
          </tbody>
        </table>
      </div>
      <p className="rp-muted">“CV → Nhận việc” cho biết nguồn nào ra người thật; “Đạt SL” cho biết chất lượng CV của nguồn. Nguồn tốt là nguồn ra người ở lại: xem “CV → Qua thử việc”. Chi phí (VND) lấy từ mục Chi phí tuyển dụng trong Cài đặt, chia đều cho các CV cùng nguồn nhận trong tháng đó; “—” nghĩa là nguồn chưa có khoản chi nào (không phải 0 đồng).</p>
    </section>
  );
}

function PositionCard({ report: r, onCloseJob }: { report: Report; onCloseJob?: (job: Job) => void }) {
  return (
    <section className="rp-card">
      <h2>Tiến độ theo vị trí (đợt tuyển hiện tại)</h2>
      <div className="rp-scroll">
        <table>
          <thead>
            <tr>
              <Th>Vị trí</Th><Th>Trạng thái</Th><Th num>Cần tuyển</Th><Th num>Đã nhận việc</Th><Th>Hoàn thành</Th>
              <Th num>Đang trong quy trình</Th><Th num>Tổng CV</Th><Th>Hạn tuyển</Th><Th num>Lương mong muốn (trung vị)</Th><Th num>Lương offer (trung vị)</Th>
            </tr>
          </thead>
          <tbody>
            {r.positions.map((p) => {
              const done = p.need ? Math.min(100, (p.hired / p.need) * 100) : 0;
              return (
                <tr key={p.job.id}>
                  <td><b>{p.job.title}</b>
                    <div className="rp-muted">{[p.job.department, p.job.openedAt && `đợt từ ${formatDate(p.job.openedAt)}`].filter(Boolean).join(" · ")}</div></td>
                  <td>
                    {p.job.status}
                    {p.done && <div className="rp-good">Đã đủ chỉ tiêu</div>}
                    {p.done && p.job.status === "Đang tuyển" && onCloseJob && (
                      <div className="rp-action">
                        <button type="button" onClick={() => onCloseJob(p.job)}>Đóng vị trí?</button>
                      </div>
                    )}
                  </td>
                  <td className="rp-num">{p.need}</td>
                  <td className="rp-num"><b>{p.hired}</b></td>
                  <td>
                    <div className="rp-track rp-meter">
                      <span className={`rp-fill${done >= 100 ? " rp-fill-done" : ""}`} style={{ width: `${done}%` }} />
                    </div>
                    <span className="rp-muted">{p.hired}/{p.need}{p.done ? " (đủ)" : ""}</span>
                  </td>
                  <td className="rp-num">{p.active}</td>
                  <td className="rp-num">{p.cv}</td>
                  <td>
                    {formatDate(p.job.deadline)}
                    {p.daysLeft != null && (
                      <div className={p.daysLeft < 0 ? "rp-late" : "rp-muted"}>
                        {p.daysLeft < 0 ? `quá ${-p.daysLeft} ngày` : `còn ${p.daysLeft} ngày`}
                      </div>
                    )}
                  </td>
                  <td className="rp-num">{formatMoney(p.expectedMedian)}</td>
                  <td className="rp-num">{formatMoney(p.offerMedian)}</td>
                </tr>
              );
            })}
            {!r.positions.length && <EmptyRow columns={10} />}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ReasonCard({ report: r }: { report: Report }) {
  return (
    <section className="rp-card">
      <h2>Lý do loại / từ chối</h2>
      <table>
        <thead><tr><Th>Loại</Th><Th>Lý do</Th><Th num>Số UV</Th></tr></thead>
        <tbody>
          {r.reasons.map((x) => (
            <tr key={`${x.status}|${x.reason}`}><td>{x.status}</td><td>{x.reason}</td><td className="rp-num">{x.count}</td></tr>
          ))}
          {!r.reasons.length && <EmptyRow columns={3} />}
        </tbody>
      </table>
      {r.declinedOffers > 0 && (
        <p className="rp-muted">
          Từ chối offer có lý do liên quan lương: <b>{r.declinedBySalary}/{r.declinedOffers}</b> ({formatPercent(r.declinedBySalary, r.declinedOffers)}).
        </p>
      )}
    </section>
  );
}

function StaffCard({ report: r }: { report: Report }) {
  return (
    <section className="rp-card">
      <h2>Theo nhân viên tuyển dụng</h2>
      <div className="rp-scroll">
        <table>
          <thead>
            <tr><Th>Nhân viên</Th><Th num>UV phụ trách</Th><Th num>Đang xử lý</Th><Th num>Đã PV</Th><Th num>Nhận việc</Th><Th num>Tin đã gửi</Th></tr>
          </thead>
          <tbody>
            {r.staff.map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td className="rp-num">{s.candidates}</td>
                <td className="rp-num">{s.active}</td>
                <td className="rp-num">{s.interviewed}</td>
                <td className="rp-num"><b>{s.hired}</b></td>
                <td className="rp-num">{s.messages}</td>
              </tr>
            ))}
            {!r.staff.length && <EmptyRow columns={6} />}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ReportView({
  report,
  title,
  subtitle,
  trend,
  onCloseJob,
}: {
  report: Report;
  title: string;
  subtitle: string;
  /** Biểu đồ truyền từ ngoài vào để chỉ trang Báo cáo mới tải thư viện biểu đồ. */
  trend: ReactNode;
  /** Có thì bảng tiến độ hiện nút "Đóng vị trí?" cho vị trí đã đủ chỉ tiêu. */
  onCloseJob?: (job: Job) => void;
}) {
  return (
    <>
      <section className="rp-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <div className="rp-muted">{subtitle}</div>
      </section>
      <KpiRow report={report} />
      <div className="rp-two">
        <FunnelCard report={report} />
        <SpeedCard report={report} />
      </div>
      <SourceCard report={report} />
      {trend}
      <PositionCard report={report} onCloseJob={onCloseJob} />
      <div className="rp-two">
        <ReasonCard report={report} />
        <StaffCard report={report} />
      </div>
    </>
  );
}
