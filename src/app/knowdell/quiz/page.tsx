// SERVER component: kiểm tra đã trả phí Knowdell (lớp phòng thủ thứ hai sau middleware), rồi render giao diện client.
import { requirePaid } from "@/lib/auth/guards";
import QuizClient from "./QuizClient";

export const dynamic = "force-dynamic";

export default async function KnowdellQuizPage() {
  await requirePaid(["knowdell"], "/knowdell/quiz");
  return <QuizClient />;
}
