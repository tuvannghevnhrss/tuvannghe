"use client";

/** Cài đặt → Mẫu thư offer: nội dung có biến, người ký, logo công ty. */
import { useState, type ChangeEvent } from "react";
import { DEFAULT_OFFER_LETTER, isLogoDataUrl, LOGO_MAX_BYTES, LOGO_TYPES, OFFER_TEMPLATE_MAX_CHARS, OFFER_VARIABLES } from "@/lib/recruiter/offer";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Settings } from "@/lib/recruiter/types";
import { Button, Card, Field, inputClass, useToast } from "./ui";

export default function OfferSettings({ settings }: { settings: Settings }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [template, setTemplate] = useState(settings.offerLetterTemplate || DEFAULT_OFFER_LETTER);
  const [signerName, setSignerName] = useState(settings.signerName);
  const [signerTitle, setSignerTitle] = useState(settings.signerTitle);
  const [error, setError] = useState("");

  async function save() {
    try {
      await store.saveSettings({
        // giống mẫu mặc định thì lưu trống để sau này tự theo mẫu mặc định mới
        offerLetterTemplate: template.trim() === DEFAULT_OFFER_LETTER ? "" : template,
        signerName: signerName.trim(),
        signerTitle: signerTitle.trim(),
      });
      toast("Đã lưu mẫu thư offer");
    } catch {
      toast("Không lưu được. Hãy thử lại.");
    }
  }

  async function chooseLogo(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError("");
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return setError("Logo phải là ảnh PNG hoặc JPEG.");
    if (file.size > LOGO_MAX_BYTES) return setError(`Logo lớn hơn ${LOGO_MAX_BYTES / 1024} KB. Hãy thu nhỏ ảnh rồi chọn lại.`);
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }).catch(() => "");
    if (!isLogoDataUrl(url)) return setError("Không đọc được ảnh. Hãy chọn file PNG hoặc JPEG khác.");
    await store.saveSettings({ logoDataUrl: url });
    toast("Đã lưu logo");
  }

  return (
    <Card title="Mẫu thư offer">
      <div className="space-y-3 text-sm text-slate-700">
        <p>
          Thư được điền từ hồ sơ ứng viên khi bấm “Xuất thư offer” (hồ sơ ở bước Gửi offer / Nhận offer). Biến dùng được:{" "}
          {OFFER_VARIABLES.map((v) => <code key={v} className="mr-1 rounded bg-slate-100 px-1">{`{${v}}`}</code>)}
        </p>
        <Field label="Nội dung thư">
          <textarea rows={16} maxLength={OFFER_TEMPLATE_MAX_CHARS} className={`${inputClass} font-mono text-xs`} value={template} onChange={(e) => setTemplate(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Người ký"><input className={inputClass} value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="vd: Nguyễn Văn A" /></Field>
          <Field label="Chức vụ người ký"><input className={inputClass} value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} placeholder="vd: Giám đốc nhân sự" /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={save}>Lưu mẫu thư</Button>
          <Button onClick={() => setTemplate(DEFAULT_OFFER_LETTER)}>Khôi phục mẫu mặc định</Button>
        </div>

        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-slate-900">Logo công ty</h3>
          {isLogoDataUrl(settings.logoDataUrl) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoDataUrl} alt="Logo công ty" className="max-h-16 max-w-xs" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium focus-within:ring-2 focus-within:ring-blue-300 hover:border-blue-600 hover:text-blue-700">
              Chọn logo (PNG / JPEG, tối đa {LOGO_MAX_BYTES / 1024} KB)
              <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={chooseLogo} />
            </label>
            {settings.logoDataUrl && <Button variant="danger" onClick={() => void store.saveSettings({ logoDataUrl: "" })}>Xóa logo</Button>}
          </div>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <p className="text-xs text-slate-500">Logo chỉ lưu trong trình duyệt này, không nằm trong file sao lưu Excel; máy khác cần chọn lại.</p>
        </div>
      </div>
    </Card>
  );
}
