/**
 * Mô hình dữ liệu phân hệ Nhà tuyển dụng.
 * Ngày: "YYYY-MM-DD". Thời điểm: "YYYY-MM-DD HH:mm:ss" theo giờ máy (như bản HTML,
 * để so sánh chuỗi khi gộp dữ liệu hai bên vẫn đúng). Ô trống là chuỗi rỗng.
 */
import type { ACTIVITY_TYPES, AI_GRADES, CHANNELS, JOB_STATUSES, Status } from "./constants";

export type { Status };
export type JobStatus = (typeof JOB_STATUSES)[number];
export type Channel = (typeof CHANNELS)[number];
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
  status: JobStatus;
};

export type Candidate = Entity & {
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
  reason: string;
  note: string;
  createdAt: string;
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
  /** Dòng cấu hình lạ trong sheet CaiDat. */
  extra?: { type: string; value: string }[];
};

export type Dataset = {
  jobs: Job[];
  candidates: Candidate[];
  activities: Activity[];
  templates: MessageTemplate[];
  settings: Settings;
};
