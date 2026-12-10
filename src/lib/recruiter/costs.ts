/** Chi phí tuyển dụng theo nguồn: phân bổ về từng hồ sơ để báo cáo và bảng tự dựng cùng dùng. */
import type { Candidate, SourceCost } from "./types";

/** "MM/YYYY" hoặc "YYYY-MM" → "YYYY-MM"; "" nếu sai. */
export function parseMonth(input: string): string {
  const s = input.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2]);
  m = s.match(/^(\d{1,2})[/.-](\d{4})$/);
  return m ? valid(+m[2], +m[1]) : "";
}

const valid = (year: number, month: number) => (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, "0")}` : "");

export const formatMonth = (month: string) => (month ? `${month.slice(5)}/${month.slice(0, 4)}` : "");

/**
 * Mỗi khoản chi chia đều cho các hồ sơ cùng nguồn nhận CV trong tháng đó (nếu gắn vị trí thì chỉ các hồ sơ của vị trí đó).
 * Chia trên TOÀN BỘ hồ sơ chứ không chỉ nhóm đang báo cáo, nên lọc theo kỳ / vị trí chỉ lấy đúng phần của nhóm đó.
 * Khoản chi không có hồ sơ nào khớp thì chưa tính vào đâu (xem unallocated).
 */
export function allocateCosts(costs: SourceCost[], candidates: Candidate[]): { perCandidate: Map<string, number>; unallocated: SourceCost[] } {
  const perCandidate = new Map<string, number>();
  const unallocated: SourceCost[] = [];
  const live = candidates.filter((c) => !c.hidden);
  for (const cost of costs) {
    if (cost.hidden || !cost.amount) continue;
    const matches = live.filter(
      (c) => (c.source || "") === cost.source && c.receivedDate.slice(0, 7) === cost.month && (!cost.jobId || c.jobId === cost.jobId),
    );
    if (!matches.length) {
      unallocated.push(cost);
      continue;
    }
    const share = cost.amount / matches.length;
    for (const c of matches) perCandidate.set(c.id, (perCandidate.get(c.id) ?? 0) + share);
  }
  return { perCandidate, unallocated };
}

/** Tổng chi phí của một nhóm hồ sơ; null nếu không hồ sơ nào có chi phí (khác với 0). */
export function costOf(rows: { c: Pick<Candidate, "id"> }[], perCandidate: Map<string, number>): number | null {
  let total = 0;
  let any = false;
  for (const { c } of rows) {
    const v = perCandidate.get(c.id);
    if (v != null) {
      total += v;
      any = true;
    }
  }
  return any ? total : null;
}
