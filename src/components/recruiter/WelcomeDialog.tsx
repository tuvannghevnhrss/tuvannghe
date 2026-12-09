"use client";

/** Màn hình chào lần đầu: không đóng được bằng click ra ngoài hay phím Esc. */
import { useState } from "react";
import { withStaffMember } from "@/lib/recruiter/onboarding";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Settings } from "@/lib/recruiter/types";
import { useAiConfig } from "./AiConfigContext";
import { useFileLink } from "./FileLinkContext";
import Modal from "./Modal";
import { Button, Field, inputClass } from "./ui";

type Protection = "file" | "backup";

export default function WelcomeDialog({ settings, onDone }: { settings: Settings; onDone: () => void }) {
  const store = useRecruiterStore();
  const fileLink = useFileLink();
  const { config, update } = useAiConfig();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(settings.currentUserName);
  const [company, setCompany] = useState(settings.companyName);
  const [protection, setProtection] = useState<Protection>(fileLink.supported ? "file" : "backup");
  const [mode, setMode] = useState(config.mode);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function finish(chosenMode = mode) {
    setSaving(true);
    setFailed(false);
    try {
      const me = name.trim();
      await store.saveSettings({
        companyName: company.trim(),
        currentUserName: me,
        // người dùng là một nhân viên tuyển dụng: có tên trong danh sách "Phụ trách"
        staff: withStaffMember(settings.staff, me),
      });
      update({ mode: chosenMode });
      onDone();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  const radio = (value: string, current: string, set: (v: never) => void, title: string, text: string) => (
    <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${current === value ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}>
      <input type="radio" className="mt-1" checked={current === value} onChange={() => set(value as never)} />
      <span>
        <b className="block text-slate-900">{title}</b>
        <span className="text-slate-600">{text}</span>
      </span>
    </label>
  );

  return (
    // onClose rỗng: phải đi hết các bước (bước 2 và 3 có thể bỏ qua)
    <Modal label="Chào mừng" onClose={() => {}}>
      <p className="mb-1 text-xs font-medium text-slate-500">Bước {step + 1}/3</p>

      {step === 0 && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setStep(1);
          }}
        >
          <h2 className="text-lg font-semibold text-slate-900">Chào mừng đến với Nhà tuyển dụng</h2>
          <p className="text-sm text-slate-600">Hãy cho chúng tôi biết bạn là ai để ghi vào lịch sử thao tác trên hồ sơ ứng viên.</p>
          <Field label="Tôi là (bắt buộc)">
            <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Nguyễn Văn An" />
          </Field>
          <Field label="Tên công ty">
            <input className={inputClass} value={company} onChange={(e) => setCompany(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!name.trim()}>Tiếp tục</Button>
          </div>
        </form>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Dữ liệu nằm trên máy này</h2>
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Dữ liệu ứng viên nằm trong trình duyệt của <b>máy này</b>, không lưu trên máy chủ. Xóa dữ liệu trình duyệt mà chưa sao lưu là mất.
            Hãy chọn cách bảo vệ:
          </p>
          {fileLink.supported &&
            radio("file", protection, setProtection, "Liên kết file Excel (khuyên dùng, Chrome/Edge)", "Tự lưu vào một file .xlsx bạn chọn (ví dụ trong OneDrive) sau mỗi thay đổi.")}
          {radio("backup", protection, setProtection, "Tôi sẽ tải bản sao lưu định kỳ", "Dùng nút “Sao lưu Excel” ở thanh trên; ứng dụng sẽ nhắc khi quá 7 ngày hoặc có nhiều thay đổi.")}
          {protection === "file" && fileLink.supported && (
            <div className="space-y-2 text-sm">
              {fileLink.status === "off" ? (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => fileLink.link("create")}>Tạo file mới</Button>
                  <Button onClick={() => fileLink.link("open")}>Chọn file có sẵn</Button>
                </div>
              ) : (
                <p className="text-emerald-700">Đã liên kết: <b>{fileLink.fileName}</b></p>
              )}
              {fileLink.status === "off" && <p className="text-xs text-slate-500">Chưa chọn file cũng được, bạn làm sau ở Cài đặt → Dữ liệu.</p>}
              {fileLink.error && <p role="alert" className="text-red-700">{fileLink.error}</p>}
            </div>
          )}
          <div className="flex justify-between">
            <Button onClick={() => setStep(0)}>Quay lại</Button>
            <Button variant="primary" onClick={() => setStep(2)}>Tiếp tục</Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Chấm CV bằng AI</h2>
          {radio("copy", mode, setMode, "Miễn phí: copy – dán", "Copy prompt, dán vào ChatGPT, Gemini hoặc Claude bản web rồi dán kết quả lại.")}
          {radio("api", mode, setMode, "Tự động bằng API key", "Nhập API key của bạn ở Cài đặt → AI (nhà cung cấp tính phí theo lượt, vài chục đồng mỗi CV).")}
          <p className="text-xs text-slate-500">Bạn đổi lại được bất cứ lúc nào trong Cài đặt → AI.</p>
          {failed && <p role="alert" className="text-sm text-red-700">Không lưu được. Hãy thử lại.</p>}
          <div className="flex justify-between">
            <Button onClick={() => setStep(1)}>Quay lại</Button>
            <span className="flex gap-2">
              <Button onClick={() => finish(config.mode)} disabled={saving}>Bỏ qua</Button>
              <Button variant="primary" onClick={() => finish()} disabled={saving}>Hoàn tất</Button>
            </span>
          </div>
        </div>
      )}
    </Modal>
  );
}
