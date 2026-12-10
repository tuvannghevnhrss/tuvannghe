/** Hàm thuần cho thao tác hàng loạt và nhắn tin nhóm. */
import type { Candidate, Job, MessageTemplate, Settings } from "./types";
import { buildMessageVars, fillTemplate } from "./templates";

/** Biến chung cho cả nhóm: dùng được "Copy nội dung chung" khi mẫu chỉ có các biến này. */
const SHARED_VARS = new Set(["cong_ty", "sdt_lien_he", "email_lien_he"]);

/** Mẫu có biến riêng từng người (tên, vị trí, lịch PV…) thì không dùng chung một nội dung được. */
export function hasPersonalVars(template: Pick<MessageTemplate, "subject" | "body">): boolean {
  const names = [...`${template.subject}\n${template.body}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  return names.some((n) => !SHARED_VARS.has(n));
}

export type GroupMessage = { candidate: Candidate; subject: string; body: string };

/** Tin đã điền riêng cho từng người trong nhóm. */
export function buildGroupMessages(
  candidates: Candidate[],
  template: Pick<MessageTemplate, "subject" | "body">,
  jobs: Job[],
  settings: Settings,
): GroupMessage[] {
  return candidates.map((candidate) => {
    const vars = buildMessageVars(candidate, jobs.find((j) => j.id === candidate.jobId), settings);
    return { candidate, subject: fillTemplate(template.subject, vars), body: fillTemplate(template.body, vars) };
  });
}

/** Danh sách email để dán vào ô BCC: bỏ trống, bỏ trùng (không phân biệt hoa thường). */
export function bccList(candidates: Pick<Candidate, "email">[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { email } of candidates) {
    const value = email.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
  }
  return out.join("; ");
}
