"use client";

import { useState, type FormEvent } from "react";
import { DateInput } from "@/components/recruiter/DateInput";
import Modal from "@/components/recruiter/Modal";
import JdAssistant from "@/components/recruiter/JdAssistant";
import { Button, Card, Field, inputClass, useToast } from "@/components/recruiter/ui";
import { JOB_STATUSES } from "@/lib/recruiter/constants";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Job, JobStatus } from "@/lib/recruiter/types";

type JobForm = Pick<Job, "title" | "department" | "headcount" | "deadline" | "openedAt" | "status" | "description" | "requirements"> & { id?: string; criteriaText: string };

const emptyForm = (): JobForm => ({
  title: "",
  department: "",
  headcount: 1,
  deadline: "",
  openedAt: toIsoDate(new Date()),
  status: "Đang tuyển",
  description: "",
  requirements: "",
  criteriaText: "",
});

export default function JobsPage() {
  const store = useRecruiterStore();
  const toast = useToast();
  const { data } = useRecruiterData();
  const [form, setForm] = useState<JobForm>(emptyForm);
  const [reopening, setReopening] = useState<Job | null>(null);
  const [assistant, setAssistant] = useState(false);

  const set = <K extends keyof JobForm>(key: K, value: JobForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const countOf = (jobId: string) => data?.candidates.filter((c) => c.jobId === jobId).length ?? 0;

  function edit(job: Job) {
    const { id, title, department, headcount, deadline, openedAt, status, description, requirements } = job;
    setForm({ id, title, department, headcount, deadline, openedAt, status, description, requirements, criteriaText: job.interviewCriteria.join("\n") });
    document.getElementById("job-form")?.scrollIntoView({ behavior: "smooth" });
  }

  /** Điền kết quả AI vào form (giữ nguyên các ô không liên quan như số lượng, hạn tuyển); người dùng xem lại rồi mới bấm Lưu. */
  function useJd(fields: { title: string; department: string; description: string; requirements: string; criteriaText: string }) {
    setForm((f) => ({ ...f, title: fields.title || f.title, department: fields.department || f.department, description: fields.description, requirements: fields.requirements, criteriaText: fields.criteriaText }));
    setAssistant(false);
    toast("Đã điền vào biểu mẫu. Hãy đọc lại và bấm Lưu vị trí.");
    setTimeout(() => document.getElementById("job-form")?.scrollIntoView?.({ behavior: "smooth" }), 0);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    const { criteriaText, ...rest } = form;
    const interviewCriteria = criteriaText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    await store.upsert("jobs", { ...rest, interviewCriteria, title: form.title.trim(), department: form.department.trim() });
    setForm(emptyForm());
    toast("Đã lưu vị trí");
  }

  async function remove(job: Job) {
    const count = countOf(job.id);
    const warning = count ? `\n\n${count} hồ sơ ứng viên của vị trí này vẫn được giữ lại.` : "";
    if (!confirm(`Xóa vị trí "${job.title}"?${warning}`)) return;
    await store.softDelete("jobs", job.id);
    if (form.id === job.id) setForm(emptyForm());
    toast("Đã xóa vị trí");
  }

  async function reopen(job: Job, headcount: number) {
    await store.upsert("jobs", { id: job.id, openedAt: toIsoDate(new Date()), headcount, status: "Đang tuyển" });
    if (form.id === job.id) setForm(emptyForm());
    setReopening(null);
    toast(`Đã mở đợt tuyển mới cho "${job.title}"`);
  }

  return (
    <>
      <Card title="Vị trí tuyển (JD)">
        {!data?.jobs.length ? (
          <p className="text-sm text-slate-500">Chưa có vị trí nào. Hãy thêm vị trí đầu tiên ở biểu mẫu bên dưới.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="p-2 font-semibold">Vị trí</th>
                  <th className="p-2 font-semibold">Cần tuyển</th>
                  <th className="p-2 font-semibold">Hồ sơ</th>
                  <th className="p-2 font-semibold">Đợt tuyển từ</th>
                  <th className="p-2 font-semibold">Hạn tuyển</th>
                  <th className="p-2 font-semibold">Trạng thái</th>
                  <th className="p-2"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {data.jobs.map((job) => (
                  <tr key={job.id} className="border-b border-slate-100 align-top">
                    <td className="p-2">
                      <div className="font-medium text-slate-900">{job.title}</div>
                      <div className="text-xs text-slate-500">{job.department}</div>
                    </td>
                    <td className="p-2 tabular-nums">{job.headcount}</td>
                    <td className="p-2 tabular-nums">{countOf(job.id)}</td>
                    <td className="p-2">{formatDate(job.openedAt)}</td>
                    <td className="p-2">{formatDate(job.deadline)}</td>
                    <td className="p-2">{job.status}</td>
                    <td className="whitespace-nowrap p-2 text-right">
                      <Button size="sm" onClick={() => setReopening(job)}>Mở đợt tuyển mới</Button>{" "}
                      <Button size="sm" onClick={() => edit(job)}>Sửa</Button>{" "}
                      <Button size="sm" variant="danger" onClick={() => remove(job)}>Xóa</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {assistant && <JdAssistant onUse={useJd} onClose={() => setAssistant(false)} />}

      <Card title={form.id ? "Sửa vị trí" : "Thêm vị trí mới"}>
        {!assistant && (
          <div className="mb-3">
            <Button onClick={() => setAssistant(true)}>Soạn JD bằng AI</Button>
          </div>
        )}
        <form id="job-form" onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Tên vị trí *" className="xl:col-span-2">
              <input required className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Phòng ban">
              <input className={inputClass} value={form.department} onChange={(e) => set("department", e.target.value)} />
            </Field>
            <Field label="Số lượng cần tuyển">
              <input type="number" min={1} className={inputClass} value={form.headcount}
                onChange={(e) => set("headcount", Math.max(0, Math.trunc(Number(e.target.value) || 0)))} />
            </Field>
            <Field label="Ngày mở đợt tuyển">
              <DateInput value={form.openedAt} onChange={(v) => set("openedAt", v)} />
            </Field>
            <Field label="Hạn tuyển">
              <DateInput value={form.deadline} onChange={(v) => set("deadline", v)} />
            </Field>
            <Field label="Trạng thái">
              <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value as JobStatus)}>
                {JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <p className="text-xs text-slate-500">Báo cáo tiến độ chỉ tính CV nhận từ ngày mở đợt tuyển trở đi.</p>
          <Field label="Mô tả công việc">
            <textarea rows={4} className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label="Yêu cầu (ghi rõ yêu cầu BẮT BUỘC và ƯU TIÊN)">
            <textarea rows={7} className={inputClass} value={form.requirements} onChange={(e) => set("requirements", e.target.value)} />
          </Field>
          <Field label="Tiêu chí chấm phỏng vấn (mỗi dòng một tiêu chí; để trống = tự lấy từ yêu cầu BẮT BUỘC + Giao tiếp, Thái độ, Phù hợp văn hóa)">
            <textarea rows={4} className={inputClass} value={form.criteriaText} onChange={(e) => set("criteriaText", e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Lưu vị trí</Button>
            <Button onClick={() => setForm(emptyForm())}>Làm mới biểu mẫu</Button>
          </div>
        </form>
      </Card>

      {reopening && <ReopenDialog job={reopening} onCancel={() => setReopening(null)} onConfirm={(n) => reopen(reopening, n)} />}
    </>
  );
}

function ReopenDialog({ job, onCancel, onConfirm }: { job: Job; onCancel: () => void; onConfirm: (headcount: number) => void }) {
  const [headcount, setHeadcount] = useState(Math.max(1, job.headcount));
  return (
    <Modal label="Mở đợt tuyển mới" onClose={onCancel}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(headcount);
        }}
        className="space-y-3"
      >
        <h2 className="text-base font-semibold text-slate-900">Mở đợt tuyển mới: {job.title}</h2>
        <p className="text-sm text-slate-600">
          Đợt mới bắt đầu từ hôm nay và đặt trạng thái “Đang tuyển”. Ứng viên của các đợt trước vẫn còn trong danh sách và lịch sử;
          bảng tiến độ chỉ tính CV nhận từ hôm nay trở đi.
        </p>
        <Field label="Số lượng cần tuyển của đợt mới">
          <input autoFocus type="number" min={1} className={inputClass} value={headcount}
            onChange={(e) => setHeadcount(Math.max(1, Math.trunc(Number(e.target.value) || 1)))} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel}>Hủy</Button>
          <Button type="submit" variant="primary">Mở đợt mới</Button>
        </div>
      </form>
    </Modal>
  );
}
