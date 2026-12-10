/** Zod schema cho từng entity và cho kết quả AI. */
import { z } from "zod";
import { ACTIVITY_TYPES, AI_GRADES, ALL_STATUSES, CHANNELS, CONSENT_STATUSES, DEFAULT_PROBATION_DAYS, DEFAULT_RETENTION_MONTHS, INTERVIEW_KINDS, INTERVIEW_STATUSES, JOB_STATUSES, RECOMMENDATIONS } from "./constants";

const status = z.enum(ALL_STATUSES);
const statusOrEmpty = z.union([status, z.literal("")]);
const text = z.string().default("");
const extra = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional();

const entity = {
  id: z.string().min(1),
  updatedAt: text,
  hidden: z.boolean().default(false),
  extra,
};

export const jobSchema = z.object({
  ...entity,
  title: text,
  department: text,
  headcount: z.number().int().min(0).default(1),
  deadline: text,
  openedAt: text,
  description: text,
  requirements: text,
  interviewCriteria: z.array(z.string()).default([]),
  status: z.enum(JOB_STATUSES).default("Đang tuyển"),
});

export const candidateSchema = z.object({
  ...entity,
  personKey: text,
  fullName: text,
  phone: text,
  email: text,
  jobId: text,
  jobTitle: text,
  source: text,
  owner: text,
  status: status.default("Mới"),
  receivedDate: text,
  aiScore: z.number().nullable().default(null),
  aiGrade: z.union([z.enum(AI_GRADES), z.literal("")]).default(""),
  yearsExp: text,
  skills: text,
  recentCompany: text,
  aiSummary: text,
  strengths: text,
  toClarify: text,
  requirementCheck: text,
  interviewQuestions: text,
  hrNote: text,
  cvFileName: text,
  cvLink: text,
  interviewDate: text,
  interviewTime: text,
  interviewPlace: text,
  interviewer: text,
  interviewResult: text,
  offerDate: text,
  offerSalary: text,
  offerDeadline: text,
  startDate: text,
  probationEndDate: text,
  probationNote: text,
  consentStatus: z.enum(CONSENT_STATUSES).default("Chưa xác nhận"),
  consentDate: text,
  consentNote: text,
  retentionUntil: text,
  anonymizedAt: text,
  expectedSalary: text,
  expectedSalaryValue: z.number().nullable().default(null),
  offerSalaryValue: z.number().nullable().default(null),
  reason: text,
  note: text,
  createdAt: text,
});

export const activitySchema = z.object({
  id: z.string().min(1),
  candidateId: z.string(),
  at: text,
  type: z.enum(ACTIVITY_TYPES),
  fromStatus: statusOrEmpty.default(""),
  toStatus: statusOrEmpty.default(""),
  content: text,
  by: text,
  redacted: z.boolean().default(false),
  voided: z.boolean().default(false),
  voidedAt: text,
  extra,
});

export const templateSchema = z.object({
  ...entity,
  name: text,
  channel: z.enum(CHANNELS).default("Email"),
  subject: text,
  body: text,
  moveToStatus: statusOrEmpty.default(""),
});

const rating = z.number().int().min(1).max(5).nullable().default(null);

export const interviewSchema = z.object({
  ...entity,
  candidateId: text,
  round: z.number().int().default(1).transform((n) => Math.max(1, n)),
  kind: z.enum(INTERVIEW_KINDS).default("HR"),
  date: text,
  time: text,
  durationMin: z.number().int().default(60).transform((n) => (n > 0 ? Math.min(n, 1440) : 60)),
  place: text,
  interviewers: z.array(z.string()).default([]),
  status: z.enum(INTERVIEW_STATUSES).default("Đã hẹn"),
  scores: z.array(z.object({ criterion: z.string(), score: rating, note: text })).default([]),
  overall: rating,
  recommendation: z.union([z.enum(RECOMMENDATIONS), z.literal("")]).default(""),
  comment: text,
  sequence: z.number().int().min(0).default(0),
});

export const taskSchema = z.object({
  ...entity,
  candidateId: text,
  title: text,
  dueDate: text,
  dueTime: text,
  done: z.boolean().default(false),
  doneAt: text,
  assignee: text,
  createdBy: text,
});

export const sourceCostSchema = z.object({
  ...entity,
  source: text,
  month: text,
  jobId: text,
  amount: z.number().min(0).default(0),
  note: text,
});

export const settingsSchema = z.object({
  companyName: text,
  contactPhone: text,
  contactEmail: text,
  defaultPlace: text,
  sources: z.array(z.string()).default([]),
  staff: z.array(z.string()).default([]),
  currentUserName: text,
  saveCvText: z.boolean().default(true),
  probationDays: z.number().int().min(0).max(365).default(DEFAULT_PROBATION_DAYS),
  retentionMonths: z.number().int().min(1).max(120).default(DEFAULT_RETENTION_MONTHS),
  offerLetterTemplate: z.string().max(20_000).default(""),
  signerName: text,
  signerTitle: text,
  logoDataUrl: z.string().max(300_000).default(""),
  importMappings: z.record(z.string(), z.record(z.string(), z.string())).default({}),
  extra: z.array(z.object({ type: z.string(), value: z.string() })).optional(),
});

export const datasetSchema = z.object({
  jobs: z.array(jobSchema),
  candidates: z.array(candidateSchema),
  activities: z.array(activitySchema),
  templates: z.array(templateSchema),
  tasks: z.array(taskSchema).default([]),
  interviews: z.array(interviewSchema).default([]),
  sourceCosts: z.array(sourceCostSchema).default([]),
  settings: settingsSchema,
});

/* ---------------- Kết quả AI (giữ nguyên tên trường tiếng Việt của prompt) ---------------- */

const aiText = z.preprocess((v) => (v == null ? "" : String(v)), z.string());
const aiList = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter(Boolean).map(String) : v ? [String(v)] : []),
  z.array(z.string()),
);

/** Kết quả AI soạn JD. Mọi danh sách mặc định rỗng; chỉ bắt buộc có tên vị trí. */
export const jdResultSchema = z.object({
  title: aiText,
  summary: aiText,
  responsibilities: aiList,
  requirements_required: aiList,
  requirements_preferred: aiList,
  benefits: aiList,
  interview_criteria: aiList,
  warnings: aiList,
});
export type JdResult = z.infer<typeof jdResultSchema>;

export const aiResultSchema = z
  .object({
    ho_ten: aiText,
    so_nam_kinh_nghiem: aiText,
    ky_nang: aiList,
    cong_ty_gan_nhat: aiText,
    chuc_danh_gan_nhat: aiText,
    hoc_van: aiText,
    luong_mong_muon: aiText,
    danh_gia_yeu_cau: z
      .array(z.object({ yeu_cau: aiText, dap_ung: aiText, bang_chung: aiText }))
      .catch([]),
    // Bắt buộc: thiếu điểm thì coi như kết quả không dùng được
    diem_phu_hop: z.preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
      z.number().min(0).max(100),
    ),
    xep_loai: aiText,
    tom_tat: aiText,
    diem_manh: aiList,
    can_lam_ro: aiList,
    cau_hoi_phong_van: aiList,
  })
  .transform((r) => {
    // Xếp loại sai/thiếu thì suy ra từ điểm (như bản HTML)
    const grade = r.xep_loai.trim();
    const xep_loai: (typeof AI_GRADES)[number] =
      grade === "A" || grade === "B" || grade === "C"
        ? grade
        : r.diem_phu_hop >= 75
          ? "A"
          : r.diem_phu_hop >= 55
            ? "B"
            : "C";
    return { ...r, xep_loai };
  });

export type AiResult = z.infer<typeof aiResultSchema>;
