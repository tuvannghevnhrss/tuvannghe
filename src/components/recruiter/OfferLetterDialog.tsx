"use client";

/** Xuất thư offer: xem trước (sửa được), tải Word (.docx) hoặc in / lưu PDF. Không lưu file; chỉ ghi nhật ký. */
import { useState } from "react";
import { toIsoDate } from "@/lib/recruiter/dates";
import { offerFileName, offerLetterPrintHtml, offerLetterToDocx, renderOfferLetter, isLogoDataUrl } from "@/lib/recruiter/offer";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, Dataset } from "@/lib/recruiter/types";
import Modal from "./Modal";
import { Button, Field, inputClass, useToast } from "./ui";
import { downloadFile } from "./useBackup";

const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export default function OfferLetterDialog({ candidate, data, onClose }: { candidate: Candidate; data: Dataset; onClose: () => void }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const job = data.jobs.find((j) => j.id === candidate.jobId);
  const letter = renderOfferLetter(candidate, job, data.settings, toIsoDate(new Date()));
  const [text, setText] = useState(letter.text);
  const [busy, setBusy] = useState(false);
  const logo = data.settings.logoDataUrl;

  async function record(how: string) {
    // ghi nhật ký (không lưu file); lỗi ghi không làm mất file vừa xuất
    await store.addActivity({ candidateId: candidate.id, type: "note", content: `Đã xuất thư offer (${how})` }).catch(() => {});
  }

  async function word() {
    setBusy(true);
    try {
      downloadFile(await offerLetterToDocx(text, logo), offerFileName(candidate, "docx"), DOCX_TYPE);
      await record("Word");
      toast("Đã tải thư offer (.docx)");
    } catch {
      toast("Không tạo được file Word. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function print() {
    const html = offerLetterPrintHtml(text, logo);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    if (!window.open(url, "_blank", "noopener")) return toast("Trình duyệt chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.");
    await record("In / PDF");
  }

  return (
    <Modal label="Xuất thư offer" onClose={onClose}>
      <h2 className="text-base font-semibold text-slate-900">Thư mời nhận việc — {candidate.fullName}</h2>
      <div className="mt-3 space-y-3">
        {!!letter.missing.length && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Còn thiếu / chưa điền được: {letter.missing.join(", ")}. Bổ sung trong hồ sơ hoặc sửa trực tiếp ở dưới.
          </p>
        )}
        <div className="rounded-lg border border-slate-300 bg-white p-4">
          {isLogoDataUrl(logo) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Logo công ty" className="mb-3 max-h-16 max-w-xs" />
          )}
          <Field label="Nội dung thư (sửa được trước khi xuất)">
            <textarea rows={18} className={`${inputClass} font-serif`} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={word} disabled={busy || !text.trim()}>Tải Word (.docx)</Button>
          <Button onClick={print} disabled={!text.trim()}>In / PDF</Button>
          <Button onClick={() => setText(letter.text)}>Điền lại theo hồ sơ</Button>
          <Button onClick={onClose}>Đóng</Button>
        </div>
        <p className="text-xs text-slate-500">In / PDF: trang in khổ A4; ở hộp thoại in chọn “Lưu dưới dạng PDF” để có file PDF. Công cụ không lưu thư; chỉ ghi “Đã xuất thư offer” vào lịch sử.</p>
      </div>
    </Modal>
  );
}
