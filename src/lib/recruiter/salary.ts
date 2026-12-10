/** Mức lương: tách số tiền (VND / tháng) từ chữ người dùng nhập, và so offer với mong muốn. */

const MILLION = /^(triệu|trieu|tr|củ|cu|m)$/;
const THOUSAND = /^(nghìn|nghin|ngàn|ngan|k)$/;

/** "15.000.000" / "1,500,000": dấu chấm hoặc phẩy ngăn cách hàng nghìn. */
const GROUPED = /^\d{1,3}([.,]\d{3})+$/;

const toNumber = (token: string): number => (GROUPED.test(token) ? Number(token.replace(/[.,]/g, "")) : Number(token.replace(",", ".")));

/**
 * Tách số tiền VND/tháng. Khoảng ("15-18 triệu") lấy giá trị dưới. Hiểu: 15tr, 15 triệu, 15tr5 (= 15,5 triệu),
 * 15.5 triệu, 15.000.000, 15 củ, 12k (= 12 nghìn → bị loại vì quá nhỏ). Số trần dưới 1.000 coi là triệu ("15" = 15 triệu).
 * Không tách được (thỏa thuận, USD, số mơ hồ như 15000…) thì trả null — để người dùng tự đọc, không đoán bừa.
 */
export function parseSalary(input: string | null | undefined): number | null {
  const text = (input ?? "").toLowerCase().normalize("NFC").trim();
  if (!text) return null;
  // ngoại tệ: chưa quy đổi
  if (/usd|\$|đô|dollar|eur|€|sgd|jpy|yên/.test(text)) return null;

  // "15tr5", "15 triệu 5"
  const compact = text.match(/(\d+)\s*(triệu|trieu|tr|củ|cu|m)(\d{1,3})(?!\d)/);
  if (compact && !/[-–~]/.test(text.slice(0, compact.index))) {
    const value = Number(`${compact[1]}.${compact[3]}`) * 1_000_000;
    return validate(value);
  }

  const numbers = [...text.matchAll(/\d+(?:[.,]\d+)*/g)];
  if (!numbers.length) return null;
  const first = numbers[0];
  // đơn vị: chữ đứng sau con số đầu, hoặc sau con số cuối của khoảng ("15-18 triệu")
  const range = numbers.length > 1 && /^\s*[-–~]|^\s*(đến|den|to)\s/.test(text.slice(first.index! + first[0].length));
  const last = range ? numbers[1] : first;
  const unit = text.slice(last.index! + last[0].length).trim().match(/^[a-zà-ỹ]+/)?.[0] ?? "";

  const value = toNumber(first[0]);
  if (!Number.isFinite(value)) return null;
  if (MILLION.test(unit)) return validate(value * 1_000_000);
  if (THOUSAND.test(unit)) return validate(value * 1_000);
  if (GROUPED.test(first[0])) return validate(value);
  if (value <= 200) return validate(value * 1_000_000); // "15" → 15 triệu (số trần lớn hơn 200 thì không đoán)
  return value >= 100_000 ? validate(value) : null; // 15000: không rõ là nghìn hay đồng
}

/** Lương tháng hợp lý: từ 1 triệu đến 2 tỷ. */
function validate(value: number): number | null {
  const rounded = Math.round(value);
  return rounded >= 1_000_000 && rounded <= 2_000_000_000 ? rounded : null;
}

type WithSalary = { expectedSalary: string; offerSalary: string; expectedSalaryValue: number | null; offerSalaryValue: number | null };

/** Điền số tiền cho hồ sơ chưa có (dữ liệu cũ hoặc file cũ); không đụng hồ sơ đã có số. */
export function fillSalaryValues<T extends WithSalary>(list: T[]): T[] {
  const needs = (c: T) => (c.expectedSalaryValue == null && !!c.expectedSalary.trim()) || (c.offerSalaryValue == null && !!c.offerSalary.trim());
  if (!list.some(needs)) return list;
  return list.map((c) =>
    needs(c) ? { ...c, expectedSalaryValue: c.expectedSalaryValue ?? parseSalary(c.expectedSalary), offerSalaryValue: c.offerSalaryValue ?? parseSalary(c.offerSalary) } : c,
  );
}

export const formatMoney = (value: number | null | undefined) => (value == null ? "—" : Math.round(value).toLocaleString("vi-VN"));

export const formatVnd = (value: number) => `${Math.round(value).toLocaleString("vi-VN")} đ`;

/** Offer so với mong muốn: số dương = offer cao hơn. null nếu thiếu một trong hai. */
export function offerDeltaPercent(expected: number | null | undefined, offer: number | null | undefined): number | null {
  if (!expected || !offer) return null;
  return Math.round(((offer - expected) / expected) * 1000) / 10;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Lý do từ chối có nhắc tới lương / thu nhập. */
export const isSalaryReason = (reason: string) => /lương|luong|thu nhập|thu nhap|salary|phúc lợi|phuc loi|đãi ngộ|dai ngo/i.test(reason);
