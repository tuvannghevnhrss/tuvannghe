import type { Metadata } from "next";
import PricingOverview from "@/components/PricingOverview";

export const metadata: Metadata = {
  title: "Bảng giá | Tư vấn nghề nghiệp",
  description: "Trắc nghiệm Holland miễn phí, trọn bộ hướng nghiệp 90.000 đ và các gói luyện phỏng vấn từ 89.000 đ.",
};

type Props = { searchParams: Promise<{ reason?: string; "nhu-cau"?: string }> };

export default async function PricingPage({ searchParams }: Props) {
  const { reason, "nhu-cau": need } = await searchParams;
  // Người dùng bị chuyển tới đây từ khu luyện phỏng vấn thì mở đúng phần giá phỏng vấn
  const tab = need === "phong-van" || reason ? "interview" : "career";
  return <PricingOverview reason={reason} tab={tab} />;
}
