export const dynamic = "force-dynamic";

import PaymentContent from "./PaymentContent";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { SERVICE, type ServiceKey } from "@/lib/constants";

type Props = { searchParams: Promise<{ product?: string }> };

const VALID_PRODUCTS = new Set<string>(Object.values(SERVICE));

export default async function PaymentPage({ searchParams }: Props) {
  const { product: requested = "mbti" } = await searchParams;
  // Holland miễn phí; "combo" là tên cũ của trọn bộ hướng nghiệp (sản phẩm knowdell)
  if (requested === SERVICE.HOLLAND) redirect("/holland/quiz");
  const product = requested === SERVICE.COMBO ? SERVICE.KNOWDELL : requested;
  const safeProduct: ServiceKey = VALID_PRODUCTS.has(product)
    ? (product as ServiceKey)
    : "mbti";
  // cần đăng nhập (lớp phòng thủ thứ hai sau middleware); đăng nhập xong quay lại đúng sản phẩm
  await requireUser(`/payment?product=${safeProduct}`);
  return <PaymentContent product={safeProduct} />;
}
