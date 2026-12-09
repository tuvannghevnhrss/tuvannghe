/**
 * Trích liên hệ và che thông tin cá nhân trước khi gửi CV cho AI. Chạy được cả trên trình duyệt lẫn server.
 *
 * Khác bản HTML: số điện thoại phải đúng đầu số và độ dài Việt Nam, không dính liền chữ số khác.
 * Bản HTML nhận nhầm CCCD 12 số (bắt đầu bằng 0) thành SĐT và để lộ chữ số cuối.
 */

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

// Ký tự ngăn cách trong một SĐT; không gồm xuống dòng để khỏi nối số của hai dòng
const SEP = "[ \\t\\u00a0.\\-()]{0,2}";
const PHONE = new RegExp(
  "(?<![\\d+])" +
    // đầu số: +84 / (+84) / 84 (kèm "(0)" nếu có) hoặc 0
    `(?:\\(?\\+?84\\)?${SEP}(?:\\(0\\)${SEP})?|\\(?0)` +
    // di động: [35789] + 8 số; cố định (02x) hoặc di động cũ (01x): [12] + 9 số
    `(?:[35789](?:${SEP}\\d){8}|[12](?:${SEP}\\d){9})` +
    "(?!\\d)",
  "g",
);

const ID_NUMBER = /(?<!\d)(?:\d{12}|\d{9})(?!\d)/g;
/** Chỉ ngày đầy đủ dd/mm/yyyy — mốc mm/yyyy trong kinh nghiệm làm việc được giữ lại. */
const FULL_DATE = /\b\d{1,2}[\/\-.]\d{1,2}[\/\-.](19|20)\d{2}\b/g;

/** Chỉ giữ chữ số, đổi đầu 84 thành 0. */
export function normalizePhone(s: string | null | undefined): string {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.startsWith("84")) d = "0" + d.slice(2).replace(/^0/, "");
  return d;
}

export function findContacts(text: string): { email: string; phone: string } {
  const email = text.match(EMAIL)?.[0] ?? "";
  // bỏ email trước để số trong địa chỉ email không bị nhận là SĐT
  const phone = text.replace(EMAIL, " ").match(PHONE)?.[0] ?? "";
  return { email, phone: phone ? normalizePhone(phone) : "" };
}

const RULES: [RegExp, string][] = [
  [EMAIL, "[EMAIL]"],
  [PHONE, "[SĐT]"],
  [ID_NUMBER, "[SỐ GIẤY TỜ]"],
  [FULL_DATE, "[NGÀY]"],
];

export function maskPII(text: string): string {
  return RULES.reduce((out, [pattern, label]) => out.replace(pattern, label), text);
}

/**
 * Che có thể khôi phục, dùng khi nhờ AI viết lại tin nhắn: thông tin được thay bằng [TT1], [TT2]…
 * rồi trả về đúng chỗ. restore() trả null nếu AI làm mất một mã nào đó.
 */
export function maskReversible(text: string) {
  const values: string[] = [];
  const masked = RULES.reduce(
    (out, [pattern]) =>
      out.replace(pattern, (value) => {
        let index = values.indexOf(value);
        if (index < 0) index = values.push(value) - 1;
        return `[TT${index + 1}]`;
      }),
    text,
  );
  const restore = (answer: string): string | null => {
    if (values.some((_, i) => !answer.includes(`[TT${i + 1}]`))) return null;
    return answer.replace(/\[TT(\d+)\]/g,(token, n) => values[Number(n) - 1] ?? token);
  };
  return { masked, restore };
}
