// SERVER component: kiểm tra đã trả phí Knowdell (lớp phòng thủ thứ hai sau middleware), rồi render giao diện client.
import { requirePaid } from "@/lib/auth/guards";
import { CAREER_BUNDLE_PRODUCTS } from "@/lib/entitlements";
import QuizClient from "./QuizClient";

export const dynamic = "force-dynamic";

export default async function KnowdellQuizPage() {
  await requirePaid([...CAREER_BUNDLE_PRODUCTS], "/knowdell/quiz");
  return <QuizClient />;
}
