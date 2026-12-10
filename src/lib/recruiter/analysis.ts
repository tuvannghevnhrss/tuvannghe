/** Chuyển kết quả AI thành biểu mẫu để HR duyệt, và phát hiện trùng. */
import { normalizePhone } from "./pii";
import type { AiResult } from "./schema";
import type { AiGrade, Candidate } from "./types";

export const SCREENING_DECISIONS = ["Mới", "Đạt sàng lọc", "Loại", "Lưu pool"] as const;
export type ScreeningDecision = (typeof SCREENING_DECISIONS)[number];

export type ReviewForm = {
  fullName: string;
  phone: string;
  email: string;
  aiScore: string;
  aiGrade: AiGrade;
  cvLink: string;
  /** Lương mong muốn ghi trong CV (chỉ khi CV ghi rõ). */
  expectedSalary: string;
  strengths: string;
  toClarify: string;
  interviewQuestions: string;
  hrNote: string;
  status: ScreeningDecision;
  reason: string;
};

const bullets = (list: string[]) => list.map((x) => `- ${x}`).join("\n");
const missing = (s: string) => !s.trim() || /không có/i.test(s);

/** Quyết định điền sẵn chỉ là gợi ý (như bản HTML); hồ sơ chỉ được lưu khi người dùng bấm. */
export function suggestedDecision(grade: AiGrade): ScreeningDecision {
  return grade === "A" ? "Đạt sàng lọc" : grade === "C" ? "Lưu pool" : "Mới";
}

export function resultToForm(result: AiResult, contact: { email: string; phone: string }): ReviewForm {
  return {
    fullName: missing(result.ho_ten) ? "" : result.ho_ten,
    phone: contact.phone,
    email: contact.email,
    aiScore: String(result.diem_phu_hop),
    aiGrade: result.xep_loai,
    cvLink: "",
    expectedSalary: missing(result.luong_mong_muon ?? "") ? "" : (result.luong_mong_muon ?? "").trim(),
    strengths: bullets(result.diem_manh),
    toClarify: bullets(result.can_lam_ro),
    interviewQuestions: bullets(result.cau_hoi_phong_van),
    hrNote: "",
    status: suggestedDecision(result.xep_loai),
    reason: "",
  };
}

/** Trường lưu vào hồ sơ: phần HR đã duyệt + phần chỉ đọc từ kết quả AI. */
export function toCandidateFields(form: ReviewForm, result: AiResult): Partial<Candidate> {
  const score = Number(form.aiScore);
  return {
    ...form,
    fullName: form.fullName.trim(),
    phone: form.phone.trim(),
    email: form.email.trim(),
    cvLink: form.cvLink.trim(),
    expectedSalary: form.expectedSalary.trim(),
    reason: form.status === "Loại" || form.status === "Lưu pool" ? form.reason.trim() : "",
    aiScore: form.aiScore.trim() === "" || Number.isNaN(score) ? null : score,
    yearsExp: result.so_nam_kinh_nghiem,
    skills: result.ky_nang.join(", "),
    recentCompany: [result.chuc_danh_gan_nhat, result.cong_ty_gan_nhat].filter((x) => !missing(x)).join(" - "),
    aiSummary: result.tom_tat,
    requirementCheck: result.danh_gia_yeu_cau.map((x) => `[${x.dap_ung}] ${x.yeu_cau}: ${x.bang_chung}`).join("\n"),
  };
}

/** Trùng khi cùng SĐT đã chuẩn hóa hoặc cùng email. */
export function findDuplicates(candidates: Candidate[], phone: string, email: string): Candidate[] {
  const p = normalizePhone(phone);
  const e = email.toLowerCase().trim();
  return candidates.filter(
    (c) => !c.hidden && ((p.length >= 9 && normalizePhone(c.phone) === p) || (!!e && c.email.toLowerCase().trim() === e)),
  );
}
