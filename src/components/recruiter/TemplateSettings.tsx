"use client";

import { useState, type FormEvent } from "react";
import { ALL_STATUSES, CHANNELS } from "@/lib/recruiter/constants";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Channel, MessageTemplate, Status } from "@/lib/recruiter/types";
import { Button, Card, Field, inputClass, useToast } from "./ui";

type TemplateForm = Pick<MessageTemplate, "name" | "channel" | "subject" | "body" | "moveToStatus"> & { id?: string };

const EMPTY: TemplateForm = { name: "", channel: "Email", subject: "", body: "", moveToStatus: "" };

const VARIABLES =
  "{ho_ten} {ten_goi} {vi_tri} {phong_ban} {ngay_pv} {gio_pv} {dia_diem} {muc_luong} {han_phan_hoi} {ngay_nhan_viec} {nguoi_phu_trach} {cong_ty} {sdt_lien_he} {email_lien_he}";

/** Thêm / sửa / ẩn mẫu tin nhắn. */
export default function TemplateSettings({ templates }: { templates: MessageTemplate[] }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [form, setForm] = useState<TemplateForm>(EMPTY);
  const set = <K extends keyof TemplateForm>(key: K, value: TemplateForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    await store.upsert("templates", { ...form, name: form.name.trim() });
    setForm(EMPTY);
    toast("Đã lưu mẫu");
  }

  async function hide(t: MessageTemplate) {
    if (!confirm(`Ẩn mẫu "${t.name}"?`)) return;
    await store.softDelete("templates", t.id);
    if (form.id === t.id) setForm(EMPTY);
    toast("Đã ẩn mẫu");
  }

  return (
    <Card title="Mẫu tin nhắn">
      <div className="grid gap-4 xl:grid-cols-2">
        <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-900">{t.name}</div>
                <div className="text-xs text-slate-500">
                  {t.channel}
                  {t.moveToStatus && ` · khi gửi chuyển sang "${t.moveToStatus}"`}
                </div>
              </div>
              <Button size="sm" onClick={() => setForm({ id: t.id, name: t.name, channel: t.channel, subject: t.subject, body: t.body, moveToStatus: t.moveToStatus })}>
                Sửa
              </Button>
              <Button size="sm" variant="danger" onClick={() => hide(t)}>Ẩn</Button>
            </li>
          ))}
          {!templates.length && <li className="py-2 text-sm text-slate-500">Chưa có mẫu nào.</li>}
        </ul>

        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tên mẫu *">
              <input required className={inputClass} value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Kênh">
              <select className={inputClass} value={form.channel} onChange={(e) => set("channel", e.target.value as Channel)}>
                {CHANNELS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Khi gửi, chuyển sang">
              <select className={inputClass} value={form.moveToStatus} onChange={(e) => set("moveToStatus", e.target.value as Status | "")}>
                <option value="">(không đổi)</option>
                {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          {form.channel === "Email" && (
            <Field label="Tiêu đề email">
              <input className={inputClass} value={form.subject} onChange={(e) => set("subject", e.target.value)} />
            </Field>
          )}
          <Field label="Nội dung">
            <textarea rows={9} className={inputClass} value={form.body} onChange={(e) => set("body", e.target.value)} />
          </Field>
          <p className="break-words text-xs text-slate-500">Biến dùng được: {VARIABLES}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Lưu mẫu</Button>
            <Button onClick={() => setForm(EMPTY)}>Làm mới biểu mẫu</Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
