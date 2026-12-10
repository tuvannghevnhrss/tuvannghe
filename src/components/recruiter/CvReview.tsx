"use client";

/** Chi tiết một CV trong hàng chờ: xem nội dung, chạy AI, duyệt và lưu. */
import Link from "next/link";
import { useState } from "react";
import { AiResultError } from "@/lib/recruiter/ai/parseResult";
import { buildAnalyzePrompt } from "@/lib/recruiter/ai/prompts";
import { AI_LIMITS } from "@/lib/recruiter/ai/providers";
import { findDuplicates, SCREENING_DECISIONS, toCandidateFields, type ReviewForm } from "@/lib/recruiter/analysis";
import { AI_GRADES } from "@/lib/recruiter/constants";
import { formatDate, toTimestamp } from "@/lib/recruiter/dates";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Dataset } from "@/lib/recruiter/types";
import { useAiConfig } from "./AiConfigContext";
import { GRADE_CLASS } from "./badges";
import { useOpenCandidate } from "./CandidateDrawer";
import { textForAi, useCvQueue, type QueueItem } from "./cvQueue";
import { Button, Card, copyText, Field, inputClass, useToast } from "./ui";

const MATCH_CLASS: Record<string, string> = { Có: GRADE_CLASS.A, Không: GRADE_CLASS.C };

export default function CvReview({ item, data }: { item: QueueItem; data: Dataset }) {
  const queue = useCvQueue();
  const store = useRecruiterStore();
  const toast = useToast();
  const { config } = useAiConfig();
  const openCandidate = useOpenCandidate();
  const [parseError, setParseError] = useState("");
  const [saving, setSaving] = useState(false);
  const [manualPrompt, setManualPrompt] = useState("");

  const job = data.jobs.find((j) => j.id === item.jobId);
  const apiMode = config.mode === "api";
  const { result, form } = item;

  async function copyPrompt() {
    if (!item.text.trim()) return toast("Chưa có nội dung CV");
    if (!job) return toast("Vị trí của CV này đã bị xóa");
    const prompt = buildAnalyzePrompt(job, textForAi(item, config));
    if (await copyText(prompt)) {
      setManualPrompt("");
      toast("Đã copy prompt");
    } else setManualPrompt(prompt); // trình duyệt chặn clipboard: cho copy tay
  }

  function readPasted() {
    setParseError("");
    try {
      queue.readPasted(item.id);
    } catch (err) {
      setParseError(err instanceof AiResultError ? err.message : "Không đọc được kết quả.");
    }
  }

  async function save() {
    if (!form || !result || saving) return;
    if (!form.fullName.trim()) return toast("Nhập họ tên ứng viên");
    setSaving(true);
    try {
      const saved = await store.upsert(
        "candidates",
        {
          ...(item.candidateId ? { id: item.candidateId } : {}),
          ...toCandidateFields(form, result),
          jobId: item.jobId,
          source: item.source,
          owner: item.owner,
          receivedDate: item.receivedDate,
          cvFileName: item.fileName,
        },
        item.personKey && !item.candidateId ? { createdContent: "Tạo từ kho ứng viên" } : undefined,
      );
      // giữ nội dung chữ của CV để chấm lại cho vị trí khác; lỗi ở bước này không làm mất hồ sơ vừa lưu
      if (data.settings.saveCvText && item.text.trim()) {
        await store.cvTexts.put({ personKey: saved.personKey, text: item.text, fileName: item.fileName, savedAt: toTimestamp(new Date()) }).catch(() => {});
      }
      const hasNext = queue.markSaved(item.id, saved.id);
      toast(`Đã lưu ${saved.fullName}${hasNext ? " — chuyển sang CV tiếp theo" : ""}`);
    } catch {
      toast("Không lưu được hồ sơ. Hãy thử lại.");
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof ReviewForm>(key: K, value: ReviewForm[K]) => queue.setForm(item.id, { [key]: value });
  const duplicates = form && item.status !== "saved" ? findDuplicates(data.candidates, form.phone, form.email).filter((c) => c.id !== item.candidateId) : [];

  const input = (key: "fullName" | "phone" | "email" | "cvLink" | "reason" | "expectedSalary", label: string) => (
    <Field label={label}>
      <input className={inputClass} value={form![key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const area = (key: "strengths" | "toClarify" | "interviewQuestions" | "hrNote", label: string) => (
    <Field label={label}>
      <textarea rows={5} className={inputClass} value={form![key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-2">
        <h2 className="min-w-0 flex-1 break-all text-base font-semibold text-slate-900">{item.fileName}</h2>
        <Button size="sm" onClick={() => queue.remove(item.id)}>Bỏ khỏi hàng chờ</Button>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Vị trí: <b>{job?.title ?? "?"}</b> · Nguồn: {item.source || "—"} · Phụ trách: {item.owner || "—"} · Nhận CV: {formatDate(item.receivedDate)}
      </p>

      {item.error && (
        <p role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <span className="min-w-0 flex-1">{item.error}</span>
          {item.errorCode === "MODEL_NOT_FOUND" && (
            <Link href="/nhatuyendung/app/cai-dat#ai" className="rounded-lg border border-red-300 bg-white px-3 py-1 font-medium">
              Chọn model khác
            </Link>
          )}
        </p>
      )}

      {item.status === "reading" ? (
        <p className="mt-3 text-sm text-slate-500">Đang đọc file…</p>
      ) : (
        <details className="mt-3" open={!item.text}>
          <summary className="cursor-pointer text-sm text-slate-700">
            Nội dung CV đã đọc ({item.text.length.toLocaleString("vi-VN")} ký tự) — bấm để xem/sửa
          </summary>
          <textarea aria-label="Nội dung CV" rows={9} maxLength={AI_LIMITS.cvTextMaxChars} className={`${inputClass} mt-2`}
            value={item.text} onChange={(e) => queue.setText(item.id, e.target.value)} disabled={item.status === "saved"} />
        </details>
      )}
      {item.text.length > AI_LIMITS.promptCvChars && (
        <p className="mt-1 text-xs text-amber-800">CV dài: AI chỉ đọc 15.000 ký tự đầu.</p>
      )}

      {item.status === "saved" ? (
        <p className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Đã lưu vào danh sách ứng viên.
          <Button size="sm" onClick={() => openCandidate(item.savedId)}>Mở hồ sơ</Button>
        </p>
      ) : item.status !== "reading" && (
        <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <h3 className="text-sm font-semibold text-slate-900">Bước 1 — Phân tích bằng AI</h3>
          <div className="flex flex-wrap items-center gap-2">
            {apiMode && (
              <Button variant="primary" disabled={item.status === "analyzing" || !item.text.trim()}
                onClick={() => queue.analyze(item.id, config, job)}>
                {item.status === "analyzing" ? "Đang phân tích…" : result ? "Phân tích lại" : "Phân tích CV này"}
              </Button>
            )}
            <Button variant={apiMode ? "secondary" : "primary"} onClick={copyPrompt}>
              {apiMode ? "hoặc copy prompt" : "1) Copy prompt"}
            </Button>
            {!apiMode && <span className="text-xs text-slate-500">→ dán vào ChatGPT / Gemini / Claude → copy toàn bộ câu trả lời → dán xuống dưới</span>}
          </div>
          {manualPrompt && (
            <Field label="Trình duyệt không cho tự copy — chọn hết ô này rồi copy">
              <textarea readOnly rows={4} className={inputClass} value={manualPrompt} onFocus={(e) => e.target.select()} />
            </Field>
          )}
          <Field label={apiMode ? "Hoặc dán kết quả AI" : "2) Dán kết quả AI"}>
            <textarea rows={3} className={inputClass} placeholder='{"ho_ten": ...}' value={item.paste}
              onChange={(e) => queue.setPaste(item.id, e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={readPasted} disabled={!item.paste.trim()}>Đọc kết quả</Button>
            <span className="text-xs text-slate-500">
              {config.maskPII ? "Đang che SĐT/email/CCCD/ngày sinh khi gửi AI." : "Đang TẮT che thông tin cá nhân."}
            </span>
          </div>
          {parseError && <p role="alert" className="text-sm text-red-700">{parseError}</p>}
        </div>
      )}

      {result && form && item.status !== "saved" && (
        <div className="mt-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Bước 2 — Duyệt kết quả &amp; lưu</h3>
          {!!duplicates.length && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              ⚠ Có thể trùng ứng viên đã có:{" "}
              {duplicates.map((c) => (
                <button key={c.id} type="button" onClick={() => openCandidate(c.id)} className="mr-3 underline">
                  {c.fullName} ({c.jobTitle}, {c.status}, nhận {formatDate(c.receivedDate)})
                </button>
              ))}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-3xl font-semibold text-slate-900">
              {result.diem_phu_hop}<span className="text-xs text-slate-500">/100</span>
            </div>
            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${GRADE_CLASS[result.xep_loai]}`}>
              {result.xep_loai}
            </span>
            <p className="min-w-[12rem] flex-1 text-sm text-slate-700">{result.tom_tat}</p>
          </div>
          <p className="text-xs text-slate-500">AI chỉ gợi ý, có thể sai. Hãy đối chiếu với CV trước khi quyết định.</p>

          {!!result.danh_gia_yeu_cau.length && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="p-2">Yêu cầu</th><th className="p-2">Đáp ứng</th><th className="p-2">Bằng chứng</th>
                  </tr>
                </thead>
                <tbody>
                  {result.danh_gia_yeu_cau.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100 align-top">
                      <td className="p-2">{row.yeu_cau}</td>
                      <td className="p-2">
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${MATCH_CLASS[row.dap_ung] ?? GRADE_CLASS.B}`}>{row.dap_ung}</span>
                      </td>
                      <td className="p-2 text-xs text-slate-600">{row.bang_chung}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {input("fullName", "Họ tên *")}
            {input("phone", "SĐT")}
            {input("email", "Email")}
            <Field label="Điểm AI">
              <input type="number" min={0} max={100} className={inputClass} value={form.aiScore} onChange={(e) => set("aiScore", e.target.value)} />
            </Field>
            <Field label="Xếp loại">
              <select className={inputClass} value={form.aiGrade} onChange={(e) => set("aiGrade", e.target.value as ReviewForm["aiGrade"])}>
                {AI_GRADES.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Field>
            {input("cvLink", "Link CV (OneDrive, tùy chọn)")}
            {input("expectedSalary", "Lương mong muốn (nếu CV ghi rõ)")}
          </div>
          <div className="grid gap-3 xl:grid-cols-3">
            {area("strengths", "Điểm mạnh")}
            {area("toClarify", "Cần làm rõ")}
            {area("interviewQuestions", "Câu hỏi phỏng vấn gợi ý")}
          </div>
          {area("hrNote", "Nhận xét của HR")}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Quyết định sàng lọc (điền sẵn theo gợi ý AI)">
              <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value as ReviewForm["status"])}>
                {SCREENING_DECISIONS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            {(form.status === "Loại" || form.status === "Lưu pool") && (
              <div className="min-w-[14rem] flex-1">{input("reason", "Lý do loại / lưu pool")}</div>
            )}
            <Button variant="primary" onClick={save} disabled={saving || item.status === "analyzing"}>
              Lưu vào danh sách ứng viên
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
