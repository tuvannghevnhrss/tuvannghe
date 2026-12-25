// SERVER component: kiểm tra đã trả phí Knowdell (lớp phòng thủ thứ hai sau middleware), rồi render giao diện client.
import { requirePaid } from "@/lib/auth/guards";
import { CAREER_BUNDLE_PRODUCTS } from "@/lib/entitlements";
import SkillsClient from "./SkillsClient";

export const dynamic = "force-dynamic";

export default async function KnowdellSkillsPage() {
  await requirePaid([...CAREER_BUNDLE_PRODUCTS], "/knowdell/skills");
  return <SkillsClient />;
}
