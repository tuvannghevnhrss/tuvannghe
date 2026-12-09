"use client";

/**
 * Bảng Kanban: kéo thả thẻ để đổi trạng thái; dùng bàn phím thì chọn ở menu trên thẻ.
 * Thả vào cột kết thúc sẽ hỏi lý do trước khi ghi.
 */
import { DndContext, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useState, type FormEvent } from "react";
import { ALL_STATUSES, isTerminal } from "@/lib/recruiter/constants";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, Status } from "@/lib/recruiter/types";
import { GradeBadge } from "./badges";
import { useOpenCandidate } from "./CandidateDrawer";
import Modal from "./Modal";
import { Button, Field, inputClass, useToast } from "./ui";

const COLUMN_LIMIT = 50;

type Pending = { candidate: Candidate; status: Status };

export default function KanbanBoard({ candidates }: { candidates: Candidate[] }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  const sensors = useSensors(
    // kéo một đoạn mới tính là kéo, để bấm vào thẻ vẫn mở được hồ sơ
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  async function apply(candidate: Candidate, status: Status, note = "") {
    try {
      await store.upsert("candidates", { id: candidate.id, status }, { note });
      toast(`${candidate.fullName}: ${status}`);
    } catch {
      toast("Không đổi được trạng thái. Hãy thử lại.");
    }
  }

  function move(candidate: Candidate, status: Status) {
    if (status === candidate.status) return;
    if (isTerminal(status)) setPending({ candidate, status });
    else void apply(candidate, status);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const candidate = candidates.find((c) => c.id === active.id);
    if (candidate && over) move(candidate, over.id as Status);
  }

  return (
    <>
      <DndContext id="recruiter-kanban" sensors={sensors} onDragEnd={onDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-3">
          {ALL_STATUSES.map((status) => (
            <Column key={status} status={status} candidates={candidates.filter((c) => c.status === status)} onMove={move} />
          ))}
        </div>
      </DndContext>
      {pending && (
        <ReasonDialog
          pending={pending}
          onCancel={() => setPending(null)}
          onConfirm={(note) => {
            void apply(pending.candidate, pending.status, note);
            setPending(null);
          }}
        />
      )}
    </>
  );
}

function Column({ status, candidates, onMove }: { status: Status; candidates: Candidate[]; onMove: (c: Candidate, s: Status) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? candidates : candidates.slice(0, COLUMN_LIMIT);

  return (
    <section
      ref={setNodeRef}
      aria-label={status}
      className={`flex w-60 shrink-0 flex-col rounded-xl border p-2 ${
        isOver ? "border-blue-500 bg-blue-50" : isTerminal(status) ? "border-slate-200 bg-slate-100" : "border-slate-200 bg-slate-50"
      }`}
    >
      <h3 className="mb-2 flex justify-between text-sm font-semibold text-slate-800">
        {status} <span className="text-slate-500">{candidates.length}</span>
      </h3>
      <ul className="min-h-24 space-y-2">
        {shown.map((c) => <KanbanCard key={c.id} candidate={c} onMove={onMove} />)}
      </ul>
      {candidates.length > shown.length && (
        <button type="button" className="mt-2 text-xs text-slate-500 underline" onClick={() => setShowAll(true)}>
          Xem thêm {candidates.length - shown.length}
        </button>
      )}
    </section>
  );
}

function KanbanCard({ candidate, onMove }: { candidate: Candidate; onMove: (c: Candidate, s: Status) => void }) {
  const openCandidate = useOpenCandidate();
  const { setNodeRef, listeners, transform, isDragging } = useDraggable({ id: candidate.id });

  return (
    <li
      ref={setNodeRef}
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`cursor-grab rounded-lg border border-slate-200 bg-white p-2 ${isDragging ? "relative z-10 opacity-80 shadow-lg" : ""}`}
    >
      <button type="button" onClick={() => openCandidate(candidate.id)} className="block w-full text-left">
        <span className="block break-words text-sm font-medium text-slate-900">{candidate.fullName}</span>
        <span className="block truncate text-xs text-slate-500">{candidate.jobTitle}</span>
      </button>
      <div className="mt-1 flex items-center gap-2" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
        <GradeBadge grade={candidate.aiGrade} score={candidate.aiScore} />
        <select
          aria-label={`Đổi trạng thái của ${candidate.fullName}`}
          className="ml-auto min-w-0 max-w-32 rounded border border-slate-300 bg-white px-1 py-0.5 text-xs"
          value={candidate.status}
          onChange={(e) => onMove(candidate, e.target.value as Status)}
        >
          {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
    </li>
  );
}

function ReasonDialog({ pending, onCancel, onConfirm }: { pending: Pending; onCancel: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onConfirm(note.trim());
  };
  return (
    <Modal label="Lý do đổi trạng thái" onClose={onCancel}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-800">
          Chuyển <b>{pending.candidate.fullName}</b> sang <b>{pending.status}</b>
        </p>
        <Field label="Lý do (giúp báo cáo chính xác hơn)">
          <input autoFocus className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel}>Hủy</Button>
          <Button type="submit" variant="primary">Xác nhận</Button>
        </div>
      </form>
    </Modal>
  );
}
