// SERVER component: kiểm tra đã trả phí Knowdell (lớp phòng thủ thứ hai sau middleware), rồi render giao diện client.
import { requirePaid } from "@/lib/auth/guards";
import SkillsClient from "./SkillsClient";

export const dynamic = "force-dynamic";

export default async function KnowdellSkillsPage() {
  await requirePaid(["knowdell"], "/knowdell/skills");
  return <SkillsClient />;
}
