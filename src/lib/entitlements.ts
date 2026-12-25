/** Quyền dùng "Trọn bộ hướng nghiệp": mua riêng, hoặc có sẵn trong gói phỏng vấn Luyện tập / Tăng tốc. */
export const CAREER_BUNDLE_PRODUCTS = ["knowdell", "interview_pro", "interview_premium", "combo"] as const;

export type CareerBundleProduct = (typeof CAREER_BUNDLE_PRODUCTS)[number];

export function hasCareerBundle(paidProducts: Iterable<string>): boolean {
  const owned = new Set(paidProducts);
  return CAREER_BUNDLE_PRODUCTS.some((product) => owned.has(product));
}
