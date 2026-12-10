/**
 * Dữ liệu mẫu để chạy thử (chỉ dùng trên localhost). Sinh theo ngày hôm nay, trải 15 tháng
 * để xem được cả so sánh cùng kỳ năm trước. Mọi mã bắt đầu bằng "demo-" nên gỡ ra được trọn vẹn.
 */
import { addDays, parseDate, toIsoDate } from "./dates";
import { activitySchema, candidateSchema, jobSchema } from "./schema";
import type { Activity, ActivityType, Candidate, Dataset, Job, Status } from "./types";

export const SAMPLE_PREFIX = "demo-";
const MONTHS = 15;

const JOBS = [
  ["Nhân viên kinh doanh", "Kinh doanh", 5, 40],
  ["Kế toán tổng hợp", "Tài chính", 2, 12],
  ["Lập trình viên Frontend", "Công nghệ", 3, -9],
  ["Chăm sóc khách hàng", "Dịch vụ", 4, 25],
] as const;

// [tên nguồn, tỷ trọng CV, chất lượng]
const SOURCES = [
  ["TopCV", 30, 1],
  ["Facebook", 22, 0.8],
  ["VietnamWorks", 18, 1.05],
  ["LinkedIn", 12, 1.15],
  ["Website công ty", 9, 1.1],
  ["Giới thiệu nội bộ", 9, 1.4],
] as const;

const STAFF = ["Nguyễn Lan", "Trần Minh", "Lê Hoa"];
const FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Đặng", "Bùi", "Đỗ", "Hồ"];
const MIDDLE = ["Văn", "Thị", "Minh", "Thu", "Quốc", "Ngọc", "Hải", "Đức"];
const GIVEN = ["An", "Bình", "Châu", "Dũng", "Giang", "Hà", "Khánh", "Linh", "Mai", "Nam", "Phương", "Quân", "Sơn", "Trang"];
const REJECT_REASONS = ["Thiếu kinh nghiệm", "Không đúng chuyên môn", "Mức lương mong muốn cao", "Không liên lạc được", "Kỹ năng chưa đạt"];
const DECLINE_REASONS = ["Nhận offer nơi khác", "Lương chưa phù hợp", "Đi lại xa"];

/** Bộ sinh số giả ngẫu nhiên cố định: mỗi lần nạp cho cùng một bộ dữ liệu. */
function randomizer(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  return { next, int, pick, chance: (p: number) => next() < p };
}

export function sampleData(today: string): Pick<Dataset, "jobs" | "candidates" | "activities"> {
  const r = randomizer(2026);
  const jobs: Job[] = JOBS.map(([title, department, headcount, deadlineIn], i) =>
    jobSchema.parse({
      id: `${SAMPLE_PREFIX}job-${i + 1}`,
      title: `${title} (mẫu)`,
      department,
      headcount,
      deadline: addDays(today, deadlineIn),
      description: "Vị trí mẫu để chạy thử.",
      requirements: "BẮT BUỘC:\n- Tối thiểu 1 năm kinh nghiệm\nƯU TIÊN:\n- Giao tiếp tốt",
      updatedAt: `${today} 08:00:00`,
    }),
  );
  const candidates: Candidate[] = [];
  const activities: Activity[] = [];

  const sourcePool = SOURCES.flatMap(([name, weight, quality]) => Array.from({ length: weight }, () => ({ name, quality })));
  const at = (date: string) => `${date} ${String(r.int(8, 17)).padStart(2, "0")}:${String(r.int(0, 59)).padStart(2, "0")}:00`;

  function add(received: string, patch: Partial<Candidate> = {}) {
    const n = candidates.length + 1;
    const id = `${SAMPLE_PREFIX}uv-${n}`;
    const source = r.pick(sourcePool);
    const owner = r.pick(STAFF);
    const job = r.pick(jobs);
    const score = Math.min(96, Math.max(35, Math.round(48 + r.next() * 40 * source.quality)));
    const c = candidateSchema.parse({
      id,
      fullName: `${r.pick(FAMILY)} ${r.pick(MIDDLE)} ${r.pick(GIVEN)}`,
      phone: `09000${String(n).padStart(5, "0")}`,
      email: `demo${n}@example.com`,
      jobId: job.id,
      jobTitle: job.title,
      source: source.name,
      owner,
      receivedDate: received,
      aiScore: score,
      aiGrade: score >= 75 ? "A" : score >= 55 ? "B" : "C",
      yearsExp: String(r.int(0, 7)),
      skills: "Giao tiếp, Excel",
      aiSummary: "(Dữ liệu mẫu)",
      createdAt: `${received} 08:00:00`,
      updatedAt: `${received} 08:00:00`,
      ...patch,
    });
    candidates.push(c);
    return { c, quality: source.quality };
  }

  function log(c: Candidate, type: ActivityType, when: string, extra: Partial<Activity> = {}) {
    activities.push(
      activitySchema.parse({ id: `${SAMPLE_PREFIX}ls-${activities.length + 1}`, candidateId: c.id, at: when, type, by: c.owner, ...extra }),
    );
    if (when > c.updatedAt) c.updatedAt = when;
  }

  const move = (c: Candidate, to: Status, date: string, content = "") => {
    log(c, "status", at(date), { fromStatus: c.status, toStatus: to, content });
    c.status = to;
  };

  /** Đi qua phễu; dừng khi trượt, hoặc khi bước kế tiếp còn nằm ở tương lai. */
  function journey(c: Candidate, quality: number) {
    log(c, "created", `${c.receivedDate} 08:00:00`, { toStatus: "Mới" });
    let date = c.receivedDate;
    const steps: [Status, number, number, number][] = [
      ["Đạt sàng lọc", 0.52 * quality, 0, 4],
      ["Đã liên hệ", 0.92, 0, 2],
      ["Hẹn PV", 0.78, 1, 5],
      ["Đã PV", 0.9, 2, 6],
      ["Gửi offer", 0.42 * quality, 2, 8],
      ["Nhận offer", 0.8, 1, 4],
      ["Đã nhận việc", 0.9, 5, 20],
    ];
    for (const [status, probability, min, max] of steps) {
      const next = addDays(date, r.int(min, max));
      if (next > today) return;
      if (!r.chance(probability)) {
        if (status === "Nhận offer") {
          c.reason = r.pick(DECLINE_REASONS);
          move(c, "Từ chối offer", next, c.reason);
        } else if (status === "Đã nhận việc") {
          c.reason = r.pick(DECLINE_REASONS);
          move(c, "Không nhận việc", next, c.reason);
        } else if (r.chance(0.7)) {
          c.reason = r.pick(REJECT_REASONS);
          move(c, "Loại", next, c.reason);
        } else move(c, "Lưu pool", next);
        return;
      }
      date = next;
      move(c, status, date);
      if (status === "Đã liên hệ") log(c, "message", at(date), { content: "Liên hệ lần đầu (Zalo): (tin mẫu)" });
      if (status === "Hẹn PV") {
        c.interviewDate = addDays(date, r.int(2, 5));
        c.interviewTime = r.pick(["09:00", "10:30", "14:00", "15:30"]);
      }
      if (status === "Gửi offer") {
        c.offerDate = date;
        c.offerSalary = `${r.int(9, 25)} triệu`;
        c.offerDeadline = addDays(date, 5);
      }
      if (status === "Đã nhận việc") c.startDate = date;
    }
    // đã nhận việc: tới hạn thử việc thì có kết quả
    if (c.status === "Đã nhận việc") {
      c.probationEndDate = addDays(c.startDate, 30); // mẫu: thử việc 30 ngày để báo cáo gần đây có kết quả
      if (c.probationEndDate <= today) {
        if (r.chance(0.85)) move(c, "Qua thử việc", c.probationEndDate);
        else {
          c.reason = "Không đáp ứng yêu cầu công việc";
          move(c, "Không qua thử việc", c.probationEndDate, c.reason);
        }
      }
    }
  }

  const now = parseDate(today)!;
  for (let back = MONTHS - 1; back >= 0; back--) {
    const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const days = back === 0 ? now.getDate() : new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    // gần đây nhiều CV hơn; tháng đang chạy tính theo số ngày đã qua
    const volume = Math.round((12 + (MONTHS - back) * 0.9 + r.int(-3, 5)) * (back === 0 ? Math.max(0.35, days / 30) : 1));
    for (let i = 0; i < volume; i++) {
      const { c, quality } = add(toIsoDate(new Date(first.getFullYear(), first.getMonth(), r.int(1, days))));
      journey(c, quality);
    }
  }

  // Vài hồ sơ để mục "Việc cần làm" có nội dung
  const staged = (daysAgo: number, path: [Status, number][], patch: Partial<Candidate> = {}) => {
    const { c } = add(addDays(today, -daysAgo), patch);
    log(c, "created", `${c.receivedDate} 08:00:00`, { toStatus: "Mới" });
    for (const [status, ago] of path) move(c, status, addDays(today, -ago));
  };
  staged(6, [["Đạt sàng lọc", 5], ["Hẹn PV", 3]], { interviewDate: today, interviewTime: "14:00" });
  staged(5, [["Đạt sàng lọc", 4], ["Hẹn PV", 2]], { interviewDate: addDays(today, 1), interviewTime: "09:30" });
  staged(18, [["Đã PV", 9], ["Gửi offer", 6]], { offerDeadline: today, offerSalary: "15 triệu", offerDate: addDays(today, -6) });
  staged(25, [["Gửi offer", 8], ["Nhận offer", 4]], { startDate: addDays(today, 3) });
  // sắp hết thử việc / đã hết hạn chưa có kết quả
  staged(40, [["Đã nhận việc", 27]], { startDate: addDays(today, -27), probationEndDate: addDays(today, 3) });
  staged(52, [["Đã nhận việc", 45]], { startDate: addDays(today, -45), probationEndDate: addDays(today, -15) });
  staged(53, [["Đã nhận việc", 44], ["Qua thử việc", 10]], { startDate: addDays(today, -44), probationEndDate: addDays(today, -10) });
  staged(54, [["Đã nhận việc", 46], ["Không qua thử việc", 12]], { startDate: addDays(today, -46), probationEndDate: addDays(today, -12), reason: "Không đáp ứng yêu cầu công việc" });
  staged(3, []);
  staged(4, []);
  staged(20, [["Đạt sàng lọc", 18], ["Đã liên hệ", 15]]);

  // Mỗi vị trí mở đợt đủ muộn để số người nhận việc trong đợt hiện tại không vượt chỉ tiêu
  jobs.forEach((job, i) => {
    const own = candidates.filter((c) => c.jobId === job.id);
    const hired = own.filter((c) => c.status === "Đã nhận việc" || c.status === "Qua thử việc").sort((a, b) => b.receivedDate.localeCompare(a.receivedDate));
    const earliest = own.map((c) => c.receivedDate).sort()[0] ?? addDays(today, -MONTHS * 30);
    jobs[i] = { ...job, openedAt: hired.length > job.headcount ? addDays(hired[job.headcount].receivedDate, 1) : earliest };
  });

  return { jobs, candidates, activities };
}

const isSample = (id: string) => id.startsWith(SAMPLE_PREFIX);

export const hasSampleData = (data: Dataset) => data.candidates.some((c) => isSample(c.id));

/** Bỏ toàn bộ dữ liệu mẫu, giữ nguyên dữ liệu thật. */
export function withoutSample(data: Dataset): Dataset {
  return {
    ...data,
    jobs: data.jobs.filter((j) => !isSample(j.id)),
    candidates: data.candidates.filter((c) => !isSample(c.id)),
    activities: data.activities.filter((a) => !isSample(a.id) && !isSample(a.candidateId)),
    tasks: data.tasks.filter((t) => !isSample(t.candidateId)),
    interviews: data.interviews.filter((i) => !isSample(i.candidateId)),
  };
}

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function withSample(data: Dataset, today: string): Dataset {
  const base = withoutSample(data);
  const sample = sampleData(today);
  // vị trí mẫu trùng tên với vị trí đã có thì không tạo thêm: hồ sơ mẫu gắn vào vị trí đang có
  const reused = new Map<string, Job>();
  for (const job of sample.jobs) {
    const existing = base.jobs.find((j) => sameTitle(j.title, job.title));
    if (existing) reused.set(job.id, existing);
  }
  return {
    ...base,
    jobs: [...base.jobs, ...sample.jobs.filter((j) => !reused.has(j.id))],
    candidates: [
      ...base.candidates,
      ...sample.candidates.map((c) => {
        const job = reused.get(c.jobId);
        return job ? { ...c, jobId: job.id, jobTitle: job.title } : c;
      }),
    ],
    activities: [...base.activities, ...sample.activities],
  };
}
