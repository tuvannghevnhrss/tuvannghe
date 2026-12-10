"use client";

/** Khối "Phỏng vấn" trong ngăn chi tiết: các vòng, lịch, phiếu đánh giá, phiếu in, lời mời .ics. */
import { useState } from "react";
import { INTERVIEW_KINDS, INTERVIEW_STATUSES, RECOMMENDATIONS } from "@/lib/recruiter/constants";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import { buildIcs, googleCalendarUrl, icsFileName, type IcsAudience } from "@/lib/recruiter/ics";
import { interviewSheetHtml } from "@/lib/recruiter/interviewSheet";
import { averageScore, criteriaFor, DEFAULT_DURATION_MIN, isLive } from "@/lib/recruiter/interviews";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, Dataset, Interview, InterviewScore } from "@/lib/recruiter/types";
import { DateInput, TimeInput } from "./DateInput";
import { Button, Field, inputClass, useToast } from "./ui";
import { downloadFile } from "./useBackup";

const STATUS_CLASS: Record<Interview["status"], string> = {
  "Đã hẹn": "bg-blue-100 text-blue-800",
  "Đã PV": "bg-emerald-100 text-emerald-800",
  "Ứng viên không đến": "bg-amber-100 text-amber-900",
  "Hủy": "bg-slate-200 text-slate-600",
};

type Form = {
  id?: string;
  round: number;
  kind: Interview["kind"];
  date: string;
  time: string;
  durationMin: number;
  place: string;
  interviewers: string;
  status: Interview["status"];
  scores: InterviewScore[];
  overall: number | null;
  recommendation: Interview["recommendation"];
  comment: string;
};

const ratings = [1, 2, 3, 4, 5];
const asRating = (v: string) => (v ? Number(v) : null);

export default function InterviewBlock({ candidate, data }: { candidate: Candidate; data: Dataset }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const job = data.jobs.find((j) => j.id === candidate.jobId);
  const criteria = criteriaFor(job);
  const list = data.interviews.filter((i) => i.candidateId === candidate.id && !i.hidden).sort((a, b) => a.round - b.round);
  const staff = [...new Set([...data.settings.staff, data.settings.currentUserName].filter(Boolean))];
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  function blank(): Form {
    return {
      round: Math.max(0, ...list.map((i) => i.round)) + 1,
      kind: list.length ? "Chuyên môn" : "HR",
      date: "",
      time: "",
      durationMin: DEFAULT_DURATION_MIN,
      place: data.settings.defaultPlace,
      interviewers: "",
      status: "Đã hẹn",
      scores: criteria.map((criterion) => ({ criterion, score: null, note: "" })),
      overall: null,
      recommendation: "",
      comment: "",
    };
  }

  function editForm(i: Interview): Form {
    // tiêu chí hiện tại + tiêu chí đã chấm trước đó (không mất điểm khi danh sách tiêu chí đổi)
    const known = new Map(i.scores.map((s) => [s.criterion, s]));
    const merged = [...criteria.map((c) => known.get(c) ?? { criterion: c, score: null, note: "" }), ...i.scores.filter((s) => !criteria.includes(s.criterion))];
    return { ...i, interviewers: i.interviewers.join(", "), scores: merged };
  }

  async function save() {
    if (!form || busy) return;
    if (!form.date) return toast("Chọn ngày phỏng vấn");
    setBusy(true);
    try {
      const wasNew = !form.id;
      const saved = await store.upsert("interviews", {
        id: form.id,
        candidateId: candidate.id,
        round: form.round,
        kind: form.kind,
        date: form.date,
        time: form.time,
        durationMin: form.durationMin,
        place: form.place.trim(),
        interviewers: form.interviewers.split(/[,;]/).map((n) => n.trim()).filter(Boolean),
        status: form.status,
        scores: form.scores.filter((s) => s.score != null || s.note.trim()),
        overall: form.overall,
        recommendation: form.recommendation,
        comment: form.comment.trim(),
      });
      setForm(null);
      // gợi ý (không tự đổi) trạng thái hồ sơ
      if (wasNew && ["Mới", "Đạt sàng lọc", "Đã liên hệ"].includes(candidate.status) && saved.status === "Đã hẹn") {
        toast("Đã thêm vòng phỏng vấn", { label: "Chuyển sang Hẹn PV", onClick: () => void store.upsert("candidates", { id: candidate.id, status: "Hẹn PV" }) });
      } else if (saved.status === "Đã PV" && saved.recommendation && ["Mới", "Đạt sàng lọc", "Đã liên hệ", "Hẹn PV"].includes(candidate.status)) {
        toast("Đã hoàn tất vòng phỏng vấn", { label: "Chuyển sang Đã PV", onClick: () => void store.upsert("candidates", { id: candidate.id, status: "Đã PV" }) });
      } else toast("Đã lưu vòng phỏng vấn");
    } catch {
      toast("Không lưu được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function hide(i: Interview) {
    if (!confirm(`Xóa vòng ${i.round}? Lịch sử vẫn ghi lại các thay đổi trước đó.`)) return;
    await store.softDelete("interviews", i.id).catch(() => toast("Không xóa được"));
  }

  function print(i: Interview) {
    const html = interviewSheetHtml({ candidate, job, interview: i, criteria: criteriaFor(job), settings: data.settings });
    window.open(URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })), "_blank", "noopener");
  }

  function ics(i: Interview, audience: IcsAudience) {
    const text = buildIcs({ interview: i, candidate, job, settings: data.settings, audience });
    if (!text) return toast("Vòng này chưa có ngày");
    downloadFile(text, icsFileName(i, audience), "text/calendar;charset=utf-8");
  }

  function google(i: Interview) {
    const url = googleCalendarUrl({ interview: i, candidate, job, settings: data.settings, audience: "interviewer" });
    if (!url) return toast("Vòng này chưa có ngày");
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const today = toIsoDate(new Date());

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Phỏng vấn</h3>
        <span className="flex-1" />
        {!form && <Button size="sm" onClick={() => setForm(blank())}>+ Thêm vòng</Button>}
      </div>

      {!list.length && !form && <p className="text-sm text-slate-500">Chưa có vòng phỏng vấn nào.</p>}

      <ul className="space-y-2">
        {list.map((i) => {
          const avg = averageScore(i);
          return (
            <li key={i.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b className="text-slate-900">Vòng {i.round} · {i.kind}</b>
                <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_CLASS[i.status]}`}>{i.status}</span>
                <span className="text-slate-600">{formatDate(i.date)} {i.time}</span>
                {i.status === "Đã hẹn" && i.date < today && <span className="text-xs text-amber-800">đã qua, chưa ghi kết quả</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {[i.place, i.interviewers.join(", "), `${i.durationMin} phút`].filter(Boolean).join(" · ")}
              </p>
              {(avg != null || i.recommendation || i.overall) && (
                <p className="mt-1 text-xs text-slate-700">
                  {avg != null && <>Điểm TB tiêu chí: <b>{avg}</b> · </>}
                  {i.overall && <>Chung: <b>{i.overall}/5</b> · </>}
                  {i.recommendation && <>Kết luận: <b>{i.recommendation}</b></>}
                </p>
              )}
              {i.comment && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">{i.comment}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setForm(editForm(i))}>Sửa / chấm điểm</Button>
                <Button size="sm" onClick={() => print(i)}>In phiếu đánh giá</Button>
                {isLive(i) && (
                  <>
                    <Button size="sm" onClick={() => ics(i, "candidate")}>Lời mời (.ics) cho ứng viên</Button>
                    <Button size="sm" onClick={() => ics(i, "interviewer")}>Lời mời (.ics) cho người PV</Button>
                    <Button size="sm" onClick={() => google(i)} title="Chỉ gồm vị trí, vòng, tên ứng viên, địa điểm. Chi tiết ứng viên (liên hệ, CV, câu hỏi) có trong file .ics.">Thêm vào Google Calendar</Button>
                  </>
                )}
                {i.status === "Hủy" && <Button size="sm" onClick={() => ics(i, "candidate")}>Thư hủy (.ics)</Button>}
                <Button size="sm" variant="danger" onClick={() => hide(i)}>Xóa</Button>
              </div>
            </li>
          );
        })}
      </ul>

      {list.some(isLive) && (
        <p className="text-xs text-slate-500">
          Link Google Calendar chỉ gồm vị trí, vòng, tên ứng viên và địa điểm. Chi tiết ứng viên (liên hệ, CV, câu hỏi gợi ý) có trong file .ics dành cho người phỏng vấn.
        </p>
      )}

      {form && (
        <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
          <h4 className="text-sm font-semibold text-slate-900">{form.id ? `Sửa vòng ${form.round}` : "Thêm vòng phỏng vấn"}</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Vòng"><input type="number" min={1} className={inputClass} value={form.round} onChange={(e) => set("round", Math.max(1, Number(e.target.value) || 1))} /></Field>
            <Field label="Loại vòng">
              <select className={inputClass} value={form.kind} onChange={(e) => set("kind", e.target.value as Form["kind"])}>
                {INTERVIEW_KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="Ngày phỏng vấn"><DateInput value={form.date} onChange={(v) => set("date", v)} /></Field>
            <Field label="Giờ phỏng vấn"><TimeInput value={form.time} onChange={(v) => set("time", v)} /></Field>
            <Field label="Thời lượng (phút)"><input type="number" min={5} step={5} className={inputClass} value={form.durationMin} onChange={(e) => set("durationMin", Number(e.target.value) || DEFAULT_DURATION_MIN)} /></Field>
            <Field label="Địa điểm hoặc link họp online"><input className={inputClass} value={form.place} onChange={(e) => set("place", e.target.value)} /></Field>
            <Field label="Người PV (cách nhau bởi dấu phẩy)">
              <input className={inputClass} list="iv-staff" value={form.interviewers} onChange={(e) => set("interviewers", e.target.value)} />
              <datalist id="iv-staff">{staff.map((s) => <option key={s} value={s} />)}</datalist>
            </Field>
            <Field label="Trạng thái vòng">
              <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value as Form["status"])}>
                {INTERVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>

          <details open={form.status === "Đã PV"} className="rounded-lg border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-800">Phiếu đánh giá (nhập sau khi phỏng vấn)</summary>
            <div className="mt-3 space-y-2">
              {form.scores.map((s, idx) => (
                <div key={s.criterion} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)]">
                  <span className="self-center text-sm text-slate-800">{s.criterion}</span>
                  <select aria-label={`Điểm: ${s.criterion}`} className={inputClass} value={s.score ?? ""}
                    onChange={(e) => set("scores", form.scores.map((x, j) => (j === idx ? { ...x, score: asRating(e.target.value) } : x)))}>
                    <option value="">—</option>
                    {ratings.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <input aria-label={`Ghi chú: ${s.criterion}`} className={inputClass} placeholder="Ghi chú" value={s.note}
                    onChange={(e) => set("scores", form.scores.map((x, j) => (j === idx ? { ...x, note: e.target.value } : x)))} />
                </div>
              ))}
              <p className="text-xs text-slate-500">
                Điểm trung bình các tiêu chí: <b>{averageScore({ scores: form.scores }) ?? "—"}</b> · Tiêu chí lấy từ yêu cầu bắt buộc của vị trí; sửa ở trang Vị trí tuyển.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Đánh giá chung (1–5)">
                  <select className={inputClass} value={form.overall ?? ""} onChange={(e) => set("overall", asRating(e.target.value))}>
                    <option value="">—</option>
                    {ratings.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </Field>
                <Field label="Kết luận">
                  <select className={inputClass} value={form.recommendation} onChange={(e) => set("recommendation", e.target.value as Form["recommendation"])}>
                    <option value="">—</option>
                    {RECOMMENDATIONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Nhận xét"><textarea rows={3} className={inputClass} value={form.comment} onChange={(e) => set("comment", e.target.value)} /></Field>
            </div>
          </details>

          <div className="flex gap-2">
            <Button variant="primary" onClick={save} disabled={busy}>Lưu vòng</Button>
            <Button onClick={() => setForm(null)}>Hủy</Button>
          </div>
        </div>
      )}
    </div>
  );
}
