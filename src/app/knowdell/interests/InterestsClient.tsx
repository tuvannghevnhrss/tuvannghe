"use client";

import { useRouter } from "next/navigation";
import CardPicker, { clearPicked, readPicked } from "../CardPicker";

export default function InterestsClient() {
  const router = useRouter();

  const finish = async (interests: string[]) => {
    const values = readPicked("values");
    const skills = readPicked("skills");
    const res = await fetch("/api/knowdell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // Mở thẳng trang này thì chỉ lưu phần nghề, giữ nguyên giá trị và kỹ năng đã có
        ...(values.length && { values }),
        ...(skills.length && { skills: skills.map((key) => ({ key, love: 5, pro: 3 })) }),
        interests,
      }),
    }).catch(() => null);
    if (!res?.ok) return "Chưa lưu được. Bạn thử lại sau ít phút nhé.";
    clearPicked();
    router.push("/profile?step=trait");
    router.refresh();
  };

  return (
    <CardPicker
      deck="interests"
      step={3}
      limit={10}
      title="Chọn 10 nghề bạn quan tâm"
      hint="Chưa cần chắc chắn. Sau bước này, bạn chọn ra 3 nghề để so sánh kỹ hơn."
      noun="nghề"
      nextLabel="Lưu lựa chọn"
      onNext={finish}
    />
  );
}
