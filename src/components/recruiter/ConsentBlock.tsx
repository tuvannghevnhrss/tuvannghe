"use client";

/** Đồng ý xử lý dữ liệu của một hồ sơ, và nút xóa dữ liệu theo yêu cầu của ứng viên. */
import { useState } from "react";
import { CONSENT_STATUSES } from "@/lib/recruiter/constants";
import { toIsoDate } from "@/lib/recruiter/dates";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, ConsentStatus } from "@/lib/recruiter/types";
import { DateInput } from "./DateInput";
import { AnonymizeConfirm } from "./PrivacySettings";
import { Button, Field, inputClass, useToast } from "./ui";

export default function ConsentBlock({ candidate }: { candidate: Candidate }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [status, setStatus] = useState<ConsentStatus>(candidate.consentStatus);
  const [date, setDate] = useState(candidate.consentDate);
  const [note, setNote] = useState(candidate.consentNote);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (candidate.anonymizedAt) {
    return (
      <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
        Hồ sơ này đã được ẩn danh hóa. Thông tin cá nhân đã bị xóa và không thể khôi phục.
      </p>
    );
  }

  const dirty = status !== candidate.consentStatus || date !== candidate.consentDate || note !== candidate.consentNote;

  async function save(next: { consentStatus: ConsentStatus; consentDate: string; consentNote: string }) {
    setBusy(true);
    try {
      await store.upsert("candidates", { id: candidate.id, ...next });
      toast("Đã lưu thông tin đồng ý xử lý dữ liệu");
    } catch {
      toast("Không lưu được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function erase() {
    setBusy(true);
    try {
      const n = await store.anonymizePerson(candidate.personKey, "requested");
      toast(`Đã ẩn danh hóa ${n} hồ sơ của người này. Hãy tải bản sao lưu mới.`);
      setConfirming(false);
    } catch {
      toast("Không ẩn danh hóa được. Dữ liệu không bị thay đổi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <h3 className="text-xs font-semibold text-slate-600">Đồng ý xử lý dữ liệu cá nhân</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Trạng thái">
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as ConsentStatus)}>
            {CONSENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Ngày xác nhận"><DateInput value={date} onChange={setDate} /></Field>
        <Field label="Ghi chú (đồng ý qua đâu, ngày nào…)" className="sm:col-span-2">
          <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd: Đồng ý qua email / Điều khoản trên TopCV" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" disabled={busy || !dirty} onClick={() => save({ consentStatus: status, consentDate: date, consentNote: note })}>Lưu</Button>
        <Button size="sm" disabled={busy} onClick={() => save({ consentStatus: "Đã đồng ý", consentDate: toIsoDate(new Date()), consentNote: note })}>Đánh dấu đã đồng ý</Button>
        <span className="flex-1" />
        <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirming(true)}>Xóa dữ liệu theo yêu cầu của ứng viên</Button>
      </div>
      {confirming && <AnonymizeConfirm busy={busy} onConfirm={erase} onCancel={() => setConfirming(false)} />}
    </div>
  );
}
