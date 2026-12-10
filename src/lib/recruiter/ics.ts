/**
 * File mời họp .ics (RFC 5545) tự sinh, không cần API. Hai bản: gửi ứng viên (không lộ điểm / nhận xét)
 * và gửi người phỏng vấn (kèm link CV, câu hỏi gợi ý).
 */
import { DEFAULT_DURATION_MIN } from "./interviews";
import type { Candidate, Interview, Job, Settings } from "./types";

export const TIMEZONE = "Asia/Ho_Chi_Minh";
const CRLF = "\r\n";
const encoder = new TextEncoder();

/** Escape giá trị kiểu TEXT: \ ; , và xuống dòng. */
export const escapeText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Gập dòng tại 75 octet (UTF-8), không cắt giữa một ký tự; dòng nối tiếp bắt đầu bằng một dấu cách. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (bytes + n > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
      limit = 74; // dấu cách đầu dòng nối tiếp cũng tính vào 75
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join(CRLF + " ");
}

const pad = (n: number) => String(n).padStart(2, "0");
const stampLocal = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;

/** Giờ bắt đầu / kết thúc theo giờ Việt Nam, dạng YYYYMMDDTHHMMSS; null nếu thiếu ngày. */
export function localRange(i: Pick<Interview, "date" | "time" | "durationMin">): { start: string; end: string } | null {
  const d = i.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return null;
  const t = i.time.match(/^(\d{1,2}):(\d{2})$/);
  const hour = t ? +t[1] : 9; // chưa có giờ thì mặc định 9:00
  const minute = t ? +t[2] : 0;
  const start = Date.UTC(+d[1], +d[2] - 1, +d[3], hour, minute);
  const end = start + (i.durationMin > 0 ? i.durationMin : DEFAULT_DURATION_MIN) * 60_000;
  return { start: stampLocal(new Date(start)), end: stampLocal(new Date(end)) };
}

const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

export type IcsAudience = "candidate" | "interviewer";

type Input = {
  interview: Interview;
  candidate: Candidate;
  job?: Pick<Job, "title">;
  settings: Pick<Settings, "companyName" | "contactEmail" | "contactPhone">;
  audience: IcsAudience;
  /** Thời điểm tạo (DTSTAMP); truyền vào để kết quả cố định khi test. */
  now?: Date;
};

/** Mô tả đưa vào đường link Google Calendar của người phỏng vấn: KHÔNG có SĐT, email, tóm tắt AI hay câu hỏi gợi ý (thông tin cá nhân không nằm trong URL). */
function linkDetails({ interview: i, candidate: c, job }: Input): string {
  const lines = [`Vị trí: ${job?.title || c.jobTitle}`, `Vòng ${i.round} (${i.kind})`, `Ứng viên: ${c.fullName}`];
  if (i.place) lines.push(isUrl(i.place) ? `Link họp: ${i.place.trim()}` : `Địa điểm: ${i.place}`);
  return lines.join("\n");
}

function details({ interview: i, candidate: c, job, settings, audience }: Input): string {
  const title = job?.title || c.jobTitle;
  const lines = [`Vị trí: ${title}`, `Vòng ${i.round} (${i.kind})`];
  if (i.place) lines.push(isUrl(i.place) ? `Link họp: ${i.place.trim()}` : `Địa điểm: ${i.place}`);
  if (audience === "candidate") {
    const contact = [settings.contactPhone, settings.contactEmail].filter(Boolean).join(" · ");
    if (contact) lines.push(`Liên hệ: ${contact}`);
    return lines.join("\n");
  }
  lines.push(`Ứng viên: ${c.fullName}`);
  const contact = [c.phone, c.email].filter(Boolean).join(" · ");
  if (contact) lines.push(`Liên hệ ứng viên: ${contact}`);
  if (isUrl(c.cvLink)) lines.push(`CV: ${c.cvLink.trim()}`);
  if (c.aiSummary.trim()) lines.push(`Tóm tắt: ${c.aiSummary.trim()}`);
  if (c.interviewQuestions.trim()) lines.push("Câu hỏi gợi ý:", c.interviewQuestions.trim());
  return lines.join("\n");
}

/** Nội dung file .ics; null nếu vòng chưa có ngày. */
export function buildIcs(input: Input): string | null {
  const { interview: i, candidate: c, job, settings, audience } = input;
  const range = localRange(i);
  if (!range) return null;
  const cancelled = i.status === "Hủy";
  const title = job?.title || c.jobTitle;
  const company = settings.companyName.trim();
  const summary =
    audience === "candidate"
      ? `Phỏng vấn ${title}${company ? ` — ${company}` : ""}`
      : `PV vòng ${i.round}: ${c.fullName} (${title})`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//tuvannghe.com//Nha tuyen dung//VI",
    "CALSCALE:GREGORIAN",
    // ứng viên được mời (REQUEST); người phỏng vấn chỉ nhận bản thông tin để lưu vào lịch (PUBLISH), không ai là người tổ chức
    `METHOD:${cancelled ? "CANCEL" : audience === "candidate" ? "REQUEST" : "PUBLISH"}`,
    "BEGIN:VTIMEZONE",
    `TZID:${TIMEZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:+07",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    // mỗi bản một UID riêng để hai bản vào cùng một lịch thành hai sự kiện, không đè nhau
    `UID:pv-${i.id}-${audience === "candidate" ? "uv" : "pv"}@tuvannghe.com`,
    `DTSTAMP:${utcStamp(input.now ?? new Date())}`,
    `DTSTART;TZID=${TIMEZONE}:${range.start}`,
    `DTEND;TZID=${TIMEZONE}:${range.end}`,
    `SEQUENCE:${Math.max(0, i.sequence)}`,
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${escapeText(summary)}`,
  ];
  if (i.place.trim()) lines.push(`LOCATION:${escapeText(i.place.trim())}`);
  if (isUrl(i.place)) lines.push(`URL:${i.place.trim()}`);
  lines.push(`DESCRIPTION:${escapeText(details(input))}`);
  if (audience === "candidate" && settings.contactEmail.trim()) lines.push(`ORGANIZER;CN=${escapeText(company || "Tuyển dụng").replace(/[":]/g, "")}:mailto:${settings.contactEmail.trim()}`);
  if (audience === "candidate" && c.email.trim()) lines.push(`ATTENDEE;CN=${escapeText(c.fullName).replace(/[":]/g, "")};RSVP=TRUE:mailto:${c.email.trim()}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/** Link "Thêm vào Google Calendar" (mẫu của Google, không cần đăng nhập API). */
export function googleCalendarUrl({ interview: i, candidate: c, job, settings, audience }: Input): string | null {
  const range = localRange(i);
  if (!range) return null;
  const title = job?.title || c.jobTitle;
  const text = audience === "candidate" ? `Phỏng vấn ${title}${settings.companyName ? ` — ${settings.companyName}` : ""}` : `PV vòng ${i.round}: ${c.fullName} (${title})`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text,
    dates: `${range.start}/${range.end}`,
    ctz: TIMEZONE,
    details: audience === "interviewer" ? linkDetails({ interview: i, candidate: c, job, settings, audience }) : details({ interview: i, candidate: c, job, settings, audience }),
    location: i.place.trim(),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export const icsFileName = (i: Pick<Interview, "round" | "date">, audience: IcsAudience) => `phong-van-vong-${i.round}-${i.date || "chua-co-ngay"}${audience === "interviewer" ? "-nguoi-pv" : ""}.ics`;
