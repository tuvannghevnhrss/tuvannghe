"use client";

/** Ngăn chi tiết ứng viên — mở được từ bất kỳ trang nào trong ứng dụng. */
import { useRouter } from "next/navigation";
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { safeLink } from "@/lib/recruiter/candidateViews";
import { ACTIVITY_LABELS, ALL_STATUSES } from "@/lib/recruiter/constants";
import { formatDate, formatDateTime } from "@/lib/recruiter/dates";
import { formatMoney, offerDeltaPercent, parseSalary } from "@/lib/recruiter/salary";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Activity, Candidate, Dataset, Status } from "@/lib/recruiter/types";
import { GradeBadge, StatusBadge } from "./badges";
import ConsentBlock from "./ConsentBlock";
import ContactBlock from "./ContactBlock";
import { DateInput, TimeInput } from "./DateInput";
import InterviewBlock from "./InterviewBlock";
import Modal from "./Modal";
import OfferLetterDialog from "./OfferLetterDialog";
import { Button, Field, inputClass, useToast } from "./ui";

const OpenContext = createContext<(id: string) => void>(() => {});
export const useOpenCandidate = () => useContext(OpenContext);

export function CandidateDrawerProvider({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState("");
  const { data } = useRecruiterData();
  const candidate = data?.candidates.find((c) => c.id === openId);

  return (
    <OpenContext.Provider value={setOpenId}>
      {children}
      {candidate && data && <Detail key={candidate.id} candidate={candidate} data={data} onClose={() => setOpenId("")} />}
    </OpenContext.Provider>
  );
}

type TextField = {
  [K in keyof Candidate]-?: Candidate[K] extends string ? K : never;
}[keyof Candidate];

/** Trạng thái nên ghi lý do để báo cáo chính xác. */
const NEEDS_REASON: Status[] = ["Loại", "Từ chối offer", "Không nhận việc", "Không qua thử việc"];

export type Tab = "info" | "interview" | "offer" | "privacy" | "history";

const TABS: { id: Tab; label: string }[] = [
  { id: "info", label: "Thông tin" },
  { id: "interview", label: "Phỏng vấn" },
  { id: "offer", label: "Offer & thử việc" },
  { id: "privacy", label: "Dữ liệu cá nhân" },
  { id: "history", label: "Lịch sử" },
];

/** Các trường sửa được nằm ở tab nào (để hiện dấu chấm khi tab có thay đổi chưa lưu). */
const TAB_FIELDS: Record<Exclude<Tab, "history">, (keyof Candidate)[]> = {
  info: ["fullName", "phone", "email", "jobId", "source", "owner", "receivedDate", "cvLink", "reason", "note", "hrNote"],
  interview: ["interviewDate", "interviewTime", "interviewPlace", "interviewer", "interviewResult"],
  offer: ["offerDate", "expectedSalary", "offerSalary", "offerDeadline", "startDate", "probationEndDate", "probationNote"],
  privacy: ["consentStatus", "consentDate", "consentNote"],
};

/** Tab mở sẵn theo trạng thái: đang phỏng vấn → Phỏng vấn; từ Gửi offer trở đi → Offer & thử việc; còn lại → Thông tin. */
export function defaultTab(status: Status): Tab {
  if (status === "Hẹn PV" || status === "Đã PV") return "interview";
  if (["Gửi offer", "Nhận offer", "Đã nhận việc", "Qua thử việc", "Không qua thử việc", "Từ chối offer", "Không nhận việc"].includes(status)) return "offer";
  return "info";
}

function Detail({ candidate, data, onClose }: { candidate: Candidate; data: Dataset; onClose: () => void }) {
  const store = useRecruiterStore();
  const toast = useToast();
  const router = useRouter();
  const uid = useId();
  // Chỉ giữ các trường người dùng đã sửa, để không ghi đè dữ liệu vừa được cập nhật tự động
  const [edits, setEdits] = useState<Partial<Candidate>>({});
  const [status, setStatus] = useState<Status | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [quickNote, setQuickNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(() => defaultTab(candidate.status));

  const value = (key: TextField) => (edits[key] ?? candidate[key]) as string;
  const set = (key: TextField, v: string) => setEdits((e) => ({ ...e, [key]: v }));
  const dirty = (Object.keys(edits) as (keyof Candidate)[]).filter((k) => edits[k] !== candidate[k]);
  const tabDirty = (id: Tab) => (id === "history" ? !!quickNote.trim() : dirty.some((k) => TAB_FIELDS[id].includes(k)));
  const others = data.candidates.filter((c) => c.personKey === candidate.personKey && c.id !== candidate.id);
  const openOther = useOpenCandidate();
  const hasInterviews = data.interviews.some((i) => i.candidateId === candidate.id && !i.hidden);
  const history = data.activities.filter((a) => a.candidateId === candidate.id).reverse();
  const selectedStatus = status ?? candidate.status;
  const link = safeLink(value("cvLink"));

  const withCurrent = (list: string[], current: string) => [...new Set([...list, current].filter(Boolean))];

  async function run(task: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await task();
      toast(message);
      return true;
    } catch {
      toast("Không lưu được. Hãy thử lại.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const changes = () => Object.fromEntries(dirty.map((k) => [k, edits[k]])) as Partial<Candidate>;

  /** Một nút lưu cho mọi trường sửa được trên mọi tab. */
  async function saveAll() {
    if (!dirty.length) return toast("Không có thay đổi");
    if (!value("fullName").trim()) {
      setTab("info");
      return toast("Họ tên không được để trống");
    }
    if (await run(() => store.upsert("candidates", { id: candidate.id, ...changes() }), "Đã lưu")) setEdits({});
  }

  async function saveStatus() {
    if (selectedStatus === candidate.status) return toast("Trạng thái không đổi");
    const note = statusNote.trim();
    if (NEEDS_REASON.includes(selectedStatus) && !note && !value("reason").trim()) {
      if (!confirm("Chưa nhập lý do. Vẫn cập nhật? (Lý do giúp báo cáo chính xác hơn)")) return;
    }
    // lưu luôn các ô đang sửa dở cùng lúc đổi trạng thái
    const ok = await run(
      () => store.upsert("candidates", { id: candidate.id, ...changes(), status: selectedStatus }, { note }),
      `Đã chuyển sang: ${selectedStatus}`,
    );
    if (ok) {
      setEdits({});
      setStatus(null);
      setStatusNote("");
    }
  }

  async function addNote() {
    const content = quickNote.trim();
    if (!content) return;
    if (await run(() => store.addActivity({ candidateId: candidate.id, type: "note", content }), "Đã thêm ghi chú")) setQuickNote("");
  }

  async function hide() {
    if (!confirm(`Ẩn hồ sơ "${candidate.fullName}" khỏi danh sách và báo cáo?\n\nDữ liệu của hồ sơ vẫn còn trong trình duyệt và file sao lưu.`)) return;
    if (await run(() => store.softDelete("candidates", candidate.id), "Đã ẩn hồ sơ")) onClose();
  }

  /** Lưu phần đang sửa dở (để tin nhắn điền đúng) rồi sang trang soạn tin. */
  async function compose() {
    if (dirty.length && !(await run(() => store.upsert("candidates", { id: candidate.id, ...changes() }), "Đã lưu"))) return;
    onClose();
    router.push(`/nhatuyendung/app/tin-nhan?uv=${encodeURIComponent(candidate.id)}`);
  }

  function close() {
    if ((dirty.length || quickNote.trim()) && !confirm("Bạn có thay đổi chưa lưu. Đóng và bỏ thay đổi?")) return;
    onClose();
  }

  const input = (key: TextField, label: string, type = "text", placeholder = "") => (
    <Field label={label}>
      {type === "date" ? (
        <DateInput value={value(key)} onChange={(v) => set(key, v)} />
      ) : type === "time" ? (
        <TimeInput value={value(key)} onChange={(v) => set(key, v)} />
      ) : (
        <input type={type} placeholder={placeholder} className={inputClass} value={value(key)} onChange={(e) => set(key, e.target.value)} />
      )}
    </Field>
  );
  const area = (key: TextField, label: string) => (
    <Field label={label}>
      <textarea rows={3} className={inputClass} value={value(key)} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const select = (key: TextField, label: string, options: { value: string; label: string }[], blank?: string) => (
    <Field label={label}>
      <select className={inputClass} value={value(key)} onChange={(e) => set(key, e.target.value)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
  const plain = (list: string[]) => list.map((x) => ({ value: x, label: x }));
  const jobOptions = data.jobs.map((j) => ({ value: j.id, label: j.title }));
  if (candidate.jobId && !data.jobs.some((j) => j.id === candidate.jobId)) {
    jobOptions.push({ value: candidate.jobId, label: `${candidate.jobTitle} (đã xóa)` });
  }
  const readOnly = (label: string, text: string) =>
    text && (
      <div>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm">{text}</div>
      </div>
    );
  const heading = "text-sm font-semibold text-slate-900";

  // Các tab đều được giữ trong DOM (chỉ ẩn), nên đổi tab không làm mất ô đang gõ dở hay biểu mẫu vòng PV đang mở.
  const panel = (id: Tab, children: ReactNode) => (
    <div role="tabpanel" id={`${uid}-panel-${id}`} aria-labelledby={`${uid}-tab-${id}`} hidden={tab !== id} className="mt-4">
      {children}
    </div>
  );

  return (
    <Modal side label={`Hồ sơ ${candidate.fullName}`} onClose={close}>
      {/* Thanh trên cùng luôn hiện */}
      <div className="sticky top-0 z-10 -mx-4 -mt-4 border-b border-slate-200 bg-white px-4 pb-3 pt-4 sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="min-w-0 break-words text-lg font-semibold text-slate-900">{candidate.fullName}</h2>
          <StatusBadge status={candidate.status} />
          <GradeBadge grade={candidate.aiGrade} score={candidate.aiScore} />
          <span className="flex-1" />
          <Button size="sm" onClick={close}>Đóng</Button>
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <Field label="Chuyển trạng thái">
            <select className={inputClass} value={selectedStatus} onChange={(e) => setStatus(e.target.value as Status)}>
              {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Ghi chú / lý do" className="min-w-[14rem] flex-1">
            <input className={inputClass} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="vd: Ứng viên nhận offer nơi khác" />
          </Field>
          <Button variant="primary" onClick={saveStatus} disabled={busy}>Cập nhật trạng thái</Button>
          <Button onClick={compose} disabled={busy}>Soạn tin</Button>
          {["Gửi offer", "Nhận offer"].includes(candidate.status) && <Button onClick={() => setOfferOpen(true)} disabled={busy}>Xuất thư offer</Button>}
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium">
              Mở CV
            </a>
          )}
        </div>

        <div role="tablist" aria-label="Các phần của hồ sơ" className="mt-3 flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`${uid}-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${tab === t.id ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700 hover:bg-slate-100"}`}
            >
              {t.label}
              {tabDirty(t.id) && <span role="img" aria-label="có thay đổi chưa lưu" className="ml-1.5 inline-block h-2 w-2 rounded-full bg-orange-500 align-middle" />}
            </button>
          ))}
        </div>
      </div>

      {panel(
        "info",
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <h3 className={heading}>Thông tin</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {input("fullName", "Họ tên")}
              {input("phone", "SĐT", "tel")}
              {input("email", "Email", "email")}
              {select("jobId", "Vị trí", jobOptions)}
              {select("source", "Nguồn", plain(withCurrent(data.settings.sources, value("source"))), "—")}
              {select("owner", "Phụ trách", plain(withCurrent(data.settings.staff, value("owner"))), "—")}
              {input("receivedDate", "Ngày nhận CV", "date")}
              {input("cvLink", "Link CV")}
            </div>

            {!!others.length && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                <h3 className="text-xs font-semibold text-slate-600">Các lần ứng tuyển khác của người này</h3>
                <ul className="mt-1 space-y-1">
                  {others.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="text-left text-blue-700 underline" onClick={() => openOther(c.id)}>
                        {c.jobTitle || "(chưa có vị trí)"} · {c.status} · nhận {formatDate(c.receivedDate)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ContactBlock candidate={candidate} data={data} />
            {input("reason", "Lý do loại / từ chối")}
            {area("note", "Ghi chú chung")}
            {area("hrNote", "Nhận xét HR")}
          </div>

          <div className="min-w-0 space-y-3">
            <h3 className={heading}>Đánh giá AI</h3>
            {readOnly("Kinh nghiệm", [candidate.yearsExp && `${candidate.yearsExp} năm`, candidate.recentCompany].filter(Boolean).join(" · "))}
            {readOnly("Kỹ năng", candidate.skills)}
            {readOnly("Tóm tắt", candidate.aiSummary)}
            {readOnly("Đánh giá theo yêu cầu", candidate.requirementCheck)}
            {readOnly("Điểm mạnh", candidate.strengths)}
            {readOnly("Cần làm rõ", candidate.toClarify)}
            {readOnly("Câu hỏi phỏng vấn gợi ý", candidate.interviewQuestions)}
            {!candidate.aiSummary && <p className="text-sm text-slate-500">Hồ sơ này chưa có đánh giá AI.</p>}
          </div>
        </div>,
      )}

      {panel(
        "interview",
        <div className="space-y-3">
          <InterviewBlock candidate={candidate} data={data} />
          {!hasInterviews && (
            // hồ sơ chưa có vòng nào: vẫn nhập nhanh được như trước; khi đã có vòng, các trường này tự đồng bộ theo vòng
            <details className="rounded-lg border border-slate-200 px-3 py-2">
              <summary className="cursor-pointer text-xs text-slate-600">Nhập nhanh lịch / kết quả PV (không tạo vòng)</summary>
              <div className="mt-2 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {input("interviewDate", "Ngày PV", "date")}
                  {input("interviewTime", "Giờ PV", "time")}
                  {input("interviewPlace", "Địa điểm PV", "text", data.settings.defaultPlace)}
                  {input("interviewer", "Người phỏng vấn")}
                </div>
                {area("interviewResult", "Kết quả / nhận xét phỏng vấn")}
              </div>
            </details>
          )}
        </div>,
      )}

      {panel(
        "offer",
        <div className="max-w-3xl space-y-3">
          <h3 className={heading}>Offer &amp; thử việc</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {input("offerDate", "Ngày gửi offer", "date")}
            {input("expectedSalary", "Lương mong muốn")}
            {input("offerSalary", "Mức lương offer")}
            {input("offerDeadline", "Hạn phản hồi offer", "date")}
            {input("startDate", "Ngày nhận việc", "date")}
            {input("probationEndDate", "Hạn thử việc", "date")}
            {input("probationNote", "Ghi chú thử việc")}
          </div>
          <SalaryCompare expected={value("expectedSalary")} offer={value("offerSalary")} />
          {candidate.status === "Đã nhận việc" && !value("probationEndDate") && (
            <p className="text-xs text-slate-500">Chưa nhập hạn thử việc: hệ thống tính từ ngày nhận việc + {data.settings.probationDays} ngày.</p>
          )}
        </div>,
      )}

      {panel(
        "privacy",
        <div className="max-w-3xl">
          <ConsentBlock
            key={`${candidate.id}-${candidate.anonymizedAt}`}
            candidate={candidate}
            value={value}
            set={set}
            onSaved={(keys) => setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(keys as string[]).includes(k))))}
          />
        </div>,
      )}

      {panel(
        "history",
        <div className="max-w-3xl space-y-3">
          <h3 className={heading}>Lịch sử</h3>
          <div className="flex gap-2">
            <input aria-label="Ghi chú nhanh" className={inputClass} value={quickNote} onChange={(e) => setQuickNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()} placeholder="vd: đã gọi, hẹn gọi lại thứ 5" />
            <Button onClick={addNote} disabled={busy || !quickNote.trim()}>Thêm</Button>
          </div>
          <Timeline activities={history} />
        </div>,
      )}

      {/* Một nút lưu cho mọi trường sửa được trên mọi tab */}
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-6 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:-mx-5 sm:-mb-5 sm:px-5">
        <Button variant="primary" onClick={saveAll} disabled={busy}>Lưu thay đổi</Button>
        {dirty.length > 0 && <span className="text-xs text-orange-700">Có {dirty.length} thay đổi chưa lưu</span>}
        <span className="flex-1" />
        <Button variant="danger" onClick={hide} disabled={busy}>Ẩn hồ sơ</Button>
      </div>
      {offerOpen && <OfferLetterDialog candidate={candidate} data={data} onClose={() => setOfferOpen(false)} />}
    </Modal>
  );
}

/** Offer so với lương mong muốn (tách số từ chữ đang nhập). */
function SalaryCompare({ expected, offer }: { expected: string; offer: string }) {
  const e = parseSalary(expected);
  const o = parseSalary(offer);
  if (!expected.trim() && !offer.trim()) return null;
  const delta = offerDeltaPercent(e, o);
  return (
    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
      {delta != null
        ? <>Offer so với mong muốn: <b className={delta < 0 ? "text-red-700" : "text-emerald-700"}>{delta > 0 ? "+" : ""}{delta}%</b> ({formatMoney(e)} → {formatMoney(o)} đ/tháng)</>
        : "Chưa so sánh được: cần cả lương mong muốn và lương offer ở dạng đọc được (vd 15 triệu, 15-18tr, 15.000.000)."}
    </p>
  );
}

function Timeline({ activities }: { activities: Activity[] }) {
  if (!activities.length) return <p className="text-sm text-slate-500">Chưa có lịch sử.</p>;
  return (
    <ol className="space-y-3 border-l-2 border-slate-200 pl-3">
      {activities.map((a) => (
        <li key={a.id} className={`text-sm ${a.voided ? "text-slate-400" : ""}`}>
          <div className="text-xs text-slate-500">
            {[formatDateTime(a.at), a.by].filter(Boolean).join(" · ")}
            {a.voided && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">Đã hoàn tác</span>}
          </div>
          <div className={a.voided ? "line-through" : ""}>
            <b>{ACTIVITY_LABELS[a.type]}</b>
            {a.toStatus && `: ${a.fromStatus || "—"} → ${a.toStatus}`}
          </div>
          {a.content && <div className={`whitespace-pre-wrap break-words ${a.voided ? "text-slate-400 line-through" : "text-slate-600"}`}>{a.content}</div>}
        </li>
      ))}
    </ol>
  );
}
