/** Phiếu đánh giá phỏng vấn in được: trang HTML độc lập để đưa người phỏng vấn điền tay. */
import type { Candidate, Interview, Job, Settings } from "./types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmtDate = (d: string) => (d ? d.split("-").reverse().join("/") : "");

export function interviewSheetHtml(input: {
  candidate: Candidate;
  job?: Pick<Job, "title">;
  interview: Interview;
  criteria: string[];
  settings: Pick<Settings, "companyName">;
}): string {
  const { candidate: c, interview: i, criteria, settings } = input;
  const title = input.job?.title || c.jobTitle;
  const questions = c.interviewQuestions
    .split(/\r?\n/)
    .map((q) => q.replace(/^[-•*·\d.)\s]+/, "").trim())
    .filter(Boolean);
  const boxes = [1, 2, 3, 4, 5].map((n) => `<span class="box">${n}</span>`).join("");
  const rows = criteria.map((k) => `<tr><td>${esc(k)}</td><td class="score">${boxes}</td><td class="note"></td></tr>`).join("");

  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Phiếu đánh giá phỏng vấn — ${esc(c.fullName)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:14px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#111;margin:24px auto;max-width:800px;padding:0 16px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:20px 0 6px}
.meta{display:grid;grid-template-columns:140px 1fr;gap:2px 12px;margin:8px 0}.meta b{color:#555;font-weight:600}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:6px 8px;text-align:left;vertical-align:middle}
td.score{white-space:nowrap;width:210px}.box{display:inline-block;width:28px;height:28px;border:1px solid #444;text-align:center;line-height:28px;margin-right:4px;font-size:12px;color:#777}
td.note{width:30%;height:34px}.lines div{border-bottom:1px solid #888;height:28px}
.hint{color:#555;font-size:12px}button{padding:6px 14px;margin:8px 0}
@media print{button,.hint.screen{display:none}body{margin:0}}
</style></head><body>
<button onclick="window.print()">In phiếu</button> <span class="hint screen">hoặc bấm Ctrl+P</span>
<h1>Phiếu đánh giá phỏng vấn</h1>
<div class="hint">${esc(settings.companyName)}</div>
<div class="meta">
<b>Ứng viên</b><span>${esc(c.fullName)}</span>
<b>Vị trí</b><span>${esc(title)}</span>
<b>Vòng</b><span>${i.round} — ${esc(i.kind)}</span>
<b>Thời gian</b><span>${esc(fmtDate(i.date))} ${esc(i.time)}</span>
<b>Địa điểm</b><span>${esc(i.place)}</span>
<b>Người phỏng vấn</b><span>${esc(i.interviewers.join(", "))}</span>
</div>
<h2>Chấm điểm từng tiêu chí (khoanh 1–5: 1 = yếu, 5 = rất tốt)</h2>
<table><thead><tr><th>Tiêu chí</th><th>Điểm</th><th>Ghi chú</th></tr></thead><tbody>${rows}</tbody></table>
${questions.length ? `<h2>Câu hỏi gợi ý</h2><ol>${questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : ""}
<h2>Đánh giá chung (1–5): ${boxes}</h2>
<h2>Kết luận: ☐ Đạt &nbsp; ☐ Cân nhắc &nbsp; ☐ Không đạt</h2>
<h2>Nhận xét</h2><div class="lines"><div></div><div></div><div></div><div></div></div>
<p>Người phỏng vấn ký tên: ____________________ &nbsp; Ngày: ____ / ____ / ________</p>
</body></html>`;
}
