// SERVER component: kiểm tra đã trả phí Knowdell (lớp phòng thủ thứ hai sau middleware), rồi render giao diện client.
import { requirePaid } from "@/lib/auth/guards";
import InterestsClient from "./InterestsClient";

export const dynamic = "force-dynamic";

export default async function KnowdellInterestsPage() {
  await requirePaid(["knowdell"], "/knowdell/interests");
  return <InterestsClient />;
}
