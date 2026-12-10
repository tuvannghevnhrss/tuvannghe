"use client";

/**
 * Soạn tin từ mẫu. Không gửi hộ: người dùng tự gửi qua email / Zalo của mình
 * rồi bấm "Đánh dấu đã gửi" để ghi vào lịch sử.
 */
import Link from "next/link";
import { useState } from "react";
import { ApiClientError, rewriteMessage } from "@/lib/recruiter/ai/client";
import { buildRewritePrompt } from "@/lib/recruiter/ai/prompts";
import { formatDate, formatWeekdayDate, toIsoDate } from "@/lib/recruiter/dates";
import { buildIcs, icsFileName } from "@/lib/recruiter/ics";
import { featuredInterview } from "@/lib/recruiter/interviews";
import { gmailUrl, MAILTO_MAX_LENGTH, mailtoUrl, missingFields, sentLogContent, zaloUrl } from "@/lib/recruiter/messaging";
import { maskReversible } from "@/lib/recruiter/pii";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import { buildMessageVars, fillTemplate } from "@/lib/recruiter/templates";
import type { Dataset } from "@/lib/recruiter/types";
import { useAiConfig } from "./AiConfigContext";
import { StatusBadge } from "./badges";
import { useOpenCandidate } from "./CandidateDrawer";
import { Button, Card, copyText, Field, inputClass, useToast } from "./ui";
import { downloadFile } from "./useBackup";

const LIST_LIMIT = 300;
const LOST_INFO = "Kết quả AI làm mất một số thông tin (các mã [TT…]), nên giữ nguyên nội dung cũ. Hãy thử lại.";

type Draft = { key: string; subject: string; body: string };

export default function MessageComposer({ data, initialCandidateId }: { data: Dataset; initialCandidateId: string }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const openCandidate = useOpenCandidate();
  const { config } = useAiConfig();

  const [search, setSearch] = useState("");
  const [candidateId, setCandidateId] = useState(initialCandidateId);
  const [templateId, setTemplateId] = useState("");
  // bản người dùng đã sửa; chỉ dùng khi còn đúng ứng viên + mẫu đó
  const [draft, setDraft] = useState<Draft | null>(null);
  const [moveChoice, setMoveChoice] = useState<{ key: string; value: boolean } | null>(null);
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<{ message: string; code: string } | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const candidate = data.candidates.find((c) => c.id === candidateId);
  const template = data.templates.find((t) => t.id === templateId);
  const key = `${candidate?.id ?? ""}|${template?.id ?? ""}`;

  const query = search.trim().toLowerCase();
  const options = data.candidates
    .filter((c) => c.id === candidateId || (c.status !== "Lưu pool" && (!query || `${c.fullName} ${c.phone} ${c.jobTitle}`.toLowerCase().includes(query))))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, LIST_LIMIT);

  const vars = candidate && buildMessageVars(candidate, data.jobs.find((j) => j.id === candidate.jobId), data.settings);
  const filled = {
    subject: template && vars ? fillTemplate(template.subject, vars) : "",
    body: template && vars ? fillTemplate(template.body, vars) : "",
  };
  const { subject, body } = draft?.key === key ? draft : filled;
  const edit = (change: Partial<Omit<Draft, "key">>) => setDraft({ key, subject, body, ...change });

  const isEmail = template?.channel !== "Zalo";
  const target = template?.moveToStatus ?? "";
  const move = moveChoice?.key === key ? moveChoice.value : !!target && candidate?.status !== target;
  const missing = missingFields(isEmail ? subject : "", body);

  const ready = () => {
    if (!candidate) toast("Chọn ứng viên");
    else if (!body.trim()) toast("Chưa có nội dung tin nhắn");
    else return candidate;
    return null;
  };

  async function copy(text: string, message = "Đã copy nội dung") {
    toast((await copyText(text)) ? message : "Trình duyệt không cho tự copy. Hãy chọn nội dung và copy tay.");
  }

  function openMail(kind: "mailto" | "gmail") {
    const c = ready();
    if (!c) return;
    if (!c.email) return toast("Ứng viên chưa có email");
    if (kind === "gmail") {
      window.open(gmailUrl(c.email, subject, body), "_blank", "noopener,noreferrer");
      return;
    }
    let url = mailtoUrl(c.email, subject, body);
    if (url.length > MAILTO_MAX_LENGTH) {
      void copy(body, "Tin dài: đã copy nội dung, hãy dán vào email vừa mở");
      url = mailtoUrl(c.email, subject, "");
    }
    window.location.assign(url);
  }

  function downloadInvite() {
    const c = ready();
    if (!c) return;
    const interview = featuredInterview(data.interviews.filter((i) => i.candidateId === c.id), toIsoDate(new Date()));
    if (!interview) return toast("Ứng viên chưa có vòng phỏng vấn. Thêm vòng trong hồ sơ trước.");
    const text = buildIcs({ interview, candidate: c, job: data.jobs.find((j) => j.id === c.jobId), settings: data.settings, audience: "candidate" });
    if (!text) return toast("Vòng phỏng vấn chưa có ngày");
    downloadFile(text, icsFileName(interview, "candidate"), "text/calendar;charset=utf-8");
    toast("Đã tải file mời họp. Hãy đính kèm vào email.");
  }

  function openZalo() {
    const c = ready();
    if (!c) return;
    const url = zaloUrl(c.phone);
    if (!url) return toast("Ứng viên chưa có SĐT");
    // copy trước khi cửa sổ mới lấy mất tiêu điểm
    void copy(body, "Đã copy nội dung, hãy dán vào khung chat Zalo");
    window.open(url, "_blank", "noopener,noreferrer");
  }

  /** Che SĐT, email, ngày… trước khi đưa cho AI (nếu đang bật), rồi trả lại đúng chỗ. */
  function protect(text: string) {
    return config.maskPII ? maskReversible(text) : { masked: text, restore: (answer: string): string | null => answer };
  }

  async function rewrite() {
    if (!body.trim()) return toast("Chưa có nội dung tin nhắn");
    const { masked, restore } = protect(body);
    if (config.mode !== "api") {
      setPaste("");
      void copy(buildRewritePrompt(masked), "Đã copy yêu cầu: dán vào AI chat rồi dán kết quả vào ô bên dưới");
      return;
    }
    setRewriting(true);
    setRewriteError(null);
    try {
      const restored = restore(await rewriteMessage(config, masked));
      if (restored === null) return toast(LOST_INFO);
      edit({ body: restored });
      toast("AI đã viết lại. Hãy đọc kỹ trước khi gửi.");
    } catch (err) {
      const known = err instanceof ApiClientError;
      setRewriteError({ message: `AI lỗi: ${known ? err.message : "không viết lại được"}`, code: known ? err.code : "" });
    } finally {
      setRewriting(false);
    }
  }

  function applyPasted() {
    const restored = protect(body).restore((paste ?? "").trim());
    if (restored === null) return toast(LOST_INFO);
    edit({ body: restored });
    setPaste(null);
  }

  async function markSent() {
    const c = ready();
    if (!c) return;
    setSending(true);
    try {
      await store.addActivity({ candidateId: c.id, type: "message", content: sentLogContent(template, body) });
      if (move && target) await store.upsert("candidates", { id: c.id, status: target }, { note: `Theo tin: ${template!.name}` });
      // giữ nguyên nội dung và không tự chuyển trạng thái lần nữa
      setDraft({ key, subject, body });
      toast(`Đã ghi nhận gửi tin cho ${c.fullName}`);
    } catch {
      toast("Không ghi được. Hãy thử lại.");
    } finally {
      setSending(false);
    }
  }

  const sentBefore = candidate ? data.activities.filter((a) => a.candidateId === candidate.id && a.type === "message" && !a.voided) : [];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title="Chọn ứng viên & mẫu tin">
        <div className="space-y-3">
          <Field label="Tìm ứng viên">
            <input type="search" className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Gõ tên / SĐT để lọc" />
          </Field>
          <Field label="Ứng viên">
            <select size={7} className={inputClass} value={candidateId} onChange={(e) => { setCandidateId(e.target.value); setPaste(null); }}>
              {options.map((c) => <option key={c.id} value={c.id}>{`${c.fullName} — ${c.jobTitle} — ${c.status}`}</option>)}
            </select>
          </Field>
          <Field label="Mẫu tin">
            <select className={inputClass} value={templateId} onChange={(e) => { setTemplateId(e.target.value); setPaste(null); }}>
              <option value="">— chọn mẫu (hoặc tự soạn) —</option>
              {data.templates.map((t) => <option key={t.id} value={t.id}>{`${t.name} (${t.channel})`}</option>)}
            </select>
          </Field>
          {candidate && (
            <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="text-slate-500">Trạng thái</dt>
              <dd><StatusBadge status={candidate.status} /></dd>
              <dt className="text-slate-500">SĐT / Email</dt>
              <dd className="break-words">{[candidate.phone, candidate.email].filter(Boolean).join(" · ") || "—"}</dd>
              <dt className="text-slate-500">Lịch PV</dt>
              <dd>{candidate.interviewDate ? `${formatWeekdayDate(candidate.interviewDate)} ${candidate.interviewTime}` : "—"}</dd>
              <dt className="text-slate-500">Offer</dt>
              <dd>{[candidate.offerSalary, candidate.offerDeadline && `hạn ${formatDate(candidate.offerDeadline)}`].filter(Boolean).join(" · ") || "—"}</dd>
              <dt className="text-slate-500">Đã gửi</dt>
              <dd>{sentBefore.length ? `${sentBefore.length} tin, gần nhất ${formatDate(sentBefore[sentBefore.length - 1].at)}` : "Chưa có"}</dd>
            </dl>
          )}
          {candidate && <Button size="sm" onClick={() => openCandidate(candidate.id)}>Mở hồ sơ để bổ sung lịch PV, offer</Button>}
        </div>
      </Card>

      <Card title="Nội dung (sửa được trước khi gửi)">
        <div className="space-y-3">
          {isEmail && (
            <Field label="Tiêu đề email">
              <input className={inputClass} value={subject} onChange={(e) => edit({ subject: e.target.value })} />
            </Field>
          )}
          <Field label="Nội dung">
            <textarea rows={13} className={inputClass} value={body} onChange={(e) => edit({ body: e.target.value })} />
          </Field>
          {!!missing.length && (
            <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Còn thiếu: {missing.join(", ")}. Bổ sung trong hồ sơ hoặc sửa trực tiếp ở trên.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => ready() && copy(body)}>Copy nội dung</Button>
            <Button onClick={() => openMail("mailto")}>Mở email</Button>
            <Button onClick={() => openMail("gmail")}>Mở Gmail web</Button>
            <Button onClick={openZalo}>Mở Zalo</Button>
            <Button onClick={downloadInvite}>Tải file mời họp (.ics) để đính kèm</Button>
            <Button onClick={rewrite} disabled={rewriting}>
              {rewriting ? "AI đang viết lại…" : config.mode === "api" ? "AI viết lại" : "AI viết lại (copy prompt)"}
            </Button>
            {draft?.key === key && template && <Button onClick={() => setDraft(null)}>Khôi phục theo mẫu</Button>}
          </div>

          {rewriteError && (
            <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <span className="min-w-0 flex-1">{rewriteError.message}</span>
              {rewriteError.code === "MODEL_NOT_FOUND" && (
                <Link href="/nhatuyendung/app/cai-dat#ai" className="rounded-lg border border-red-300 bg-white px-3 py-1 font-medium">
                  Chọn model khác
                </Link>
              )}
            </p>
          )}

          {paste !== null && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <Field label="Dán kết quả AI">
                <textarea rows={5} className={inputClass} value={paste} onChange={(e) => setPaste(e.target.value)} />
              </Field>
              <div className="flex gap-2">
                <Button onClick={applyPasted} disabled={!paste.trim()}>Dùng kết quả</Button>
                <Button onClick={() => setPaste(null)}>Đóng</Button>
              </div>
              {config.maskPII && <p className="text-xs text-slate-500">SĐT, email, ngày được thay bằng mã [TT…] trong yêu cầu và tự điền lại ở đây.</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={move} disabled={!target} onChange={(e) => setMoveChoice({ key, value: e.target.checked })} />
              Chuyển trạng thái sang <b>{target || "(không)"}</b>
            </label>
            <span className="flex-1" />
            <Button variant="primary" onClick={markSent} disabled={sending}>✓ Đánh dấu đã gửi</Button>
          </div>
          <p className="text-xs text-slate-500">
            Công cụ không tự gửi tin. Sau khi bạn gửi qua Zalo hoặc email, bấm “Đánh dấu đã gửi” để lưu vào lịch sử và báo cáo.
          </p>
        </div>
      </Card>
    </div>
  );
}
