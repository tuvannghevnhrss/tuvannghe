"use client";

import { useState, type FormEvent } from "react";
import { RETENTION_OPTIONS } from "@/lib/recruiter/constants";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Settings } from "@/lib/recruiter/types";
import { Button, Card, Field, inputClass, useToast } from "./ui";

const toLines = (text: string) => [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];

/** Thông tin công ty, nguồn tuyển, nhân viên và "Tôi là". */
export default function CompanySettings({ settings }: { settings: Settings }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [form, setForm] = useState({
    companyName: settings.companyName,
    contactPhone: settings.contactPhone,
    contactEmail: settings.contactEmail,
    defaultPlace: settings.defaultPlace,
    sources: settings.sources.join("\n"),
    staff: settings.staff.join("\n"),
    currentUserName: settings.currentUserName,
    probationDays: String(settings.probationDays),
    retentionMonths: String(settings.retentionMonths),
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const shared = {
      companyName: form.companyName.trim(),
      contactPhone: form.contactPhone.trim(),
      contactEmail: form.contactEmail.trim(),
      defaultPlace: form.defaultPlace.trim(),
      sources: toLines(form.sources),
      staff: toLines(form.staff),
      probationDays: Math.max(0, Math.min(365, Math.trunc(Number(form.probationDays) || 0))),
      retentionMonths: Number(form.retentionMonths) || 12,
    };
    // chỉ ghi phần dùng chung khi thực sự đổi, để "Tôi là" không làm máy này đè cài đặt khi gộp
    const changed = Object.entries(shared).some(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(settings[key as keyof Settings]),
    );
    const currentUserName = form.currentUserName.trim();
    await store.saveSettings(changed ? { ...shared, currentUserName } : { currentUserName });
    toast("Đã lưu thiết lập");
  }

  const staffOptions = toLines(form.staff);

  return (
    <Card title="Thông tin chung">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên công ty">
            <input className={inputClass} value={form.companyName} onChange={(e) => set("companyName", e.target.value)} />
          </Field>
          <Field label="SĐT liên hệ tuyển dụng">
            <input type="tel" className={inputClass} value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
          </Field>
          <Field label="Email tuyển dụng">
            <input type="email" className={inputClass} value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
          </Field>
          <Field label="Địa điểm phỏng vấn mặc định">
            <input className={inputClass} value={form.defaultPlace} onChange={(e) => set("defaultPlace", e.target.value)} />
          </Field>
          <Field label="Nguồn tuyển (mỗi dòng 1 nguồn)">
            <textarea rows={8} className={inputClass} value={form.sources} onChange={(e) => set("sources", e.target.value)} />
          </Field>
          <Field label="Nhân viên tuyển dụng (mỗi dòng 1 người)">
            <textarea rows={8} className={inputClass} value={form.staff} onChange={(e) => set("staff", e.target.value)} />
          </Field>
          <Field label="Số ngày thử việc mặc định">
            <input type="number" min={0} max={365} className={inputClass} value={form.probationDays} onChange={(e) => set("probationDays", e.target.value)} />
          </Field>
          <Field label="Thời hạn lưu hồ sơ ứng viên">
            <select className={inputClass} value={form.retentionMonths} onChange={(e) => set("retentionMonths", e.target.value)}>
              {[...new Set([...RETENTION_OPTIONS, settings.retentionMonths])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} tháng kể từ lần hoạt động cuối</option>)}
            </select>
          </Field>
          <Field label="Tôi là (ghi vào lịch sử thao tác trên máy này)">
            <input list="staff-options" className={inputClass} value={form.currentUserName} onChange={(e) => set("currentUserName", e.target.value)} />
            <datalist id="staff-options">
              {staffOptions.map((name) => <option key={name} value={name} />)}
            </datalist>
          </Field>
        </div>
        <Button type="submit" variant="primary">Lưu thiết lập</Button>
      </form>
    </Card>
  );
}
