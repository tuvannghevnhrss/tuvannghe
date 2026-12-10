/** Gộp hai bộ dữ liệu theo id + updatedAt (port từ merge() của bản HTML). */
import { compareActivities } from "./candidates";
import type { Activity, Dataset, Settings } from "./types";

type Versioned = { id: string; updatedAt: string };

/** Bản mới hơn thắng; bằng nhau thì lấy bản local. */
function mergeById<T extends Versioned>(base: T[], local: T[]): T[] {
  const map = new Map(base.map((r) => [r.id, r]));
  for (const r of local) {
    const b = map.get(r.id);
    if (!b || r.updatedAt >= b.updatedAt) map.set(r.id, r);
  }
  return [...map.values()];
}

/** Nhật ký chỉ thêm: hợp theo id, sắp theo thời gian. */
function mergeActivities(base: Activity[], local: Activity[]): Activity[] {
  const map = new Map(base.map((r) => [r.id, r]));
  for (const r of local) {
    const have = map.get(r.id);
    if (!have || (r.redacted && !have.redacted)) map.set(r.id, r);
  }
  return [...map.values()].sort(compareActivities);
}

export type MergeOptions = {
  /** Cài đặt trên máy này đã được sửa kể từ lần sao lưu/nhập gần nhất → giữ bản của máy. */
  preferLocalSettings?: boolean;
};

/**
 * @param base  dữ liệu từ file
 * @param local dữ liệu đang có trên máy
 */
export function mergeDatasets(base: Dataset, local: Dataset, options: MergeOptions = {}): Dataset {
  const settings: Settings = options.preferLocalSettings ? local.settings : base.settings;
  return {
    jobs: mergeById(base.jobs, local.jobs),
    candidates: mergeById(base.candidates, local.candidates),
    templates: mergeById(base.templates, local.templates),
    tasks: mergeById(base.tasks, local.tasks),
    interviews: mergeById(base.interviews, local.interviews),
    sourceCosts: mergeById(base.sourceCosts, local.sourceCosts),
    activities: mergeActivities(base.activities, local.activities),
    // "Tôi là" luôn là của máy này
    settings: { ...settings, currentUserName: local.settings.currentUserName, logoDataUrl: local.settings.logoDataUrl },
  };
}
