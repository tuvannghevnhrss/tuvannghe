/**
 * Hàm thuần tính báo cáo (port từ computeReport() của bản HTML, giữ nguyên công thức).
 * Báo cáo theo nhóm ứng viên có ngày nhận CV trong kỳ, theo dõi họ đi được đến bước nào.
 */
import { liveActivities } from "./candidates";
import { allocateCosts, costOf } from "./costs";
import { isActiveStatus, MAIN_STATUSES, REACH, STAGE } from "./constants";
import { isSalaryReason, median } from "./salary";
import { daysBetween, parseDate, toIsoDate } from "./dates";
import { inCurrentWave } from "./jobs";
import type { Activity, Candidate, Dataset, Job, Status } from "./types";

export type ReportFilter = {
  from?: string;
  to?: string;
  jobId?: string;
  source?: string;
  owner?: string;
};

export type SpeedSegment = { label: string; days: number | null; count: number };

export type SourceRow = {
  source: string;
  cv: number;
  screened: number;
  interviewed: number;
  offered: number;
  accepted: number;
  declined: number;
  hired: number;
  avgAiScore: number | null;
  /** Đã qua thử việc. */
  probationPassed: number;
  /** Chi phí đã phân bổ cho nguồn trong kỳ (VND); null nếu nguồn không có khoản chi nào (khác với 0). */
  cost: number | null;
  costPerCv: number | null;
  costPerHire: number | null;
  costPerProbationPass: number | null;
};

export type PositionRow = {
  job: Job;
  need: number;
  cv: number;
  active: number;
  hired: number;
  /** Đã đủ chỉ tiêu (nhận việc ≥ cần tuyển). */
  done: boolean;
  /** Số ngày còn lại tới hạn tuyển; âm = quá hạn. */
  daysLeft: number | null;
  /** Trung vị lương mong muốn / lương offer (VND/tháng) của các hồ sơ trong đợt có số liệu. */
  expectedMedian: number | null;
  offerMedian: number | null;
};

export type StaffRow = {
  name: string;
  candidates: number;
  active: number;
  interviewed: number;
  hired: number;
  messages: number;
};

export type TrendRow = { key: string; cv: number; hired: number };

export type Report = {
  total: number;
  funnel: number[];
  screened: number;
  interviewed: number;
  offered: number;
  accepted: number;
  declined: number;
  hired: number;
  avgDaysToHire: number | null;
  probationPassed: number;
  probationFailed: number;
  /** Tổng chi phí đã phân bổ cho các hồ sơ trong báo cáo; null nếu không có khoản chi nào. */
  totalCost: number | null;
  /** Chi phí / người tuyển được, chỉ tính các nguồn có chi phí; null nếu chưa có. */
  costPerHire: number | null;
  /** Số hồ sơ Từ chối offer và số hồ sơ trong đó có lý do liên quan lương. */
  declinedOffers: number;
  declinedBySalary: number;
  /** Vòng PV đã có kết quả của các hồ sơ trong báo cáo: ứng viên đến / (đến + không đến). */
  attended: number;
  attendanceBase: number;
  /** Số vòng PV đã làm trung bình trên mỗi người nhận việc có dữ liệu vòng PV; null nếu chưa có. */
  avgRoundsPerHire: number | null;
  speed: SpeedSegment[];
  sources: SourceRow[];
  reasons: { status: Status; reason: string; count: number }[];
  positions: PositionRow[];
  staff: StaffRow[];
  trend: TrendRow[];
  trendByWeek: boolean;
};

const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

const UNKNOWN_SOURCE = "(không rõ)";
const UNASSIGNED = "(chưa giao)";

/** Mức cao nhất từng đạt, xét cả trạng thái hiện tại và lịch sử. */
export function reachOf(candidate: Candidate, history: Activity[]): number {
  let max = REACH[candidate.status] ?? -1;
  for (const a of history) if (a.toStatus) max = Math.max(max, REACH[a.toStatus]);
  return Math.max(max, 0);
}

/** Ngày đầu tiên đạt bước i (hoặc xa hơn). history phải được sắp theo thời gian. */
function stageDate(candidate: Candidate, history: Activity[], stage: number): string | null {
  if (stage === STAGE.received) return candidate.receivedDate || null;
  const hit = history.find((a) => a.toStatus && REACH[a.toStatus] >= stage);
  if (hit) return hit.at.slice(0, 10);
  return stage === STAGE.hired && candidate.startDate ? candidate.startDate : null;
}

const SEGMENTS: [from: number, to: number, label: string][] = [
  [STAGE.received, STAGE.screened, "Nhận CV → Đạt sàng lọc"],
  [STAGE.screened, STAGE.interviewScheduled, "Đạt sàng lọc → Hẹn PV"],
  [STAGE.interviewScheduled, STAGE.offered, "Hẹn PV → Gửi offer"],
  [STAGE.offered, STAGE.accepted, "Gửi offer → Nhận offer"],
  [STAGE.accepted, STAGE.hired, "Nhận offer → Đi làm"],
];

function indexHistory(activities: Activity[]) {
  const map = new Map<string, Activity[]>();
  for (const a of [...liveActivities(activities)].sort((x, y) => x.at.localeCompare(y.at))) {
    const list = map.get(a.candidateId);
    if (list) list.push(a);
    else map.set(a.candidateId, [a]);
  }
  return map;
}

/** Một ứng viên trong nhóm được báo cáo, kèm mức đã đạt và ngày đạt từng bước. */
export type CohortRow = {
  c: Candidate;
  reach: number;
  declinedOffer: boolean;
  date: (stage: number) => string | null;
};

/** Ứng viên có ngày nhận CV trong kỳ và khớp bộ lọc. */
export function buildCohort(data: Dataset, filter: ReportFilter): CohortRow[] {
  const { from, to, jobId, source, owner } = filter;
  const historyById = indexHistory(data.activities);
  return data.candidates
    .filter(
      (c) =>
        !c.hidden &&
        (!from || c.receivedDate >= from) &&
        (!to || c.receivedDate <= to) &&
        (!jobId || c.jobId === jobId) &&
        (!source || c.source === source) &&
        (!owner || c.owner === owner),
    )
    .map((c) => {
      const history = historyById.get(c.id) ?? [];
      return {
        c,
        reach: reachOf(c, history),
        declinedOffer: c.status === "Từ chối offer" || history.some((a) => a.toStatus === "Từ chối offer"),
        date: (stage: number) => stageDate(c, history, stage),
      };
    });
}

export function computeReport(data: Dataset, filter: ReportFilter, today: string): Report {
  const { from, to, jobId, owner } = filter;
  const candidates = data.candidates.filter((c) => !c.hidden);
  const hiddenIds = new Set(data.candidates.filter((c) => c.hidden).map((c) => c.id));

  const historyById = indexHistory(data.activities);
  const historyOf = (c: Candidate) => historyById.get(c.id) ?? [];

  const rows = buildCohort(data, filter);
  type Row = CohortRow;

  const countReached = (list: Row[], stage: number) => list.filter((x) => x.reach >= stage).length;
  // Từ chối rồi sau đó vẫn nhận thì không tính là từ chối
  const countDeclined = (list: Row[]) => list.filter((x) => x.declinedOffer && x.reach < STAGE.accepted).length;

  const funnel = MAIN_STATUSES.map((_, i) => countReached(rows, i));
  const { perCandidate: costByCandidate } = allocateCosts(data.sourceCosts ?? [], data.candidates);

  // phỏng vấn nhiều vòng (bỏ vòng đã hủy / đã ẩn; vòng chưa diễn ra chưa tính)
  const cohortIds = new Set(rows.map((x) => x.c.id));
  const roundsByCandidate = new Map<string, number>();
  let attended = 0;
  let noShow = 0;
  for (const i of data.interviews ?? []) {
    if (i.hidden || !cohortIds.has(i.candidateId)) continue;
    if (i.status === "Đã PV") {
      attended++;
      roundsByCandidate.set(i.candidateId, (roundsByCandidate.get(i.candidateId) ?? 0) + 1);
    } else if (i.status === "Ứng viên không đến") noShow++;
  }
  const hiredRounds = rows.filter((x) => x.reach >= STAGE.hired && roundsByCandidate.has(x.c.id)).map((x) => roundsByCandidate.get(x.c.id)!);

  const daysToHire = rows
    .filter((x) => x.reach >= STAGE.hired)
    .map((x) => daysBetween(x.c.receivedDate, x.date(STAGE.hired)))
    .filter((d): d is number => d != null && d >= 0);

  const speed = SEGMENTS.map(([a, b, label]) => ({
    label,
    days: average(
      rows.map((x) => daysBetween(x.date(a), x.date(b))).filter((d): d is number => d != null && d >= 0),
    ),
    count: rows.filter((x) => x.date(a) && x.date(b)).length,
  }));

  /* ---- Theo nguồn ---- */
  const bySource = new Map<string, Row[]>();
  for (const x of rows) {
    const key = x.c.source || UNKNOWN_SOURCE;
    const list = bySource.get(key);
    if (list) list.push(x);
    else bySource.set(key, [x]);
  }
  const sources: SourceRow[] = [...bySource]
    .map(([key, list]) => {
      const cost = costOf(list, costByCandidate);
      const hired = countReached(list, STAGE.hired);
      const passed = countReached(list, STAGE.probation);
      return {
      source: key,
      cv: list.length,
      screened: countReached(list, STAGE.screened),
      interviewed: countReached(list, STAGE.interviewed),
      offered: countReached(list, STAGE.offered),
      accepted: countReached(list, STAGE.accepted),
      declined: countDeclined(list),
      hired,
      avgAiScore: average(list.map((x) => x.c.aiScore).filter((s): s is number => s != null)),
      probationPassed: passed,
      cost,
      costPerCv: cost == null ? null : cost / list.length,
      costPerHire: cost != null && hired ? cost / hired : null,
      costPerProbationPass: cost != null && passed ? cost / passed : null,
      };
    })
    .sort((a, b) => b.hired - a.hired || b.cv - a.cv);

  /* ---- Lý do loại / từ chối ---- */
  const reasonMap = new Map<string, { status: Status; reason: string; count: number }>();
  for (const { c } of rows) {
    if (c.status !== "Loại" && c.status !== "Từ chối offer" && c.status !== "Không nhận việc" && c.status !== "Không qua thử việc") continue;
    const reason = c.reason.trim() || "(không ghi lý do)";
    const key = `${c.status}|${reason}`;
    const item = reasonMap.get(key) ?? { status: c.status, reason, count: 0 };
    item.count += 1;
    reasonMap.set(key, item);
  }
  const reasons = [...reasonMap.values()].sort((a, b) => b.count - a.count);

  const costed = sources.filter((s) => s.cost != null);
  const totalCost = costed.length ? costed.reduce((sum, s) => sum + (s.cost ?? 0), 0) : null;
  const costedHired = costed.reduce((sum, s) => sum + s.hired, 0);

  const declined = rows.filter((x) => x.c.status === "Từ chối offer");

  /* ---- Theo vị trí (đợt tuyển hiện tại) ---- */
  const positions: PositionRow[] = data.jobs
    .filter((j) => !j.hidden && (!jobId || j.id === jobId))
    .map((job) => {
      const list = candidates.filter((c) => c.jobId === job.id && inCurrentWave(c, job));
      // người nghỉ trong thử việc không còn giữ chỉ tiêu
      const hired = list.filter((c) => reachOf(c, historyOf(c)) >= STAGE.hired && c.status !== "Không nhận việc" && c.status !== "Không qua thử việc").length;
      const left = job.deadline ? daysBetween(today, job.deadline) : null;
      return {
        job,
        need: job.headcount || 0,
        cv: list.length,
        active: list.filter((c) => isActiveStatus(c.status)).length,
        hired,
        done: (job.headcount || 0) > 0 && hired >= job.headcount,
        daysLeft: left == null ? null : Math.round(left),
        expectedMedian: median(list.map((c) => c.expectedSalaryValue).filter((v): v is number => v != null)),
        offerMedian: median(list.map((c) => c.offerSalaryValue).filter((v): v is number => v != null)),
      };
    })
    .filter((p) => p.job.status !== "Đã đóng" || p.cv > 0);

  /* ---- Theo nhân viên ---- */
  const staffMap = new Map<string, StaffRow>();
  const staffRow = (name: string) => {
    let row = staffMap.get(name);
    if (!row) {
      row = { name, candidates: 0, active: 0, interviewed: 0, hired: 0, messages: 0 };
      staffMap.set(name, row);
    }
    return row;
  };
  for (const x of rows) {
    const row = staffRow(x.c.owner || UNASSIGNED);
    row.candidates += 1;
    if (isActiveStatus(x.c.status)) row.active += 1;
    if (x.reach >= STAGE.interviewed) row.interviewed += 1;
    if (x.reach >= STAGE.hired) row.hired += 1;
  }
  // Tin đã gửi tính theo ngày gửi và người gửi
  for (const a of liveActivities(data.activities)) {
    if (a.type !== "message" || hiddenIds.has(a.candidateId)) continue;
    const day = a.at.slice(0, 10);
    if ((from && day < from) || (to && day > to)) continue;
    const name = a.by || UNASSIGNED;
    if (owner && name !== owner) continue;
    staffRow(name).messages += 1;
  }
  const staff = [...staffMap.values()].sort((a, b) => b.candidates - a.candidates);

  /* ---- Xu hướng: theo tuần nếu kỳ ≤ 62 ngày, ngược lại theo tháng ---- */
  const span = from && to ? (daysBetween(from, to) ?? 999) : 999;
  const trendByWeek = span <= 62;
  const trendMap = new Map<string, TrendRow>();
  for (const x of rows) {
    const received = parseDate(x.c.receivedDate);
    if (!received) continue;
    let key = x.c.receivedDate.slice(0, 7);
    if (trendByWeek) {
      const monday = new Date(received);
      monday.setDate(received.getDate() - ((received.getDay() + 6) % 7));
      key = toIsoDate(monday);
    }
    const row = trendMap.get(key) ?? { key, cv: 0, hired: 0 };
    row.cv += 1;
    if (x.reach >= STAGE.hired) row.hired += 1;
    trendMap.set(key, row);
  }

  return {
    total: rows.length,
    funnel,
    screened: funnel[STAGE.screened],
    interviewed: funnel[STAGE.interviewed],
    offered: funnel[STAGE.offered],
    accepted: funnel[STAGE.accepted],
    declined: countDeclined(rows),
    hired: funnel[STAGE.hired],
    avgDaysToHire: average(daysToHire),
    probationPassed: funnel[STAGE.probation],
    probationFailed: rows.filter((x) => x.c.status === "Không qua thử việc").length,
    totalCost,
    costPerHire: totalCost != null && costedHired ? totalCost / costedHired : null,
    declinedOffers: declined.length,
    declinedBySalary: declined.filter((x) => isSalaryReason(x.c.reason)).length,
    attended,
    attendanceBase: attended + noShow,
    avgRoundsPerHire: average(hiredRounds),
    speed,
    sources,
    reasons,
    positions,
    staff,
    trend: [...trendMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
    trendByWeek,
  };
}
