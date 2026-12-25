"use client";

import { useRouter } from "next/navigation";
import CardPicker from "../CardPicker";

export default function SkillsClient() {
  const router = useRouter();
  return (
    <CardPicker
      deck="skills"
      step={2}
      limit={10}
      title="Chọn 10 kỹ năng bạn thích dùng và làm tốt"
      hint="Ưu tiên kỹ năng bạn muốn dùng mỗi ngày, không chỉ những gì bạn làm được."
      noun="kỹ năng"
      nextLabel="Tiếp tục"
      onNext={(picked) => {
        localStorage.setItem("kv_skills", JSON.stringify(picked.map((key) => ({ key, love: 5, pro: 3 }))));
        router.push("/knowdell/interests");
      }}
    />
  );
}
