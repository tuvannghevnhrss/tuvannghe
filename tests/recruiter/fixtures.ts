/** Dữ liệu mẫu cố định cho test phân hệ Nhà tuyển dụng. */
import { defaultDataset } from "../../src/lib/recruiter/defaults";
import { activitySchema, candidateSchema, jobSchema } from "../../src/lib/recruiter/schema";
import type { QueueItem } from "../../src/lib/recruiter/queue";
import type { Activity, Candidate, Dataset, Job, Status } from "../../src/lib/recruiter/types";

export const candidate = (id: string, patch: Partial<Candidate> = {}): Candidate =>
  candidateSchema.parse({ id, fullName: `Ứng viên ${id}`, receivedDate: "2026-11-02", ...patch });

export const job = (id: string, patch: Partial<Job> = {}): Job =>
  jobSchema.parse({ id, title: `Vị trí ${id}`, ...patch });

let seq = 0;
export const moved = (candidateId: string, toStatus: Status, date: string, patch: Partial<Activity> = {}): Activity =>
  activitySchema.parse({
    id: `ls${++seq}`,
    candidateId,
    at: `${date} 09:00:00`,
    type: "status",
    toStatus,
    ...patch,
  });

export const dataset = (patch: Partial<Dataset> = {}): Dataset => ({
  ...defaultDataset("2026-12-01"),
  jobs: [],
  templates: [],
  ...patch,
});

/** Một mục hàng chờ phân tích CV. */
export const queueItem = (patch: Partial<QueueItem> = {}): QueueItem => ({
  id: crypto.randomUUID(),
  jobId: "VT001",
  source: "TopCV",
  owner: "Lan",
  receivedDate: "2026-12-09",
  fileName: "cv.pdf",
  text: "Nội dung CV ".repeat(30),
  contact: { email: "", phone: "" },
  status: "waiting",
  error: "",
  errorCode: "",
  paste: "",
  result: null,
  form: null,
  savedId: "",
  personKey: "",
  candidateId: "",
  createdAt: Date.now() - 1000,
  savedAt: 0,
  ...patch,
});
