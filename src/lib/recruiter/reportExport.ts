/**
 * Kiểu dáng của báo cáo (dùng chung cho màn hình, bản in và file xuất) và đóng gói file HTML.
 * File xuất tự chứa, không script, mở được khi không có mạng.
 */
import { parseDate, toIsoDate } from "./dates";

// Cặp màu đã kiểm tra phân biệt được với người mù màu và đủ tương phản trên nền trắng
export const CHART_BLUE = "#2a78d6";
export const CHART_GREEN = "#008300";

export const REPORT_CSS = `
.rp{color:#191919;font-size:14px;line-height:1.5;display:flex;flex-direction:column;gap:14px;min-width:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rp *{box-sizing:border-box}
.rp h2{font-size:15px;font-weight:600;margin:0 0 12px}
.rp-card{background:#fff;border:1px solid #e2e5ea;border-radius:12px;padding:16px;min-width:0}
.rp-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:14px}
.rp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.rp-kpi{background:#fff;border:1px solid #e2e5ea;border-radius:12px;padding:12px 14px}
.rp-label,.rp-sub,.rp-muted{color:#666;font-size:12px}
.rp-value{font-size:24px;font-weight:600;margin-top:2px}
.rp-funnel{display:grid;grid-template-columns:minmax(90px,130px) 1fr minmax(90px,auto);gap:8px 10px;align-items:center}
.rp-track{height:16px;background:#eef1f6;border-radius:0 4px 4px 0;overflow:hidden}
.rp-fill{display:block;height:100%;background:${CHART_BLUE};border-radius:0 4px 4px 0}
.rp-fill-done{background:${CHART_GREEN}}
.rp-scroll{overflow-x:auto}
.rp table{width:100%;border-collapse:collapse;font-size:13px}
.rp th{text-align:left;color:#666;font-size:12px;font-weight:600;padding:8px;border-bottom:1px solid #e2e5ea}
.rp td{padding:8px;border-bottom:1px solid #eef0f3;vertical-align:top}
.rp .rp-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.rp-inline{display:inline-block;height:10px;background:${CHART_BLUE};border-radius:0 3px 3px 0;margin-right:6px;vertical-align:middle}
.rp-meter{height:10px;width:120px;margin-bottom:2px}
.rp-late{color:#b42318}
.rp-stack{display:flex;gap:2px;height:100%;overflow:hidden;border-radius:0 4px 4px 0}
.rp-stack>span{flex-basis:0;min-width:2px}
.rp-total td{font-weight:600;border-top:2px solid #c9ced8}
.rp-good{color:#006300}
.rp-action button{border:1px solid #c9ced8;background:#fff;border-radius:6px;padding:2px 8px;font-size:12px;cursor:pointer}
.rp-sort{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:inherit}
.rp-chart svg{max-width:100%;height:auto}
.rp-legend{display:flex;flex-wrap:wrap;gap:16px;color:#666;font-size:12px;margin-bottom:8px}
.rp-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
.rp summary{cursor:pointer;color:#666;font-size:12px;margin-top:8px}
@media print{
  body>header,body>footer{display:none!important}
  main{padding-top:0!important;min-height:0!important}
  .rp-card,.rp-kpi,.rp tr{break-inside:avoid}
  .rp-chart .recharts-wrapper{width:100%!important;height:auto!important}
  .rp-chart .recharts-tooltip-wrapper,.rp summary,.rp-action{display:none!important}
}
`;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** @param bodyHtml HTML do React sinh ra (nội dung người dùng đã được escape sẵn). */
export function buildReportDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
body{margin:0 auto;max-width:1200px;padding:20px;background:#f5f6f8;font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}
.rp-chart .recharts-wrapper{width:100%!important;height:auto!important}
footer{text-align:center;color:#666;font-size:12px;margin-top:12px}
${REPORT_CSS}</style>
</head>
<body>
${bodyHtml}
<footer>Tạo bởi phân hệ Nhà tuyển dụng — tuvannghe.com</footer>
</body>
</html>`;
}

export type QuickRange = "month" | "quarter" | "year";

export function quickRange(kind: QuickRange, today: string): { from: string; to: string } {
  const d = parseDate(today)!;
  const month = kind === "month" ? d.getMonth() : kind === "quarter" ? Math.floor(d.getMonth() / 3) * 3 : 0;
  return { from: toIsoDate(new Date(d.getFullYear(), month, 1)), to: today };
}

/** Kỳ mặc định như bản HTML: từ đầu tháng cách đây hai tháng đến hôm nay. */
export function defaultRange(today: string): { from: string; to: string } {
  const d = parseDate(today)!;
  return { from: toIsoDate(new Date(d.getFullYear(), d.getMonth() - 2, 1)), to: today };
}

export const reportFileName = (today: string) => `BaoCaoTuyenDung_${today}.html`;
