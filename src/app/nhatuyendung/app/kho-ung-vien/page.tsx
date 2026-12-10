"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useOpenCandidate } from "@/components/recruiter/CandidateDrawer";
import { useCvQueue } from "@/components/recruiter/cvQueue";
import { DateInput } from "@/components/recruiter/DateInput";
import Modal from "@/components/recruiter/Modal";
import { StatusBadge } from "@/components/recruiter/badges";
import { Button, Card, Field, inputClass, useToast } from "@/components/recruiter/ui";
import { ALL_STATUSES } from "@/lib/recruiter/constants";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import {
  applicationDraft,
  POOL_PAGE_SIZE,
  buildPeople,
  DEFAULT_PEOPLE_FILTER,
  filterPeople,
  POOL_SOURCE,
  type PeopleFilter,
  type Person,
} from "@/lib/recruiter/people";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Job, Status } from "@/lib/recruiter/types";

const POOL_VALUE = "pool";

function ApplyDialog({ person, jobs, owner, hasCv, onClose }: { person: Person; jobs: Job[]; owner: string; hasCv: boolean; onClose: () => void }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const queue = useCvQueue();
  const router = useRouter();
  const openCandidate = useOpenCandidate();
  const open = jobs.filter((j) => j.status === "Đang tuyển");
  const [jobId, setJobId] = useState(open[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const job = jobs.find((j) => j.id === jobId);
  const existing = person.applications.find((c) => c.jobId === jobId);
  const today = toIsoDate(new Date());

  async function create() {
    if (!job || busy) return;
    setBusy(true);
    try {
      const saved = await store.upsert("candidates", applicationDraft(person, job, owner, today), { createdContent: "Tạo từ kho ứng viên" });
      toast(`Đã tạo hồ sơ ứng tuyển ${job.title} cho ${person.name}`);
      onClose();
      openCandidate(saved.id);
    } catch {
      toast("Không tạo được hồ sơ. Hãy thử lại.");
      setBusy(false);
    }
  }

  async function score() {
    if (!job || busy) return;
    setBusy(true);
    const stored = await store.cvTexts.get(person.key).catch(() => undefined);
    if (!stored) {
      toast("Không còn nội dung CV đã lưu của người này");
      return setBusy(false);
    }
    queue.addStored({ jobId: job.id, source: POOL_SOURCE, owner, receivedDate: today }, { fileName: stored.fileName, text: stored.text, personKey: person.key });
    onClose();
    router.push("/nhatuyendung/app/phan-tich-cv");
  }

  return (
    <Modal label={`Ứng tuyển vị trí mới — ${person.name}`} onClose={onClose}>
      <h2 className="text-base font-semibold text-slate-900">Ứng tuyển vị trí mới — {person.name}</h2>
      {open.length ? (
        <div className="mt-3 space-y-3">
          <Field label="Vị trí đang tuyển">
            <select className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)}>
              {open.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </Field>
          {existing && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Người này đã có hồ sơ cho vị trí này (nhận {formatDate(existing.receivedDate)}, {existing.status}). Vẫn có thể tạo hồ sơ mới nếu họ ứng tuyển lại.
            </p>
          )}
          <p className="text-xs text-slate-500">Hồ sơ mới có nguồn “{POOL_SOURCE}”, trạng thái “Mới”, ngày nhận hôm nay; không mang theo điểm AI của vị trí cũ.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={create} disabled={busy || !job}>Tạo hồ sơ ứng tuyển</Button>
            <Button onClick={score} disabled={busy || !job || !hasCv} title={hasCv ? "" : "Chưa lưu nội dung CV của người này"}>
              Chấm CV cho vị trí này bằng AI
            </Button>
            <Button onClick={onClose}>Hủy</Button>
          </div>
          {!hasCv && <p className="text-xs text-slate-500">Chưa có nội dung CV đã lưu nên chưa chấm lại được. CV phân tích từ giờ sẽ được lưu (xem Cài đặt &amp; dữ liệu).</p>}
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-600">Chưa có vị trí nào đang tuyển. Hãy mở một vị trí ở trang “Vị trí tuyển” trước.</p>
      )}
    </Modal>
  );
}

export default function PoolPage() {
  const { data } = useRecruiterData();
  const store = useRecruiterStore();
  const openCandidate = useOpenCandidate();
  const [filter, setFilter] = useState<PeopleFilter>(DEFAULT_PEOPLE_FILTER);
  const [mode, setMode] = useState(POOL_VALUE);
  const [cvKeys, setCvKeys] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState<Person | null>(null);
  const [limit, setLimit] = useState(POOL_PAGE_SIZE);

  useEffect(() => {
    let alive = true;
    store.cvTexts.list().then((l) => alive && setCvKeys(new Set(l.map((c) => c.personKey)))).catch(() => {});
    return () => {
      alive = false;
    };
  }, [store, data]);

  const people = useMemo(() => (data ? buildPeople(data.candidates, data.activities, cvKeys) : []), [data, cvKeys]);
  const list = useMemo(
    () => filterPeople(people, { ...filter, statuses: mode === POOL_VALUE ? DEFAULT_PEOPLE_FILTER.statuses : mode ? [mode as Status] : [] }),
    [people, filter, mode],
  );
  const sources = useMemo(
    () => (data ? [...new Set([...data.settings.sources, ...data.candidates.map((c) => c.source)].filter(Boolean))] : []),
    [data],
  );
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  // đổi bộ lọc thì quay về đợt đầu
  const set = <K extends keyof PeopleFilter>(key: K, value: PeopleFilter[K]) => {
    setFilter((f) => ({ ...f, [key]: value }));
    setLimit(POOL_PAGE_SIZE);
  };
  const shown = list.slice(0, limit);

  return (
    <Card title="Kho ứng viên">
      <p className="mb-3 text-sm text-slate-600">
        Mỗi người một dòng, gộp các lần ứng tuyển theo SĐT (hoặc email). Mặc định hiện những người có thể mời lại: lưu pool, đã loại, từ chối offer.
      </p>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Field label="Tìm (tên, SĐT, email, kỹ năng)" className="col-span-2 sm:col-span-1">
          <input type="search" className={inputClass} value={filter.query} onChange={(e) => set("query", e.target.value)} placeholder="Nhập để tìm..." />
        </Field>
        <Field label="Trạng thái lần gần nhất">
          <select className={inputClass} value={mode} onChange={(e) => { setMode(e.target.value); setLimit(POOL_PAGE_SIZE); }}>
            <option value={POOL_VALUE}>Có thể mời lại</option>
            <option value="">Tất cả</option>
            {ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Nguồn">
          <select className={inputClass} value={filter.source} onChange={(e) => set("source", e.target.value)}>
            <option value="">Tất cả</option>
            {sources.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Ứng tuyển từ"><DateInput value={filter.from} onChange={(v) => set("from", v)} /></Field>
        <Field label="đến"><DateInput value={filter.to} onChange={(v) => set("to", v)} /></Field>
      </div>

      <p className="my-3 text-sm text-slate-600">
        {list.length} người{list.length > shown.length && <> · đang hiện {shown.length}</>}
      </p>
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="p-2">Họ tên</th><th className="p-2">Liên hệ</th><th className="p-2">Lần gần nhất</th>
                <th className="p-2">Số lần</th><th className="p-2">Điểm cao nhất</th><th className="p-2">Liên hệ gần nhất</th><th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.key} className="border-b border-slate-100 align-top">
                  <td className="p-2">
                    <button type="button" className="text-left font-medium text-blue-700 underline" onClick={() => openCandidate(p.applications[0].id)}>{p.name}</button>
                    {p.skills && <div className="max-w-xs truncate text-xs text-slate-500">{p.skills}</div>}
                  </td>
                  <td className="p-2 text-xs">{p.phone}<br />{p.email}</td>
                  <td className="p-2">
                    <StatusBadge status={p.lastStatus} />
                    <div className="text-xs text-slate-500">{p.applications[0].jobTitle} · {formatDate(p.applications[0].receivedDate)}</div>
                    {p.lastReason && <div className="max-w-xs text-xs text-slate-500">{p.lastReason}</div>}
                  </td>
                  <td className="p-2">{p.applications.length}</td>
                  <td className="p-2">{p.bestScore ?? "—"}</td>
                  <td className="p-2 text-xs">{p.lastContactAt ? formatDate(p.lastContactAt.slice(0, 10)) : "Chưa"}</td>
                  <td className="p-2"><Button size="sm" onClick={() => setApplying(p)}>Ứng tuyển vị trí mới</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {list.length > shown.length && (
        <Button className="mt-3" onClick={() => setLimit((n) => n + POOL_PAGE_SIZE)}>
          Xem thêm ({list.length - shown.length})
        </Button>
      )}
      {!list.length && (
        <p className="text-sm text-slate-500">Chưa có người phù hợp bộ lọc. Chọn trạng thái “Tất cả” để xem mọi ứng viên.</p>
      )}
      {applying && (
        <ApplyDialog person={applying} jobs={data.jobs} owner={data.settings.currentUserName} hasCv={applying.hasCv} onClose={() => setApplying(null)} />
      )}
    </Card>
  );
}
