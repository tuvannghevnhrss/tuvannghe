"use client";

/**
 * Soạn tin cho cả nhóm: mỗi người một tin đã điền riêng. Không gửi hộ — người dùng tự gửi qua Zalo / email
 * rồi bấm "Đánh dấu đã gửi" để ghi vào lịch sử.
 */
import { useState } from "react";
import { bccList, buildGroupMessages, hasPersonalVars } from "@/lib/recruiter/bulk";
import { gmailUrl, MAILTO_MAX_LENGTH, mailtoUrl, sentLogContent, zaloUrl } from "@/lib/recruiter/messaging";
import type { Candidate, Dataset } from "@/lib/recruiter/types";
import Modal from "./Modal";
import { Button, copyText, Field, inputClass, useToast } from "./ui";
import { useBulk } from "./useBulk";

export default function GroupMessageDialog({ chosen, data, onClose }: { chosen: Candidate[]; data: Dataset; onClose: () => void }) {
  const toast = useToast();
  const bulk = useBulk();
  const [templateId, setTemplateId] = useState("");
  const [move, setMove] = useState(true);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const template = data.templates.find((t) => t.id === templateId);
  const messages = template ? buildGroupMessages(chosen, template, data.jobs, data.settings) : [];
  const target = template?.moveToStatus ?? "";
  const isEmail = template?.channel !== "Zalo";
  const shared = !!template && !hasPersonalVars(template);
  const withEmail = chosen.filter((c) => c.email.trim());

  async function copy(text: string, message: string) {
    toast((await copyText(text)) ? message : "Trình duyệt không cho tự copy. Hãy chọn nội dung và copy tay.");
  }

  function openMail(c: Candidate, subject: string, body: string) {
    if (!c.email) return toast("Ứng viên chưa có email");
    let url = mailtoUrl(c.email, subject, body);
    if (url.length > MAILTO_MAX_LENGTH) {
      void copy(body, "Tin dài: đã copy nội dung, hãy dán vào email vừa mở");
      url = mailtoUrl(c.email, subject, "");
    }
    window.location.assign(url);
  }

  function openGmail(c: Candidate, subject: string, body: string) {
    if (!c.email) return toast("Ứng viên chưa có email");
    window.open(gmailUrl(c.email, subject, body), "_blank", "noopener,noreferrer");
  }

  function openZalo(c: Candidate, body: string) {
    const url = zaloUrl(c.phone);
    if (!url) return toast("Ứng viên chưa có SĐT");
    void copy(body, "Đã copy nội dung, hãy dán vào khung chat Zalo");
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function markSent(list: typeof messages) {
    if (!template || !list.length) return;
    const change = {
      messages: Object.fromEntries(list.map((m) => [m.candidate.id, sentLogContent(template, m.body)])),
      ...(move && target ? { status: target as Candidate["status"], note: `Theo tin: ${template.name}` } : {}),
    };
    const count = await bulk(list.map((m) => m.candidate.id), change, "Đã ghi nhận gửi tin cho");
    if (count) setSent((s) => new Set([...s, ...list.map((m) => m.candidate.id)]));
  }

  return (
    <Modal label="Soạn tin cho nhóm" onClose={onClose}>
      <h2 className="text-base font-semibold text-slate-900">Soạn tin cho {chosen.length} người</h2>
      <div className="mt-3 space-y-3">
        <Field label="Mẫu tin">
          <select className={inputClass} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            <option value="">— chọn mẫu —</option>
            {data.templates.map((t) => <option key={t.id} value={t.id}>{`${t.name} (${t.channel})`}</option>)}
          </select>
        </Field>

        {template && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {isEmail && (
                <Button disabled={!withEmail.length} onClick={() => copy(bccList(chosen), `Đã copy ${withEmail.length} email (dán vào ô BCC)`)}>
                  Copy danh sách email (BCC)
                </Button>
              )}
              <Button disabled={!shared} title={shared ? "" : "Mẫu có thông tin riêng từng người (tên, lịch…), hãy dùng tin của từng người bên dưới"}
                onClick={() => copy(messages[0].body, "Đã copy nội dung chung")}>
                Copy nội dung chung
              </Button>
              <Button variant="primary" onClick={() => markSent(messages.filter((m) => !sent.has(m.candidate.id)))}
                disabled={messages.every((m) => sent.has(m.candidate.id))}>
                ✓ Đánh dấu đã gửi tất cả
              </Button>
            </div>
            {isEmail && withEmail.length < chosen.length && (
              <p className="text-xs text-amber-800">{chosen.length - withEmail.length} người chưa có email, không có trong danh sách BCC.</p>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={move} disabled={!target} onChange={(e) => setMove(e.target.checked)} />
              Chuyển trạng thái cả nhóm sang <b>{target || "(không)"}</b> khi đánh dấu đã gửi
            </label>

            <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
              {messages.map((m) => (
                <li key={m.candidate.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="min-w-0 flex-1 text-sm text-slate-900">
                      {m.candidate.fullName}
                      {sent.has(m.candidate.id) && <span className="ml-2 text-xs font-normal text-emerald-700">✓ đã ghi nhận</span>}
                    </b>
                    <Button size="sm" onClick={() => copy(m.body, `Đã copy tin cho ${m.candidate.fullName}`)}>Copy</Button>
                    {isEmail ? (
                      <>
                        <Button size="sm" onClick={() => openMail(m.candidate, m.subject, m.body)}>Mở email</Button>
                        <Button size="sm" onClick={() => openGmail(m.candidate, m.subject, m.body)}>Gmail</Button>
                      </>
                    ) : (
                      <Button size="sm" onClick={() => openZalo(m.candidate, m.body)}>Mở Zalo</Button>
                    )}
                    <Button size="sm" disabled={sent.has(m.candidate.id)} onClick={() => markSent([m])}>Đã gửi</Button>
                  </div>
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-slate-500">Xem nội dung</summary>
                    <pre className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{m.body}</pre>
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="text-xs text-slate-500">Công cụ không tự gửi tin. Sau khi bạn gửi, bấm “Đã gửi” để lưu vào lịch sử và báo cáo.</p>
        <Button onClick={onClose}>Đóng</Button>
      </div>
    </Modal>
  );
}
