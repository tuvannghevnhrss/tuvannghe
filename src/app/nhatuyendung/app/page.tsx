"use client";

import Link from "next/link";
import { FunnelCard, KpiRow, SourceCard } from "@/components/recruiter/ReportView";
import RetentionBanner from "@/components/recruiter/RetentionBanner";
import SampleData from "@/components/recruiter/SampleData";
import TasksCard from "@/components/recruiter/TasksCard";
import TodoPanel from "@/components/recruiter/TodoPanel";
import { Card } from "@/components/recruiter/ui";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import { computeReport } from "@/lib/recruiter/report";
import { defaultRange, REPORT_CSS } from "@/lib/recruiter/reportExport";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

const linkClass = "font-medium text-blue-700 hover:underline";

export default function RecruiterHomePage() {
  const { data } = useRecruiterData();
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const today = toIsoDate(new Date());
  const range = defaultRange(today);
  const report = computeReport(data, range, today);

  return (
    <>
      <style>{REPORT_CSS}</style>
      <SampleData />
      <RetentionBanner />
      {!data.candidates.length && (
        <Card title="Bắt đầu">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>
              Nhập tên công ty, nguồn tuyển, nhân viên tại <Link className={linkClass} href="/nhatuyendung/app/cai-dat">Cài đặt</Link>.
            </li>
            <li>
              Tạo vị trí cần tuyển tại <Link className={linkClass} href="/nhatuyendung/app/vi-tri">Vị trí tuyển</Link>.
            </li>
            <li>
              Tải CV lên và chấm điểm tại <Link className={linkClass} href="/nhatuyendung/app/phan-tich-cv">Phân tích CV</Link>.
            </li>
            <li>
              Đã dùng bản HTML? Nhập file Excel cũ tại{" "}
              <Link className={linkClass} href="/nhatuyendung/app/cai-dat#du-lieu">Cài đặt → Dữ liệu</Link>.
            </li>
          </ol>
        </Card>
      )}

      <h2 className="text-base font-semibold text-slate-900">Việc cần làm</h2>
      <TodoPanel candidates={data.candidates} tasks={data.tasks} user={data.settings.currentUserName} probationDays={data.settings.probationDays} />
      <TasksCard tasks={data.tasks} candidates={data.candidates} staff={data.settings.staff} user={data.settings.currentUserName} />

      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-base font-semibold text-slate-900">Tình hình tuyển dụng</h2>
        <span className="text-xs text-slate-500">
          CV nhận từ {formatDate(range.from)} đến nay · <Link className={linkClass} href="/nhatuyendung/app/bao-cao">Xem báo cáo đầy đủ</Link>
        </span>
      </div>
      <div className="rp">
        <KpiRow report={report} />
        <FunnelCard report={report} />
        <SourceCard report={report} />
      </div>
    </>
  );
}
