import { PRICES, type ServiceKey } from "@/lib/constants";

/** Các gói phỏng vấn, xếp từ thấp đến cao. */
const INTERVIEW_TIERS: ServiceKey[] = ["interview_starter", "interview_pro", "interview_premium"];

export const UPGRADE_WINDOW_DAYS = 7;

export type PaidRow = { product: string; paid_at?: string | null; created_at?: string | null };

/**
 * Số tiền phải trả trước khi trừ mã giảm giá. Dùng chung cho báo giá và tạo đơn để hai nơi không lệch nhau.
 * Nâng cấp gói phỏng vấn trong 7 ngày kể từ lúc mua: chỉ trả phần chênh lệch với gói cao nhất vừa mua.
 */
export function amountDue(product: ServiceKey, paidRows: PaidRow[], now: Date = new Date()): number {
  const price = PRICES[product];
  const tier = INTERVIEW_TIERS.indexOf(product);
  if (tier <= 0) return price;

  const windowStart = now.getTime() - UPGRADE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const credit = paidRows
    .filter((row) => {
      const rowTier = INTERVIEW_TIERS.indexOf(row.product as ServiceKey);
      const paidAt = Date.parse(row.paid_at ?? row.created_at ?? "");
      return rowTier >= 0 && rowTier < tier && paidAt >= windowStart;
    })
    .reduce((max, row) => Math.max(max, PRICES[row.product as ServiceKey]), 0);

  return price - credit;
}
