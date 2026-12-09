"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Field, inputClass, useToast } from "@/components/recruiter/ui";
import { JOB_STATUSES } from "@/lib/recruiter/constants";
import { formatDate } from "@/lib/recruiter/dates";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Job, JobStatus } from "@/lib/recruiter/types";

type JobForm = Pick<Job, "title" | "department" | "headcount" | "deadline" | "status" | "description" | "requirements"> & { id?: string };

const EMPTY: JobForm = {
  title: "",
  department: "",
  headcount: 1,
  deadline: "",
  status: "Đang tuyển",
  description: "",
  requirements: "",
};

export default function JobsPage() {
  const store = useRecruiterStore();
  const toast = useToast();
  const { data } = useRecruiterData();
  const [form, setForm] = useState<JobForm>(EMPTY);

  const set = <K extends keyof JobForm>(key: K, value: JobForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const countOf = (jobId: string) => data?.candidates.filter((c) => c.jobId === jobId).length ?? 0;

  function edit(job: Job) {
    const { id, title, department, headcount, deadline, status, description, requirements } = job;
    setForm({ id, title, department, headcount, deadline, status, description, requirements });
    document.getElementById("job-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    await store.upsert("jobs", { ...form, title: form.title.trim(), department: form.department.trim() });
    setForm(EMPTY);
    toast("Đã lưu vị trí");
  }

  async function remove(job: Job) {
    const count = countOf(job.id);
    const warning = count ? `\n\n${count} hồ sơ ứng viên của vị trí này vẫn được giữ lại.` : "";
    if (!confirm(`Xóa vị trí "${job.title}"?${warning}`)) return;
    await store.softDelete("jobs", job.id);
    if (form.id === job.id) setForm(EMPTY);
    toast("Đã xóa vị trí");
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
                    <td className="p-2">{formatDate(job.deadline)}</td>
                    <td className="p-2">{job.status}</td>
                    <td className="whitespace-nowrap p-2 text-right">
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

      <Card title={form.id ? "Sửa vị trí" : "Thêm vị trí mới"}>
        <form id="job-form" onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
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
            <Field label="Hạn tuyển">
              <input type="date" className={inputClass} value={form.deadline} onChange={(e) => set("deadline", e.target.value)} />
            </Field>
            <Field label="Trạng thái">
              <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value as JobStatus)}>
                {JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Mô tả công việc">
            <textarea rows={4} className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label="Yêu cầu (ghi rõ yêu cầu BẮT BUỘC và ƯU TIÊN)">
            <textarea rows={7} className={inputClass} value={form.requirements} onChange={(e) => set("requirements", e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Lưu vị trí</Button>
            <Button onClick={() => setForm(EMPTY)}>Làm mới biểu mẫu</Button>
          </div>
        </form>
      </Card>
    </>
  );
}
