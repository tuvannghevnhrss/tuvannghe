import { redirect } from "next/navigation";

/** Trang cũ, giữ đường dẫn để liên kết đã lưu vẫn mở được. */
export default function OldInterviewPage() {
  redirect("/interview");
}
