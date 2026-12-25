/* dữ liệu nhận từ PlanTab */
export interface Action {
  id: string;
  what: string;
  who?: string;
  deadline: string;
  done: boolean;
}

/** Thanh tiến độ của kế hoạch: đã xong bao nhiêu việc. */
export default function GanttMini({ actions }: { actions: Action[] }) {
  if (!actions.length) return null;
  const done = actions.filter((action) => action.done).length;

  return (
    <div>
      <p className="mb-2 font-bold">
        Đã xong {done}/{actions.length} việc
      </p>
      <div className="h-3 rounded-full bg-line">
        <div className="h-3 rounded-full bg-brand-green transition-all" style={{ width: `${(done / actions.length) * 100}%` }} />
      </div>
    </div>
  );
}
