/**
 * "Người" ứng tuyển: một người có thể có nhiều hồ sơ ứng tuyển (mỗi hồ sơ một vị trí).
 * Hồ sơ cùng người được nhận ra bằng personKey: SĐT chuẩn hóa, nếu không có thì email, nếu không có thì chính id.
 */
import { liveActivities } from "./candidates";
import { normalizePhone } from "./pii";
import type { Activity, Candidate, Dataset, Job, Status } from "./types";

/** Số người hiện mỗi lần trên trang Kho ứng viên; "Xem thêm" hiện tiếp từng đợt chừng này. */
export const POOL_PAGE_SIZE = 100;

/** Nguồn gán cho hồ sơ tạo từ kho ứng viên. */
export const POOL_SOURCE = "Kho ứng viên";

/** Trạng thái hiện trong kho ứng viên theo mặc định: những người có thể mời lại. */
export const DEFAULT_POOL_STATUSES: Status[] = ["Lưu pool", "Loại", "Từ chối offer"];

export function personKeyOf(person: { phone: string; email: string; id: string }): string {
  const digits = normalizePhone(person.phone);
  // Excel hay làm mất số 0 đầu của SĐT: 912345678 và 0912345678 là cùng một người
  const phone = digits.length === 9 && !digits.startsWith("0") ? `0${digits}` : digits;
  if (phone.length >= 9) return `p:${phone}`;
  const email = person.email.trim().toLowerCase();
  return email ? `e:${email}` : `i:${person.id}`;
}

/** Hai thông tin liên hệ có thuộc cùng một người không (chỉ khi có SĐT hoặc email). */
export function samePerson(a: { phone: string; email: string }, b: { phone: string; email: string }): boolean {
  const ka = personKeyOf({ ...a, id: "a" });
  const kb = personKeyOf({ ...b, id: "b" });
  return !ka.startsWith("i:") && ka === kb;
}

/** Bù personKey cho hồ sơ chưa có (dữ liệu cũ, hoặc file nhập từ bản trước). Giữ nguyên hồ sơ đã có khóa. */
export function withPersonKeys<T extends { id: string; phone: string; email: string; personKey: string }>(candidates: T[]): T[] {
  if (candidates.every((c) => c.personKey)) return candidates;
  return candidates.map((c) => (c.personKey ? c : { ...c, personKey: personKeyOf(c) }));
}

export function fillPersonKeys(data: Dataset): Dataset {
  const candidates = withPersonKeys(data.candidates);
  return candidates === data.candidates ? data : { ...data, candidates };
}

export type Person = {
  key: string;
  name: string;
  phone: string;
  email: string;
  skills: string;
  yearsExp: string;
  recentCompany: string;
  /** Mới nhất trước. */
  applications: Candidate[];
  lastStatus: Status;
  lastReason: string;
  bestScore: number | null;
  /** Lần nhắn tin hoặc ghi nhận kết quả liên hệ gần nhất ("" nếu chưa có). */
  lastContactAt: string;
  /** Hoạt động gần nhất của người này, dùng tính thời hạn lưu hồ sơ. */
  lastActivityAt: string;
  sources: string[];
  hasCv: boolean;
};

const newest = (a: Candidate, b: Candidate) => b.receivedDate.localeCompare(a.receivedDate) || b.updatedAt.localeCompare(a.updatedAt);
const firstText = (list: Candidate[], pick: (c: Candidate) => string) => list.map(pick).find((v) => v.trim()) ?? "";

/** Gộp hồ sơ ứng tuyển (chưa ẩn) theo người. cvKeys: các personKey đang có nội dung CV đã lưu. */
export function buildPeople(candidates: Candidate[], activities: Activity[], cvKeys: Set<string> = new Set()): Person[] {
  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) {
    if (c.hidden) continue;
    const key = c.personKey || personKeyOf(c);
    const list = groups.get(key);
    if (list) list.push(c);
    else groups.set(key, [c]);
  }

  const contactAt = new Map<string, string>();
  const activityAt = new Map<string, string>();
  for (const a of liveActivities(activities)) {
    if (a.at > (activityAt.get(a.candidateId) ?? "")) activityAt.set(a.candidateId, a.at);
    if ((a.type === "message" || a.type === "contact") && a.at > (contactAt.get(a.candidateId) ?? "")) contactAt.set(a.candidateId, a.at);
  }
  const latest = (apps: Candidate[], source: Map<string, string>) =>
    apps.reduce((best, c) => (source.get(c.id) ?? "") > best ? (source.get(c.id) as string) : best, "");

  return [...groups].map(([key, apps]) => {
    const applications = [...apps].sort(newest);
    const top = applications[0];
    const scores = applications.map((c) => c.aiScore).filter((s): s is number => s != null);
    return {
      key,
      name: firstText(applications, (c) => c.fullName),
      phone: firstText(applications, (c) => c.phone),
      email: firstText(applications, (c) => c.email),
      skills: firstText(applications, (c) => c.skills),
      yearsExp: firstText(applications, (c) => c.yearsExp),
      recentCompany: firstText(applications, (c) => c.recentCompany),
      applications,
      lastStatus: top.status,
      lastReason: top.reason,
      bestScore: scores.length ? Math.max(...scores) : null,
      lastContactAt: latest(applications, contactAt),
      lastActivityAt: [latest(applications, activityAt), ...applications.map((c) => c.updatedAt)].sort().at(-1) ?? "",
      sources: [...new Set(applications.map((c) => c.source).filter(Boolean))],
      hasCv: cvKeys.has(key),
    };
  });
}

export type PeopleFilter = {
  query: string;
  /** Rỗng = mọi trạng thái cuối. */
  statuses: Status[];
  source: string;
  /** Lọc theo ngày ứng tuyển gần nhất. */
  from: string;
  to: string;
};

export const DEFAULT_PEOPLE_FILTER: PeopleFilter = { query: "", statuses: DEFAULT_POOL_STATUSES, source: "", from: "", to: "" };

export function filterPeople(people: Person[], filter: PeopleFilter): Person[] {
  const query = filter.query.trim().toLowerCase();
  const digits = /^[\d\s.+()-]+$/.test(query) ? normalizePhone(query) : "";
  return people
    .filter((p) => {
      const received = p.applications[0].receivedDate;
      return (
        (!filter.statuses.length || filter.statuses.includes(p.lastStatus)) &&
        (!filter.source || p.sources.includes(filter.source)) &&
        (!filter.from || received >= filter.from) &&
        (!filter.to || received <= filter.to) &&
        (!query ||
          [p.name, p.phone, p.email, p.skills, p.recentCompany, p.lastReason].join(" ").toLowerCase().includes(query) ||
          (!!digits && normalizePhone(p.phone).includes(digits)))
      );
    })
    .sort((a, b) => b.applications[0].receivedDate.localeCompare(a.applications[0].receivedDate) || a.name.localeCompare(b.name, "vi"));
}

/** Thông tin cá nhân sao chép sang hồ sơ ứng tuyển mới (không mang theo đánh giá AI của vị trí cũ). */
export function applicationDraft(person: Person, job: Job, owner: string, today: string): Partial<Candidate> {
  const base = person.applications[0];
  return {
    fullName: person.name,
    phone: person.phone,
    email: person.email,
    skills: person.skills,
    yearsExp: person.yearsExp,
    recentCompany: person.recentCompany,
    cvLink: base.cvLink,
    cvFileName: base.cvFileName,
    jobId: job.id,
    jobTitle: job.title,
    source: POOL_SOURCE,
    owner,
    receivedDate: today,
    status: "Mới",
  };
}
