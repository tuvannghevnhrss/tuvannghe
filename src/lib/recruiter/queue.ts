/**
 * Hàng chờ phân tích CV: kiểu dữ liệu và quy tắc khôi phục / dọn dẹp (hàm thuần).
 * Hàng chờ được lưu trong IndexedDB của trình duyệt (theo từng tài khoản); chỉ lưu nội dung chữ đã đọc, không lưu file gốc,
 * và không nằm trong file sao lưu Excel.
 */
import type { ReviewForm } from "./analysis";
import type { AiResult } from "./schema";

export type QueueStatus = "reading" | "waiting" | "analyzing" | "done" | "error" | "saved";

export const QUEUE_STATUSES: readonly QueueStatus[] = ["reading", "waiting", "analyzing", "done", "error", "saved"];

export type QueueContextInfo = { jobId: string; source: string; owner: string; receivedDate: string };

export type QueueItem = QueueContextInfo & {
  id: string;
  fileName: string;
  text: string;
  contact: { email: string; phone: string };
  status: QueueStatus;
  error: string;
  /** Mã lỗi của lần phân tích gần nhất (vd MODEL_NOT_FOUND). */
  errorCode: string;
  paste: string;
  result: AiResult | null;
  form: ReviewForm | null;
  savedId: string;
  /** Khóa người nếu CV lấy từ kho ứng viên (chấm lại cho vị trí khác), "" nếu là CV mới. */
  personKey: string;
  /** Hồ sơ đã có (nhập từ file) cần được cập nhật kết quả chấm thay vì tạo mới; "" nếu không. */
  candidateId: string;
  /** Thời điểm thêm vào hàng chờ (ms). */
  createdAt: number;
  /** Thời điểm đã lưu thành hồ sơ (ms), 0 nếu chưa. */
  savedAt: number;
};

const HOUR = 3_600_000;
/** CV đã lưu thành hồ sơ tự rời hàng chờ sau thời gian này. */
export const QUEUE_SAVED_TTL_MS = 24 * HOUR;
/** CV chưa lưu quá lâu thì hỏi người dùng có xóa không. */
export const QUEUE_STALE_MS = 7 * 24 * HOUR;

export const INTERRUPTED_READ = "Chưa đọc xong file thì trang bị tải lại. Hãy tải lại file này.";

const text = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** Dựng lại một bản ghi đọc từ IndexedDB; null nếu không dùng được. */
function revive(raw: unknown, now: number): QueueItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  const contact = (r.contact ?? {}) as Record<string, unknown>;
  return {
    id: r.id,
    jobId: text(r.jobId),
    source: text(r.source),
    owner: text(r.owner),
    receivedDate: text(r.receivedDate),
    fileName: text(r.fileName),
    text: text(r.text),
    contact: { email: text(contact.email), phone: text(contact.phone) },
    status: QUEUE_STATUSES.includes(r.status as QueueStatus) ? (r.status as QueueStatus) : "error",
    error: text(r.error),
    errorCode: text(r.errorCode),
    paste: text(r.paste),
    result: (r.result as AiResult | null) ?? null,
    form: (r.form as ReviewForm | null) ?? null,
    savedId: text(r.savedId),
    personKey: text(r.personKey),
    candidateId: text(r.candidateId),
    createdAt: num(r.createdAt, now),
    savedAt: num(r.savedAt, 0),
  };
}

export type Restored = {
  items: QueueItem[];
  /** Mục đã bị sửa khi khôi phục, cần ghi lại. */
  changed: string[];
  /** Mục hết hạn, cần xóa khỏi kho. */
  expired: string[];
};

/**
 * Khôi phục hàng chờ khi mở lại trang:
 * - "đang phân tích" → "chờ AI" (lời gọi cũ đã mất);
 * - "đang đọc" → lỗi, vì file gốc không được lưu;
 * - "xong" mà thiếu kết quả → "chờ AI";
 * - mục đã lưu quá 24 giờ bị bỏ.
 */
export function restoreQueue(records: unknown[], now: number): Restored {
  const items: QueueItem[] = [];
  const changed: string[] = [];
  const expired: string[] = [];

  for (const record of records) {
    const item = revive(record, now);
    if (!item) continue;

    if (item.status === "saved") {
      if (!item.savedAt) {
        item.savedAt = now;
        changed.push(item.id);
      } else if (now - item.savedAt > QUEUE_SAVED_TTL_MS) {
        expired.push(item.id);
        continue;
      }
    } else if (item.status === "analyzing") {
      item.status = "waiting";
      changed.push(item.id);
    } else if (item.status === "reading") {
      item.status = "error";
      item.error = INTERRUPTED_READ;
      changed.push(item.id);
    } else if (item.status === "done" && (!item.result || !item.form)) {
      item.status = "waiting";
      changed.push(item.id);
    }
    items.push(item);
  }
  return { items: items.sort((a, b) => a.createdAt - b.createdAt), changed, expired };
}

/** Mục chưa lưu nằm trong hàng chờ quá 7 ngày. */
export const staleItems = (items: QueueItem[], now: number) =>
  items.filter((i) => i.status !== "saved" && now - i.createdAt > QUEUE_STALE_MS);

/** Còn lời gọi đang chạy (đọc file hoặc chờ AI): rời trang sẽ làm mất kết quả đang chờ. */
export const isQueueBusy = (items: QueueItem[]) => items.some((i) => i.status === "reading" || i.status === "analyzing");
