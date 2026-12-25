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

export type JobSummary = { index: number; job: string; points: number; known: number; max: number; unknown: string[] };

/** Tổng hợp theo từng nghề. Chỉ tính các dòng đã biết: "Chưa biết" là việc cần tìm hiểu, không phải "Không hợp". */
export function summarise(data: CompareData, criteria: Criterion[]): JobSummary[] {
  return data.jobs
    .map((job, index) => {
      const rated = criteria.map((item) => ({ label: item.label, rating: data.ratings[item.id]?.[index] ?? ("unknown" as Rating) }));
      const known = rated.filter((item) => item.rating !== "unknown").length;
      return {
        index,
        job: job.trim(),
        points: rated.reduce((sum, item) => sum + (RATINGS.find((r) => r.value === item.rating)?.points ?? 0), 0),
        known,
        max: known * 2,
        unknown: rated.filter((item) => item.rating === "unknown").map((item) => item.label),
      };
    })
    .filter((item) => item.job);
}

/** Số dòng phải biết ở mỗi nghề thì so sánh mới có nghĩa: ít nhất một nửa. */
export const minKnown = (criteriaCount: number) => Math.ceil(criteriaCount / 2);

/** Các nghề đang hợp nhất. Trả về rỗng khi còn nghề chưa đủ thông tin, để không đề cao nghề mới chấm vài dòng. */
export function bestJobs(summary: JobSummary[], criteriaCount: number): number[] {
  if (summary.length < 2 || summary.some((item) => item.known < minKnown(criteriaCount))) return [];
  const best = Math.max(...summary.map((item) => item.points / item.max));
  return best > 0 ? summary.filter((item) => item.points / item.max === best).map((item) => item.index) : [];
}

export const sameJob = (a: string, b: string) => a.trim().toLocaleLowerCase("vi") === b.trim().toLocaleLowerCase("vi");

/** Đổi danh sách nghề, giữ lại điểm đã chấm của nghề vẫn còn trong bảng. */
export function setCompareJobs(data: CompareData, jobs: string[]): CompareData {
  const next = emptyCompare();
  next.jobs = next.jobs.map((_, index) => jobs[index]?.trim().slice(0, MAX_JOB_LENGTH) ?? "");
  const from = next.jobs.map((job) => (job ? data.jobs.findIndex((old) => sameJob(old, job)) : -1));
  for (const [id, row] of Object.entries(data.ratings)) next.ratings[id] = from.map((index) => row[index] ?? "unknown");
  return next;
}

const DAY = 86_400_000;
const VIETNAM_OFFSET = 7 * 3_600_000;

const STEMS = {
  read: "Đọc 5 tin tuyển dụng nghề ",
  talk: "Nói chuyện với một người đang làm nghề ",
  try: "Làm thử một việc nhỏ của nghề ",
  decide: "Quyết định đi tiếp hay đổi hướng với nghề ",
} as const;
export type PlanKind = keyof typeof STEMS;

/** Việc này thuộc loại nào trong bốn việc tạo sẵn; null nếu người dùng tự thêm. */
export const planKind = (what: string): PlanKind | null =>
  (Object.keys(STEMS) as PlanKind[]).find((kind) => what.startsWith(STEMS[kind])) ?? null;

/** So cả dấu câu ngay sau tên nghề, để "Kế toán" không bị nhầm với "Kế toán trưởng". */
export const isPlanTaskOf = (what: string, job: string): boolean => {
  const kind = planKind(what);
  if (!kind) return false;
  const rest = what.slice(STEMS[kind].length);
  return rest.startsWith(`${job},`) || rest.startsWith(`${job}.`);
};

/** Bốn việc của kế hoạch 30 ngày. `stem` là phần đầu cố định để nhận ra việc đã tạo. */
export function buildPlan30(job: string, unknown: string[], now = new Date()) {
  const date = (days: number) => new Date(now.getTime() + VIETNAM_OFFSET + days * DAY).toISOString().slice(0, 10);
  const ask = unknown.length ? ` Hỏi rõ: ${unknown.slice(0, 3).join("; ")}.` : "";
  return [
    { days: 7, stem: STEMS.read + job, rest: ", ghi lại việc phải làm và yêu cầu lặp lại nhiều nhất." },
    { days: 14, stem: STEMS.talk + job, rest: `.${ask}` },
    { days: 21, stem: STEMS.try + job, rest: ", ghi lại lúc nào thấy hứng thú và lúc nào thấy nản." },
    { days: 30, stem: STEMS.decide + job, rest: ". Mở lại bảng so sánh và chấm lại từng dòng." },
  ].map((item) => ({ stem: item.stem, what: item.stem + item.rest, deadline: date(item.days) }));
}

/** Tách việc của nghề đang thử và việc còn lại từ nghề đã thử trước. Việc tự thêm luôn ở nhóm đang làm. */
export function splitPlan<T extends { what: string }>(actions: T[], job: string | null | undefined): { current: T[]; past: T[] } {
  const isPast = (item: T) => Boolean(job && planKind(item.what) && !isPlanTaskOf(item.what, job.trim()));
  return { current: actions.filter((item) => !isPast(item)), past: actions.filter(isPast) };
}

/** Mở bước Quyết định khi đã làm xong ba việc tìm hiểu, hoặc đã tới ngày 30. */
export function isDecisionOpen(current: { what: string; deadline: string; done: boolean }[], now = new Date()): boolean {
  const today = new Date(now.getTime() + VIETNAM_OFFSET).toISOString().slice(0, 10);
  const decide = current.find((item) => planKind(item.what) === "decide");
  if (decide && (decide.done || decide.deadline.slice(0, 10) <= today)) return true;
  const explore = current.filter((item) => item !== decide);
  return explore.length > 0 && explore.every((item) => item.done);
}
