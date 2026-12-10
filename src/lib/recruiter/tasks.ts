/** Việc cần làm / nhắc gọi lại: hàm thuần. */
import { addDays, parseDate } from "./dates";
import type { Activity, Task } from "./types";

/** Kết quả một lần liên hệ qua điện thoại; cũng là phần đầu nội dung dòng nhật ký "Liên hệ". */
export const CONTACT_RESULTS = ["Không nghe máy", "Hẹn gọi lại", "Đã trao đổi", "Sai số"] as const;
export type ContactResult = (typeof CONTACT_RESULTS)[number];

/** Hai kết quả cần hẹn ngày gọi lại. */
export const NEEDS_CALLBACK: readonly ContactResult[] = ["Không nghe máy", "Hẹn gọi lại"];

/** Từ số lần không nghe máy liên tiếp này thì gợi ý chuyển "Loại – Không liên lạc được". */
export const NO_ANSWER_LIMIT = 3;
export const UNREACHABLE_REASON = "Không liên lạc được";

export const contactContent = (result: ContactResult, note = "") => (note.trim() ? `${result}: ${note.trim()}` : result);

/** Số lần "Không nghe máy" liên tiếp gần nhất (một lần có kết quả khác thì đếm lại từ đầu). */
export function noAnswerStreak(activities: (Pick<Activity, "type" | "content" | "at"> & { voided?: boolean })[]): number {
  const contacts = activities.filter((a) => a.type === "contact" && !a.voided).sort((a, b) => a.at.localeCompare(b.at));
  let streak = 0;
  for (let i = contacts.length - 1; i >= 0; i--) {
    if (!contacts[i].content.startsWith("Không nghe máy")) break;
    streak++;
  }
  return streak;
}

/** Gợi ý ngày hẹn: ngày mai, 2 ngày nữa, thứ Hai tới (luôn sau hôm nay). */
export function callbackDates(today: string): { label: string; date: string }[] {
  const day = parseDate(today)?.getDay() ?? 1;
  const toMonday = (1 - day + 7) % 7 || 7;
  return [
    { label: "Ngày mai", date: addDays(today, 1) },
    { label: "2 ngày nữa", date: addDays(today, 2) },
    { label: "Thứ Hai tới", date: addDays(today, toMonday) },
  ];
}

const byDue = (a: Task, b: Task) => a.dueDate.localeCompare(b.dueDate) || a.dueTime.localeCompare(b.dueTime) || a.title.localeCompare(b.title, "vi");

export type TaskFilter = {
  /** "" = mọi người. */
  assignee?: string;
  from?: string;
  to?: string;
  includeDone?: boolean;
};

/** Lọc việc theo người, khoảng ngày hẹn; mặc định chỉ việc chưa xong, sắp theo hạn. */
export function filterTasks(tasks: Task[], filter: TaskFilter = {}): Task[] {
  return tasks
    .filter(
      (t) =>
        !t.hidden &&
        (filter.includeDone || !t.done) &&
        (!filter.assignee || t.assignee === filter.assignee) &&
        (!filter.from || t.dueDate >= filter.from) &&
        (!filter.to || t.dueDate <= filter.to),
    )
    .sort(byDue);
}

/** Việc của một người đến hạn hôm nay hoặc đã quá hạn. Việc không có ngày hẹn không tính. */
export function dueTasks(tasks: Task[], assignee: string, today: string): { overdue: Task[]; today: Task[] } {
  const mine = filterTasks(tasks, { assignee }).filter((t) => t.dueDate && t.dueDate <= today);
  return { overdue: mine.filter((t) => t.dueDate < today), today: mine.filter((t) => t.dueDate === today) };
}
