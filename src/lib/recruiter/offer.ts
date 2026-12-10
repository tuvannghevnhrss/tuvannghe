/** Thư mời nhận việc (offer): điền biến, xuất Word (.docx) và trang in A4. Không lưu file, chỉ tạo tại trình duyệt. */
import { formatDate } from "./dates";
import { missingFields } from "./messaging";
import { buildMessageVars, fillTemplate } from "./templates";
import type { Candidate, Job, Settings } from "./types";

export const LOGO_MAX_BYTES = 200 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg"] as const;
export const OFFER_TEMPLATE_MAX_CHARS = 20_000;

export const DEFAULT_OFFER_LETTER = `THƯ MỜI NHẬN VIỆC

{ngay_hom_nay}

Kính gửi: {ho_ten}

{cong_ty} trân trọng cảm ơn bạn đã quan tâm và tham gia quá trình tuyển dụng. Chúng tôi vui mừng mời bạn đảm nhận vị trí {vi_tri} ({phong_ban}) với các điều kiện như sau:

1. Vị trí: {vi_tri}
2. Mức thu nhập: {luong_offer}
3. Thời gian thử việc: {thoi_gian_thu_viec}
4. Ngày bắt đầu làm việc dự kiến: {ngay_nhan_viec}
5. Địa điểm làm việc: {dia_diem}

Bạn vui lòng phản hồi chấp nhận thư mời này trước ngày {han_phan_hoi} qua email {email_lien_he} hoặc số điện thoại {sdt_lien_he} ({nguoi_phu_trach}).

Chúng tôi rất mong được chào đón bạn gia nhập {cong_ty}.

Trân trọng,

{chuc_vu_nguoi_ky}
{nguoi_ky}`;

/** Các biến dùng được trong mẫu thư (hiện ở trang Cài đặt). */
export const OFFER_VARIABLES = [
  "ho_ten", "ten_goi", "vi_tri", "phong_ban", "luong_offer", "thoi_gian_thu_viec", "ngay_nhan_viec", "han_phan_hoi",
  "dia_diem", "ngay_hom_nay", "nguoi_ky", "chuc_vu_nguoi_ky", "nguoi_phu_trach", "cong_ty", "sdt_lien_he", "email_lien_he",
] as const;

/** "Ngày 10 tháng 12 năm 2026". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `Ngày ${d} tháng ${m} năm ${y}` : "";
}

export function buildOfferVars(candidate: Candidate, job: Job | undefined, settings: Settings, today: string): Record<string, string> {
  return {
    ...buildMessageVars(candidate, job, settings),
    ngay_hom_nay: longDate(today),
    luong_offer: candidate.offerSalary.trim() || "[mức lương]",
    thoi_gian_thu_viec: settings.probationDays > 0 ? `${settings.probationDays} ngày` : "Không thử việc",
    nguoi_ky: settings.signerName.trim() || settings.currentUserName || "[người ký]",
    chuc_vu_nguoi_ky: settings.signerTitle.trim() || "Phòng Tuyển dụng",
    dia_diem: candidate.interviewPlace || settings.defaultPlace || "[địa điểm]",
  };
}

export type OfferLetter = {
  text: string;
  /** Chỗ chưa điền được: dữ liệu hồ sơ còn thiếu hoặc biến không có trong danh sách. */
  missing: string[];
};

export function renderOfferLetter(candidate: Candidate, job: Job | undefined, settings: Settings, today: string): OfferLetter {
  const template = settings.offerLetterTemplate.trim() ? settings.offerLetterTemplate : DEFAULT_OFFER_LETTER;
  const text = fillTemplate(template, buildOfferVars(candidate, job, settings, today));
  const unknown = [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => `{${m[1]}}`))];
  const empty = [...new Set([...text.matchAll(/\[(người ký)\]/g)].map((m) => m[1]))];
  return { text, missing: [...missingFields(text), ...empty, ...unknown] };
}

/* ------------------------------ Logo ------------------------------ */

/** Kích thước ảnh PNG / JPEG từ phần đầu file; null nếu không đọc được. */
export function imageSize(bytes: Uint8Array): { width: number; height: number; type: "png" | "jpg" } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20), type: "png" };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      // SOF0..SOF15 (trừ DHT/JPG/DAC) chứa kích thước
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], type: "jpg" };
      }
      i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    }
  }
  return null;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const m = dataUrl.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const binary = atob(m[2]);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export const isLogoDataUrl = (value: string) => /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value);

/* ------------------------------ Word ------------------------------ */

const isHeading = (line: string) => line.trim().length >= 6 && line === line.toUpperCase() && /\p{L}/u.test(line) && !/[{}[\]]/.test(line);

/** Tạo file .docx (khổ A4, Times New Roman 12pt). Logo ở đầu thư nếu có. */
export async function offerLetterToDocx(text: string, logoDataUrl = ""): Promise<Uint8Array> {
  const docx = await import("docx");
  const { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType } = docx;
  const FONT = "Times New Roman";
  const SIZE = 24; // 12pt (đơn vị nửa điểm)

  const children: InstanceType<typeof Paragraph>[] = [];
  const logo = logoDataUrl ? dataUrlToBytes(logoDataUrl) : null;
  const dims = logo ? imageSize(logo) : null;
  if (logo && dims) {
    const height = Math.min(70, dims.height);
    const width = Math.round((dims.width * height) / dims.height);
    children.push(
      new Paragraph({
        spacing: { after: 200 },
        children: [new ImageRun({ type: dims.type, data: logo, transformation: { width, height }, altText: { name: "logo", title: "Logo công ty", description: "Logo công ty" } })],
      }),
    );
  }
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = isHeading(raw);
    children.push(
      new Paragraph({
        alignment: heading ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { after: 120, line: 300 },
        children: [new TextRun({ text: raw, font: FONT, size: SIZE, bold: heading })],
      }),
    );
  }
  const doc = new Document({
    creator: "Nhà tuyển dụng",
    title: "Thư mời nhận việc",
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } } },
        children,
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}

/* ------------------------------ In / PDF ------------------------------ */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Trang in riêng: A4, lề chuẩn (trái 25 mm), chữ 12 pt. Chọn "Lưu dưới dạng PDF" khi in để có file PDF. */
export function offerLetterPrintHtml(text: string, logoDataUrl = "", title = "Thư mời nhận việc"): string {
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => (isHeading(l) ? `<p class="h">${esc(l)}</p>` : l.trim() ? `<p>${esc(l)}</p>` : `<p class="gap">&nbsp;</p>`))
    .join("\n");
  const logo = isLogoDataUrl(logoDataUrl) ? `<img class="logo" src="${logoDataUrl}" alt="Logo">` : "";
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@page { size: A4; margin: 20mm 20mm 20mm 25mm; }
html { background: #eee; }
body { font: 12pt/1.5 "Times New Roman", Times, serif; color: #000; background: #fff; margin: 12px auto; padding: 20mm 20mm 20mm 25mm; width: 210mm; box-sizing: border-box; min-height: 297mm; }
p { margin: 0 0 6pt; white-space: pre-wrap; }
p.h { text-align: center; font-weight: bold; margin: 6pt 0 12pt; }
p.gap { margin: 0; line-height: 0.8; }
.logo { max-height: 22mm; max-width: 60mm; display: block; margin-bottom: 8mm; }
.bar { position: fixed; top: 8px; right: 12px; }
.bar button { font: 14px system-ui, sans-serif; padding: 6px 14px; }
@media print { html { background: #fff; } body { margin: 0; padding: 0; width: auto; min-height: 0; } .bar { display: none; } }
</style></head><body>
<div class="bar"><button onclick="window.print()">In / Lưu PDF</button></div>
${logo}
${lines}
</body></html>`;
}

export function offerFileName(candidate: Pick<Candidate, "fullName">, ext: "docx"): string {
  const slug = candidate.fullName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `Thu-moi-nhan-viec-${slug || "ung-vien"}.${ext}`;
}
