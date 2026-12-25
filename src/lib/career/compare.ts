/** Bảng so sánh 3 nghề và kế hoạch thử nghề 30 ngày. Dùng chung cho giao diện và API. */

export const RATINGS = [
  { value: "fit", label: "Hợp", points: 2 },
  { value: "ok", label: "Tạm", points: 1 },
  { value: "no", label: "Không hợp", points: 0 },
  { value: "unknown", label: "Chưa biết", points: 0 },
] as const;

export type Rating = (typeof RATINGS)[number]["value"];
export type Criterion = { id: string; label: string };
export type CompareData = { jobs: string[]; ratings: Record<string, Rating[]> };

export const JOB_COUNT = 3;
const MAX_JOB_LENGTH = 80;
const MAX_CRITERIA = 12;

export const emptyCompare = (): CompareData => ({ jobs: Array(JOB_COUNT).fill(""), ratings: {} });

export function buildCriteria(topValues: Criterion[]): Criterion[] {
  return [
    { id: "interest", label: "Tôi thích việc hằng ngày của nghề này" },
    ...topValues.slice(0, 3).map((item) => ({ id: `value:${item.id}`, label: `Có được điều tôi cần: ${item.label}` })),
    { id: "skills", label: "Dùng được kỹ năng tôi đang có" },
    { id: "study", label: "Thời gian và chi phí học phù hợp" },
    { id: "income", label: "Thu nhập đủ cho nhu cầu của tôi" },
    { id: "family", label: "Phù hợp với gia đình và nơi ở" },
  ];
}

const isRating = (value: unknown): value is Rating => RATINGS.some((item) => item.value === value);

/** Đọc dữ liệu từ DB hoặc từ trình duyệt; phần sai định dạng được bỏ qua. */
export function parseCompare(raw: unknown): CompareData {
  const data = emptyCompare();
  if (!raw || typeof raw !== "object") return data;
  const { jobs, ratings } = raw as { jobs?: unknown; ratings?: unknown };
  if (Array.isArray(jobs)) {
    data.jobs = data.jobs.map((_, index) => (typeof jobs[index] === "string" ? jobs[index].trim().slice(0, MAX_JOB_LENGTH) : ""));
  }
  if (ratings && typeof ratings === "object") {
    for (const [id, row] of Object.entries(ratings).slice(0, MAX_CRITERIA)) {
      if (Array.isArray(row)) data.ratings[id.slice(0, 80)] = data.jobs.map((_, index) => (isRating(row[index]) ? row[index] : "unknown"));
    }
  }
  return data;
}

export type JobSummary = { index: number; job: string; points: number; unknown: string[] };

/** Tổng hợp theo từng nghề. "Chưa biết" không bị tính là "Không hợp" mà thành việc cần tìm hiểu. */
export function summarise(data: CompareData, criteria: Criterion[]): JobSummary[] {
  return data.jobs
    .map((job, index) => {
      const rated = criteria.map((item) => ({ label: item.label, rating: data.ratings[item.id]?.[index] ?? ("unknown" as Rating) }));
      return {
        index,
        job: job.trim(),
        points: rated.reduce((sum, item) => sum + (RATINGS.find((r) => r.value === item.rating)?.points ?? 0), 0),
        unknown: rated.filter((item) => item.rating === "unknown").map((item) => item.label),
      };
    })
    .filter((item) => item.job);
}

const DAY = 86_400_000;
const VIETNAM_OFFSET = 7 * 3_600_000;

/** Bốn việc của kế hoạch 30 ngày. `stem` là phần đầu cố định để không tạo trùng khi bấm lại. */
export function buildPlan30(job: string, unknown: string[], now = new Date()) {
  const date = (days: number) => new Date(now.getTime() + VIETNAM_OFFSET + days * DAY).toISOString().slice(0, 10);
  const ask = unknown.length ? ` Hỏi rõ: ${unknown.slice(0, 3).join("; ")}.` : "";
  return [
    { days: 7, stem: `Đọc 5 tin tuyển dụng nghề ${job}`, rest: ", ghi lại việc phải làm và yêu cầu lặp lại nhiều nhất." },
    { days: 14, stem: `Nói chuyện với một người đang làm nghề ${job}`, rest: `.${ask}` },
    { days: 21, stem: `Làm thử một việc nhỏ của nghề ${job}`, rest: ", ghi lại lúc nào thấy hứng thú và lúc nào thấy nản." },
    { days: 30, stem: `Quyết định đi tiếp hay đổi hướng với nghề ${job}`, rest: ". Mở lại bảng so sánh và chấm lại từng dòng." },
  ].map((item) => ({ stem: item.stem, what: item.stem + item.rest, deadline: date(item.days) }));
}
