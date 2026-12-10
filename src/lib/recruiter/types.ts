/**
 * Mô hình dữ liệu phân hệ Nhà tuyển dụng.
 * Ngày: "YYYY-MM-DD". Thời điểm: "YYYY-MM-DD HH:mm:ss" theo giờ máy (như bản HTML,
 * để so sánh chuỗi khi gộp dữ liệu hai bên vẫn đúng). Ô trống là chuỗi rỗng.
 */
import type { ACTIVITY_TYPES, AI_GRADES, CHANNELS, CONSENT_STATUSES, INTERVIEW_KINDS, INTERVIEW_STATUSES, JOB_STATUSES, RECOMMENDATIONS, Status } from "./constants";

export type { Status };
export type JobStatus = (typeof JOB_STATUSES)[number];
export type Channel = (typeof CHANNELS)[number];
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];
export type AiGrade = (typeof AI_GRADES)[number] | "";
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Cột lạ trong file Excel (do người dùng tự thêm) — giữ lại để không mất khi xuất lại. */
export type ExtraColumns = Record<string, string | number | boolean>;

type Entity = {
  id: string;
  updatedAt: string;
  /** Xóa mềm: bản ghi vẫn còn để gộp dữ liệu không bị sống lại. */
  hidden: boolean;
  extra?: ExtraColumns;
};

export type Job = Entity & {
  title: string;
  department: string;
  headcount: number;
  deadline: string;
  /** Ngày mở đợt tuyển hiện tại (YYYY-MM-DD). Báo cáo tiến độ chỉ tính CV nhận từ ngày này. */
  openedAt: string;
  description: string;
  requirements: string;
  /** Tiêu chí chấm phỏng vấn của vị trí; trống = lấy từ yêu cầu bắt buộc + 3 tiêu chí chung. */
  interviewCriteria: string[];
  status: JobStatus;
};

export type Candidate = Entity & {
  /** Khóa nhận ra cùng một người ở nhiều hồ sơ ứng tuyển (xem people.ts). */
  personKey: string;
  fullName: string;
  phone: string;
  email: string;
  jobId: string;
  jobTitle: string;
  source: string;
  owner: string;
  status: Status;
  receivedDate: string;
  aiScore: number | null;
  aiGrade: AiGrade;
  yearsExp: string;
  skills: string;
  recentCompany: string;
  aiSummary: string;
  strengths: string;
  toClarify: string;
  requirementCheck: string;
  interviewQuestions: string;
  hrNote: string;
  cvFileName: string;
  cvLink: string;
  interviewDate: string;
  interviewTime: string;
  interviewPlace: string;
  interviewer: string;
  interviewResult: string;
  offerDate: string;
  offerSalary: string;
  offerDeadline: string;
  startDate: string;
  /** Hạn thử việc; trống thì tính từ ngày nhận việc + số ngày thử việc mặc định. */
  probationEndDate: string;
  probationNote: string;
  /** Đồng ý cho xử lý dữ liệu cá nhân. */
  consentStatus: ConsentStatus;
  consentDate: string;
  consentNote: string;
  /** Gia hạn lưu hồ sơ đến ngày này (YYYY-MM-DD); trống = theo thời hạn chung. */
  retentionUntil: string;
  /** Thời điểm đã ẩn danh hóa (không hoàn tác được); trống = chưa. */
  anonymizedAt: string;
  /** Mức lương ứng viên mong muốn, chữ như ứng viên/CV ghi (vd "15-18 triệu"). */
  expectedSalary: string;
  /** Số tiền VND/tháng tự tách từ chuỗi lương; null nếu không tách được. */
  expectedSalaryValue: number | null;
  offerSalaryValue: number | null;
  reason: string;
  note: string;
  createdAt: string;
};

export type InterviewKind = (typeof INTERVIEW_KINDS)[number];
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];
export type Recommendation = (typeof RECOMMENDATIONS)[number] | "";
export type InterviewScore = { criterion: string; score: number | null; note: string };

/** Một vòng phỏng vấn của một hồ sơ, kèm phiếu đánh giá. */
export type Interview = Entity & {
  candidateId: string;
  round: number;
  kind: InterviewKind;
  date: string;
  time: string;
  durationMin: number;
  /** Địa chỉ hoặc link họp online. */
  place: string;
  interviewers: string[];
  status: InterviewStatus;
  scores: InterviewScore[];
  overall: number | null;
  recommendation: Recommendation;
  comment: string;
  /** Tăng mỗi lần đổi lịch / hủy, để file .ics cập nhật đúng sự kiện cũ. */
  sequence: number;
};

/** Khoản chi tuyển dụng của một nguồn trong một tháng (có thể gắn một vị trí). */
export type SourceCost = Entity & {
  source: string;
  /** YYYY-MM */
  month: string;
  jobId: string;
  /** VND */
  amount: number;
  note: string;
};

/** Việc cần làm / nhắc gọi lại; có thể gắn với một ứng viên. */
export type Task = Entity & {
  candidateId: string;
  title: string;
  /** Ngày hẹn (YYYY-MM-DD), có thể để trống. */
  dueDate: string;
  dueTime: string;
  done: boolean;
  doneAt: string;
  /** Người thực hiện. */
  assignee: string;
  createdBy: string;
};

/** Nhật ký: chỉ thêm, không sửa. */
export type Activity = {
  id: string;
  candidateId: string;
  at: string;
  type: ActivityType;
  fromStatus: Status | "";
  toStatus: Status | "";
  content: string;
  by: string;
  /** Nội dung đã bị xóa khi ẩn danh hóa; khi gộp dữ liệu, bản đã xóa luôn thắng. */
  redacted: boolean;
  /** Dòng của một thao tác đã được hoàn tác: giữ lại để xem, nhưng không được tính vào báo cáo / thống kê. Khi gộp, bản đã hoàn tác luôn thắng. */
  voided: boolean;
  voidedAt: string;
  extra?: ExtraColumns;
};

export type MessageTemplate = Entity & {
  name: string;
  channel: Channel;
  subject: string;
  body: string;
  moveToStatus: Status | "";
};

export type Settings = {
  companyName: string;
  contactPhone: string;
  contactEmail: string;
  defaultPlace: string;
  sources: string[];
  staff: string[];
  /** "Tôi là" — riêng của từng máy, không ghi vào file Excel. */
  currentUserName: string;
  /** Lưu nội dung chữ của CV trong trình duyệt để chấm lại cho vị trí khác. */
  saveCvText: boolean;
  /** Số ngày thử việc mặc định. */
  probationDays: number;
  /** Thời hạn lưu hồ sơ (tháng) tính từ lần hoạt động cuối của người. */
  retentionMonths: number;
  /** Mẫu thư mời nhận việc (trống = dùng mẫu mặc định). */
  offerLetterTemplate: string;
  signerName: string;
  signerTitle: string;
  /** Logo công ty (data URL png/jpeg, tối đa 200 KB). Chỉ lưu trên máy này, không có trong file Excel. */
  logoDataUrl: string;
  /** Bộ ghép cột khi nhập từ Excel/CSV, theo tên nguồn: trường → tên cột. */
  importMappings: Record<string, Record<string, string>>;
  /** Dòng cấu hình lạ trong sheet CaiDat. */
  extra?: { type: string; value: string }[];
};

/** Nội dung chữ của CV (không phải file gốc), lưu cục bộ theo từng người. Không nằm trong Dataset. */
export type CvTextRecord = {
  personKey: string;
  text: string;
  fileName: string;
  /** Thời điểm lưu, dạng "YYYY-MM-DD HH:mm:ss". */
  savedAt: string;
};

export type Dataset = {
  jobs: Job[];
  candidates: Candidate[];
  activities: Activity[];
  templates: MessageTemplate[];
  tasks: Task[];
  interviews: Interview[];
  sourceCosts: SourceCost[];
  settings: Settings;
};
