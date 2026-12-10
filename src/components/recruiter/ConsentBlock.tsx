"use client";

/**
 * Đồng ý xử lý dữ liệu của một hồ sơ (tab "Dữ liệu cá nhân" của ngăn chi tiết), và nút xóa dữ liệu theo yêu cầu của ứng viên.
 * Các ô sửa được dùng chung bộ nhớ chỉnh sửa của ngăn chi tiết, lưu bằng nút "Lưu thay đổi" chung; hai nút hành động có hiệu lực ngay.
 */
import { useState } from "react";
import { CONSENT_STATUSES } from "@/lib/recruiter/constants";
import { toIsoDate } from "@/lib/recruiter/dates";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate } from "@/lib/recruiter/types";
import { DateInput } from "./DateInput";
import { AnonymizeConfirm } from "./PrivacySettings";
import { Button, Field, inputClass, useToast } from "./ui";

type ConsentField = "consentStatus" | "consentDate" | "consentNote";

export default function ConsentBlock({
  candidate,
  value,
  set,
  onSaved,
}: {
  candidate: Candidate;
  value: (key: ConsentField) => string;
  set: (key: ConsentField, v: string) => void;
  /** Báo cho ngăn chi tiết bỏ các trường vừa được lưu ngay khỏi phần "chưa lưu". */
  onSaved: (keys: ConsentField[]) => void;
}) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (candidate.anonymizedAt) {
    return (
      <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
        Hồ sơ này đã được ẩn danh hóa. Thông tin cá nhân đã bị xóa và không thể khôi phục.
      </p>
    );
  }

  async function markConsented() {
    setBusy(true);
    try {
      await store.upsert("candidates", { id: candidate.id, consentStatus: "Đã đồng ý", consentDate: toIsoDate(new Date()), consentNote: value("consentNote") });
      onSaved(["consentStatus", "consentDate", "consentNote"]);
      toast("Đã ghi nhận đồng ý xử lý dữ liệu");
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
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
      <h3 className="text-sm font-semibold text-slate-900">Đồng ý xử lý dữ liệu cá nhân</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Trạng thái">
          <select className={inputClass} value={value("consentStatus")} onChange={(e) => set("consentStatus", e.target.value)}>
            {CONSENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Ngày xác nhận"><DateInput value={value("consentDate")} onChange={(v) => set("consentDate", v)} /></Field>
        <Field label="Ghi chú (đồng ý qua đâu, ngày nào…)" className="sm:col-span-2">
          <input className={inputClass} value={value("consentNote")} onChange={(e) => set("consentNote", e.target.value)} placeholder="vd: Đồng ý qua email / Điều khoản trên TopCV" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={markConsented}>Đánh dấu đã đồng ý</Button>
        <span className="flex-1" />
        <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirming(true)}>Xóa dữ liệu theo yêu cầu của ứng viên</Button>
      </div>
      <p className="text-xs text-slate-500">Các ô trên được lưu bằng nút “Lưu thay đổi” ở cuối ngăn. “Đánh dấu đã đồng ý” và “Xóa dữ liệu…” có hiệu lực ngay.</p>
      {confirming && <AnonymizeConfirm busy={busy} onConfirm={erase} onCancel={() => setConfirming(false)} />}
    </div>
  );
}
