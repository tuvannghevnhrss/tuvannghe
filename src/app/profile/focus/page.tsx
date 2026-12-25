import { redirect } from "next/navigation";

/** Đường dẫn cũ của bước cuối trong hồ sơ. */
export default function FocusPage() {
  redirect("/profile?step=focus");
}
