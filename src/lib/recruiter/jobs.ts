/** Đợt tuyển của một vị trí: ngày mở đợt và quy tắc bù cho dữ liệu cũ chưa có ngày này. */
import type { Candidate, Dataset, Job } from "./types";

/** Thời điểm cố định của dữ liệu mặc định (xem templates.ts) — không phải ngày tạo thật. */
const SEED_DAY = "2000-01-01";

/**
 * Vị trí chưa có `openedAt` (dữ liệu cũ, hoặc nhập từ file của bản HTML) được bù bằng ngày sớm hơn
 * giữa ngày cập nhật của vị trí và ngày nhận CV sớm nhất của vị trí đó, để mọi hồ sơ cũ vẫn thuộc đợt hiện tại.
 * Không đổi `updatedAt`, nên không ảnh hưởng việc gộp dữ liệu.
 */
export function withOpenedAt(jobs: Job[], candidates: Candidate[], today: string): Job[] {
  if (jobs.every((j) => j.openedAt)) return jobs;
  const earliest = new Map<string, string>();
  for (const c of candidates) {
    if (!c.receivedDate) continue;
    const known = earliest.get(c.jobId);
    if (!known || c.receivedDate < known) earliest.set(c.jobId, c.receivedDate);
  }
  return jobs.map((job) => {
    if (job.openedAt) return job;
    const updated = job.updatedAt.slice(0, 10);
    const base = !updated || updated === SEED_DAY ? today : updated;
    const first = earliest.get(job.id);
    return { ...job, openedAt: first && first < base ? first : base };
  });
}

export function fillOpenedAt(data: Dataset, today: string): Dataset {
  const jobs = withOpenedAt(data.jobs, data.candidates, today);
  return jobs === data.jobs ? data : { ...data, jobs };
}

/** Ứng viên thuộc đợt tuyển hiện tại của vị trí: nhận CV từ ngày mở đợt trở đi. */
export const inCurrentWave = (candidate: Candidate, job: Job) => !job.openedAt || candidate.receivedDate >= job.openedAt;
