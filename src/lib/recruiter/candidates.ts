/** Quy tắc nghiệp vụ khi thay đổi hồ sơ ứng viên — dùng chung cho mọi cài đặt RecruiterStore. */
import { DEFAULT_PROBATION_DAYS, isTerminal } from "./constants";
import { addDays } from "./dates";
import type { Activity, ActivityType, Candidate, Status } from "./types";

/** Thứ tự các dòng nhật ký được ghi trong cùng một giây. */
const SAME_SECOND_ORDER: Record<ActivityType, number> = { created: 0, update: 1, note: 2, message: 3, contact: 3, interview: 3, status: 4 };

/** Dòng nhật ký còn hiệu lực: bỏ các dòng của thao tác đã hoàn tác. Mọi phép tính từ nhật ký phải đi qua đây. */
export const liveActivities = <T extends { voided?: boolean }>(list: T[]): T[] => (list.some((a) => a.voided) ? list.filter((a) => !a.voided) : list);

export const compareActivities = (a: Activity, b: Activity) =>
  a.at.localeCompare(b.at) || SAME_SECOND_ORDER[a.type] - SAME_SECOND_ORDER[b.type];

/** Đổi trạng thái, tự điền ngày offer / ngày nhận việc và lý do. */
export function applyStatus(candidate: Candidate, status: Status, note: string, today: string, probationDays = DEFAULT_PROBATION_DAYS): Candidate {
  const next = { ...candidate, status };
  if (status === "Gửi offer" && !next.offerDate) next.offerDate = today;
  if (status === "Đã nhận việc" && !next.startDate) next.startDate = today;
  if (status === "Đã nhận việc" && !next.probationEndDate && probationDays > 0) next.probationEndDate = addDays(next.startDate, probationDays);
  if (isTerminal(status) && note) next.reason = note;
  return next;
}

/** Nhãn các trường người dùng sửa được, dùng khi ghi nhật ký "Cập nhật". */
const FIELD_LABELS: Partial<Record<keyof Candidate, string>> = {
  fullName: "Họ tên",
  phone: "SĐT",
  email: "Email",
  jobId: "Vị trí",
  source: "Nguồn",
  owner: "Phụ trách",
  receivedDate: "Ngày nhận CV",
  aiScore: "Điểm AI",
  aiGrade: "Xếp loại",
  yearsExp: "Số năm kinh nghiệm",
  skills: "Kỹ năng",
  recentCompany: "Công ty gần nhất",
  aiSummary: "Tóm tắt",
  strengths: "Điểm mạnh",
  toClarify: "Cần làm rõ",
  requirementCheck: "Đánh giá yêu cầu",
  interviewQuestions: "Câu hỏi PV",
  hrNote: "Nhận xét HR",
  cvFileName: "Tên file CV",
  cvLink: "Link CV",
  interviewDate: "Ngày PV",
  interviewTime: "Giờ PV",
  interviewPlace: "Địa điểm PV",
  interviewer: "Người phỏng vấn",
  interviewResult: "Kết quả PV",
  offerDate: "Ngày gửi offer",
  offerSalary: "Mức lương offer",
  offerDeadline: "Hạn phản hồi",
  startDate: "Ngày nhận việc",
  reason: "Lý do",
  note: "Ghi chú",
  expectedSalary: "Lương mong muốn",
  probationEndDate: "Hạn thử việc",
  probationNote: "Ghi chú thử việc",
  consentStatus: "Đồng ý xử lý dữ liệu",
  consentDate: "Ngày xác nhận đồng ý",
  consentNote: "Ghi chú đồng ý",
};

/** Hạn thử việc: ngày đã nhập, nếu chưa có thì ngày nhận việc + số ngày thử việc mặc định; "" nếu chưa có ngày nhận việc. */
export function probationEndOf(candidate: Pick<Candidate, "probationEndDate" | "startDate">, days = DEFAULT_PROBATION_DAYS): string {
  return candidate.probationEndDate || (candidate.startDate && days > 0 ? addDays(candidate.startDate, days) : "");
}

export function changedFieldLabels(before: Candidate, after: Candidate): string[] {
  return (Object.keys(FIELD_LABELS) as (keyof Candidate)[])
    .filter((key) => before[key] !== after[key])
    .map((key) => FIELD_LABELS[key]!);
}
