"use client";

/** Cài đặt → Chi phí tuyển dụng: nhập theo tháng × nguồn (có thể gắn một vị trí), xem tổng theo tháng. */
import { useState } from "react";
import { allocateCosts, formatMonth, parseMonth } from "@/lib/recruiter/costs";
import { toIsoDate } from "@/lib/recruiter/dates";
import { formatMoney } from "@/lib/recruiter/salary";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Dataset } from "@/lib/recruiter/types";
import { Button, Card, Field, inputClass, useToast } from "./ui";

const currentMonth = () => formatMonth(toIsoDate(new Date()).slice(0, 7));

export default function CostSettings({ data }: { data: Dataset }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [source, setSource] = useState("");
  const [jobId, setJobId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const sources = data.settings.sources;
  const chosenSource = source || sources[0] || "";
  const costs = data.sourceCosts.filter((c) => !c.hidden).sort((a, b) => b.month.localeCompare(a.month) || a.source.localeCompare(b.source, "vi"));
  const months = [...new Set(costs.map((c) => c.month))];
  const unallocated = allocateCosts(costs, data.candidates).unallocated;

  async function add() {
    const key = parseMonth(month);
    const value = Number(amount.replace(/[^\d]/g, ""));
    if (!key) return toast("Nhập tháng dạng MM/YYYY, ví dụ 12/2026");
    if (!chosenSource) return toast("Chọn nguồn (thêm nguồn ở Thông tin chung)");
    if (!value) return toast("Nhập số tiền (VND)");
    setBusy(true);
    try {
      await store.upsert("sourceCosts", { month: key, source: chosenSource, jobId, amount: value, note: note.trim() });
      setAmount("");
      setNote("");
      toast("Đã thêm khoản chi");
    } catch {
      toast("Không lưu được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Chi phí tuyển dụng">
      <p className="mb-3 text-sm text-slate-600">
        Nhập tiền đã chi cho từng nguồn theo tháng (đăng tin, gói tìm CV, headhunter…). Báo cáo chia đều khoản này cho các CV cùng nguồn nhận trong tháng đó,
        rồi tính chi phí trên mỗi CV, mỗi người nhận việc và mỗi người qua thử việc. Nguồn chưa nhập khoản nào sẽ hiện “—”, không phải 0 đồng.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Tháng (MM/YYYY)"><input className={inputClass} value={month} onChange={(e) => setMonth(e.target.value)} placeholder="12/2026" /></Field>
        <Field label="Nguồn">
          <select className={inputClass} value={chosenSource} onChange={(e) => setSource(e.target.value)}>
            {sources.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Vị trí (tùy chọn)">
          <select className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="">Chung cho mọi vị trí</option>
            {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </Field>
        <Field label="Số tiền (VND)"><input inputMode="numeric" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="5.000.000" /></Field>
        <Field label="Ghi chú"><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <Button className="mt-3" variant="primary" onClick={add} disabled={busy}>Thêm khoản chi</Button>

      {!!unallocated.length && (
        <p role="alert" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {unallocated.length} khoản chi chưa có CV nào cùng nguồn (và vị trí) nhận trong tháng đó, nên chưa được tính vào báo cáo.
        </p>
      )}

      {costs.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="p-2">Tháng</th><th className="p-2">Nguồn</th><th className="p-2">Vị trí</th>
                <th className="p-2 text-right">Số tiền</th><th className="p-2">Ghi chú</th><th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const list = costs.filter((c) => c.month === m);
                return [
                  ...list.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="p-2">{formatMonth(c.month)}</td>
                      <td className="p-2">{c.source}</td>
                      <td className="p-2">{data.jobs.find((j) => j.id === c.jobId)?.title ?? (c.jobId ? "(vị trí đã xóa)" : "Chung")}</td>
                      <td className="p-2 text-right">{formatMoney(c.amount)}</td>
                      <td className="p-2 text-xs text-slate-500">{c.note}</td>
                      <td className="p-2">
                        <Button size="sm" variant="danger" onClick={() => confirm("Xóa khoản chi này?") && void store.softDelete("sourceCosts", c.id)}>Xóa</Button>
                      </td>
                    </tr>
                  )),
                  <tr key={`${m}-total`} className="border-b border-slate-200 bg-slate-50 font-medium">
                    <td className="p-2" colSpan={3}>Tổng tháng {formatMonth(m)}</td>
                    <td className="p-2 text-right">{formatMoney(list.reduce((sum, c) => sum + c.amount, 0))}</td>
                    <td colSpan={2} />
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">Chưa nhập khoản chi nào.</p>
      )}
    </Card>
  );
}
