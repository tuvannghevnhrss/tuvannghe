"use client";

/** Thanh hành động nổi khi chọn nhiều ứng viên: đổi trạng thái, phân công, ẩn, soạn tin nhóm, xuất Excel. */
import { useState } from "react";
import { ALL_STATUSES, isTerminal } from "@/lib/recruiter/constants";
import { toIsoDate } from "@/lib/recruiter/dates";
import { candidatesToXlsx } from "@/lib/recruiter/excel";
import type { BulkChange } from "@/lib/recruiter/store/RecruiterStore";
import type { Candidate, Dataset, Status } from "@/lib/recruiter/types";
import GroupMessageDialog from "./GroupMessageDialog";
import Modal from "./Modal";
import { Button, Field, inputClass } from "./ui";
import { useBulk } from "./useBulk";
import { downloadFile } from "./useBackup";

type Panel = "" | "status" | "owner" | "message";

export default function BulkActions({ chosen, data, onClear }: { chosen: Candidate[]; data: Dataset; onClear: () => void }) {
  const bulk = useBulk();
  const [panel, setPanel] = useState<Panel>("");
  const [status, setStatus] = useState<Status>("Đã liên hệ");
  const [note, setNote] = useState("");
  const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = chosen.map((c) => c.id);
  const owners = [...new Set([...data.settings.staff, data.settings.currentUserName, ...data.candidates.map((c) => c.owner)].filter(Boolean))];
  const needsReason = isTerminal(status);

  if (!chosen.length) return null;

  const close = () => {
    setPanel("");
    setNote("");
  };

  async function run(change: BulkChange) {
    setBusy(true);
    const count = await bulk(ids, change);
    setBusy(false);
    if (count) {
      close();
      onClear();
    }
  }

  async function exportSelected() {
    const buffer = await candidatesToXlsx(chosen);
    downloadFile(buffer, `ung-vien-chon-${toIsoDate(new Date())}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  return (
    <>
      <div role="toolbar" aria-label="Thao tác với ứng viên đã chọn"
        className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[95vw] flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 shadow-lg print:hidden">
        <b className="text-sm text-slate-900">Đã chọn {chosen.length}</b>
        <Button size="sm" onClick={() => setPanel("status")}>Đổi trạng thái</Button>
        <Button size="sm" onClick={() => { setOwner(owners[0] ?? ""); setPanel("owner"); }}>Phân công</Button>
        <Button size="sm" onClick={() => setPanel("message")}>Soạn tin nhóm</Button>
        <Button size="sm" onClick={exportSelected}>Xuất Excel</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => {
          if (confirm(`Ẩn ${chosen.length} hồ sơ đã chọn? Hồ sơ bị ẩn khỏi danh sách và báo cáo (có thể hoàn tác ngay sau đó).`)) void run({ hidden: true });
        }}>Ẩn hồ sơ</Button>
        <Button size="sm" onClick={onClear}>Bỏ chọn</Button>
      </div>

      {panel === "status" && (
        <Modal label="Đổi trạng thái hàng loạt" onClose={close}>
          <h2 className="text-base font-semibold text-slate-900">Đổi trạng thái cho {chosen.length} hồ sơ</h2>
          <div className="mt-3 space-y-3">
            <Field label="Trạng thái mới">
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label={needsReason ? "Lý do (bắt buộc)" : "Ghi chú chung (tùy chọn)"}>
              <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button variant="primary" disabled={busy || (needsReason && !note.trim())} onClick={() => run({ status, note: note.trim() })}>Áp dụng</Button>
              <Button onClick={close}>Hủy</Button>
            </div>
          </div>
        </Modal>
      )}

      {panel === "owner" && (
        <Modal label="Phân công hàng loạt" onClose={close}>
          <h2 className="text-base font-semibold text-slate-900">Phân công {chosen.length} hồ sơ</h2>
          <div className="mt-3 space-y-3">
            <Field label="Người phụ trách">
              <input className={inputClass} list="bulk-owners" value={owner} onChange={(e) => setOwner(e.target.value)} />
              <datalist id="bulk-owners">{owners.map((o) => <option key={o} value={o} />)}</datalist>
            </Field>
            <div className="flex gap-2">
              <Button variant="primary" disabled={busy || !owner.trim()} onClick={() => run({ owner: owner.trim() })}>Áp dụng</Button>
              <Button onClick={close}>Hủy</Button>
            </div>
          </div>
        </Modal>
      )}

      {panel === "message" && <GroupMessageDialog chosen={chosen} data={data} onClose={close} />}
    </>
  );
}
