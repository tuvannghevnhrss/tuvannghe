/** Hằng số nghiệp vụ tuyển dụng — bám theo bản HTML tham chiếu. */

/** Trạng thái chính, theo đúng thứ tự phễu. */
export const MAIN_STATUSES = [
  "Mới",
  "Đạt sàng lọc",
  "Đã liên hệ",
  "Hẹn PV",
  "Đã PV",
  "Gửi offer",
  "Nhận offer",
  "Đã nhận việc",
  "Qua thử việc",
] as const;

export const TERMINAL_STATUSES = ["Loại", "Lưu pool", "Từ chối offer", "Không nhận việc", "Không qua thử việc"] as const;

/** Số ngày thử việc mặc định (tính từ ngày nhận việc). */
export const DEFAULT_PROBATION_DAYS = 60;

export const ALL_STATUSES = [...MAIN_STATUSES, ...TERMINAL_STATUSES] as const;

export type Status = (typeof ALL_STATUSES)[number];

/** Mức phễu cao nhất mà một trạng thái chứng minh là đã đạt tới (-1 = không chứng minh gì). */
export const REACH: Record<Status, number> = {
  "Mới": 0,
  "Đạt sàng lọc": 1,
  "Đã liên hệ": 2,
  "Hẹn PV": 3,
  "Đã PV": 4,
  "Gửi offer": 5,
  "Nhận offer": 6,
  "Đã nhận việc": 7,
  "Qua thử việc": 8,
  "Loại": -1,
  "Lưu pool": -1,
  "Từ chối offer": 5,
  "Không nhận việc": 6,
  // đã đi làm rồi mới nghỉ trong thử việc: vẫn tính là đã nhận việc
  "Không qua thử việc": 7,
};

/** Chỉ số bước trong phễu, dùng cho báo cáo. */
export const STAGE = {
  received: 0,
  screened: 1,
  contacted: 2,
  interviewScheduled: 3,
  interviewed: 4,
  offered: 5,
  accepted: 6,
  hired: 7,
  probation: 8,
} as const;

export const FUNNEL_LABELS = [
  "CV nhận",
  "Đạt sàng lọc",
  "Đã liên hệ",
  "Hẹn phỏng vấn",
  "Đã phỏng vấn",
  "Gửi offer",
  "Nhận offer",
  "Đã nhận việc",
  "Qua thử việc",
] as const;

export const JOB_STATUSES = ["Đang tuyển", "Tạm dừng", "Đã đóng"] as const;
export const CHANNELS = ["Email", "Zalo"] as const;
export const AI_GRADES = ["A", "B", "C"] as const;
export const ACTIVITY_TYPES = ["created", "status", "message", "update", "note", "contact", "interview"] as const;

/** Nhãn hiển thị — cũng là giá trị cột HanhDong trong file Excel. */
export const ACTIVITY_LABELS: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  created: "Tạo hồ sơ",
  status: "Đổi trạng thái",
  message: "Gửi tin",
  update: "Cập nhật",
  note: "Ghi chú",
  contact: "Liên hệ",
  interview: "Phỏng vấn",
};

export const INTERVIEW_KINDS = ["HR", "Chuyên môn", "Quản lý", "Khác"] as const;
export const INTERVIEW_STATUSES = ["Đã hẹn", "Đã PV", "Ứng viên không đến", "Hủy"] as const;
export const RECOMMENDATIONS = ["Đạt", "Cân nhắc", "Không đạt"] as const;
/** Tiêu chí chung thêm vào mọi phiếu đánh giá. */
export const INTERVIEW_COMMON_CRITERIA = ["Giao tiếp", "Thái độ", "Phù hợp văn hóa"] as const;

export const CONSENT_STATUSES = ["Đã đồng ý", "Chưa xác nhận", "Từ chối"] as const;
/** Thời hạn lưu hồ sơ cho chọn (tháng) và mặc định. */
export const RETENTION_OPTIONS = [6, 12, 24, 36] as const;
export const DEFAULT_RETENTION_MONTHS = 12;

export const DEFAULT_SOURCES = [
  "TopCV",
  "VietnamWorks",
  "CareerViet",
  "LinkedIn",
  "Facebook",
  "Website công ty",
  "Giới thiệu nội bộ",
  "Kho ứng viên",
  "Khác",
] as const;

export function isTerminal(status: Status): boolean {
  return (TERMINAL_STATUSES as readonly string[]).includes(status);
}

/** Còn đang trong quy trình: chưa kết thúc và chưa nhận việc. */
export function isActiveStatus(status: Status): boolean {
  return !isTerminal(status) && status !== "Đã nhận việc" && status !== "Qua thử việc";
}
