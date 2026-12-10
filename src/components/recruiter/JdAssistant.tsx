"use client";

/** "Soạn JD bằng AI": nhập vài dòng → AI soạn (API hoặc copy-dán) → xem trước → "Dùng nội dung này" điền vào form. */
import { useState } from "react";
import { ApiClientError, generateJd } from "@/lib/recruiter/ai/client";
import { AiResultError, parseJdResult } from "@/lib/recruiter/ai/parseResult";
import { buildJdPrompt, type JdInput } from "@/lib/recruiter/ai/prompts";
import { AI_LIMITS } from "@/lib/recruiter/ai/providers";
import { discriminationWarnings, jdToFormFields, type JdFormFields } from "@/lib/recruiter/jd";
import type { JdResult } from "@/lib/recruiter/schema";
import { useAiConfig } from "./AiConfigContext";
import { Button, Card, copyText, Field, inputClass, useToast } from "./ui";

const EMPTY: JdInput = { title: "", department: "", level: "", brief: "", location: "", salary: "" };

export default function JdAssistant({ onUse, onClose }: { onUse: (fields: JdFormFields) => void; onClose: () => void }) {
  const { config } = useAiConfig();
  const toast = useToast();
  const [input, setInput] = useState<JdInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paste, setPaste] = useState<string | null>(null);
  const [result, setResult] = useState<JdResult | null>(null);
  const set = (key: keyof JdInput, value: string) => setInput((i) => ({ ...i, [key]: value }));
  const api = config.mode === "api";

  // cảnh báo kiểm tra tại máy (không phụ thuộc AI) + cảnh báo AI; bỏ trùng
  const warnings = result ? [...new Set([...discriminationWarnings(input.brief), ...result.warnings])] : [];

  function ready() {
    if (!input.title.trim()) {
      toast("Nhập tên vị trí");
      return false;
    }
    return true;
  }

  async function generate() {
    if (!ready() || busy) return;
    setBusy(true);
    setError("");
    try {
      setResult(await generateJd(config, input));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không soạn được JD. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function copyPrompt() {
    if (!ready()) return;
    if (await copyText(buildJdPrompt(input))) toast("Đã copy yêu cầu: dán vào AI chat rồi dán kết quả vào ô bên dưới");
    else toast("Trình duyệt không cho tự copy.");
    setPaste((p) => p ?? "");
  }

  function readPasted() {
    setError("");
    try {
      setResult(parseJdResult(paste ?? ""));
    } catch (err) {
      setError(err instanceof AiResultError ? err.message : "Không đọc được kết quả.");
    }
  }

  const list = (items: string[]) => (items.length ? <ul className="list-disc pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-slate-400">—</p>);

  return (
    <Card title="Soạn JD bằng AI">
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Nhập vài dòng mô tả; AI soạn bản nháp để bạn xem và sửa. {api ? "Đang dùng API key của bạn." : "Chế độ miễn phí: copy yêu cầu sang ChatGPT / Gemini / Claude rồi dán kết quả lại."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Tên vị trí *"><input className={inputClass} value={input.title} onChange={(e) => set("title", e.target.value)} /></Field>
          <Field label="Phòng ban"><input className={inputClass} value={input.department} onChange={(e) => set("department", e.target.value)} /></Field>
          <Field label="Cấp bậc"><input className={inputClass} value={input.level} onChange={(e) => set("level", e.target.value)} placeholder="vd: nhân viên, trưởng nhóm" /></Field>
          <Field label="Địa điểm làm việc"><input className={inputClass} value={input.location} onChange={(e) => set("location", e.target.value)} /></Field>
          <Field label="Mức lương (tùy chọn)"><input className={inputClass} value={input.salary} onChange={(e) => set("salary", e.target.value)} placeholder="vd: 12-18 triệu" /></Field>
        </div>
        <Field label="Mô tả ngắn (vài dòng: làm gì, cần người thế nào)">
          <textarea rows={4} maxLength={AI_LIMITS.jdBriefMaxChars} className={inputClass} value={input.brief} onChange={(e) => set("brief", e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {api ? (
            <Button variant="primary" onClick={generate} disabled={busy}>{busy ? "AI đang soạn…" : "Soạn JD"}</Button>
          ) : (
            <Button variant="primary" onClick={copyPrompt}>1) Copy yêu cầu cho AI</Button>
          )}
          {api && <Button onClick={copyPrompt}>hoặc copy yêu cầu (dán thủ công)</Button>}
          <Button onClick={onClose}>Đóng</Button>
        </div>

        {paste !== null && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <Field label="2) Dán kết quả AI">
              <textarea rows={5} className={inputClass} value={paste} onChange={(e) => setPaste(e.target.value)} />
            </Field>
            <Button onClick={readPasted} disabled={!paste.trim()}>Đọc kết quả</Button>
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {result && (
          <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-sm text-slate-800">
            {!!warnings.length && (
              <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-800">
                <b>Cảnh báo — yêu cầu có thể phân biệt đối xử:</b>
                <ul className="mt-1 list-disc pl-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            )}
            <h3 className="text-base font-semibold text-slate-900">{result.title}</h3>
            <p>{result.summary}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div><b>Trách nhiệm</b>{list(result.responsibilities)}</div>
              <div><b>Quyền lợi</b>{list(result.benefits)}</div>
              <div><b className="text-red-800">BẮT BUỘC</b>{list(result.requirements_required)}</div>
              <div><b>ƯU TIÊN</b>{list(result.requirements_preferred)}</div>
              <div className="md:col-span-2"><b>Tiêu chí phỏng vấn</b>{list(result.interview_criteria)}</div>
            </div>
            <p className="text-xs text-slate-500">AI chỉ soạn bản nháp: hãy đọc kỹ và sửa trước khi dùng.</p>
            <Button variant="primary" onClick={() => onUse(jdToFormFields(result, input.department))}>Dùng nội dung này</Button>
          </div>
        )}
      </div>
    </Card>
  );
}
