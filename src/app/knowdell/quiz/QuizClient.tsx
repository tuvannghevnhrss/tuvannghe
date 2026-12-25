"use client";

import { useRouter } from "next/navigation";
import CardPicker from "../CardPicker";

export default function QuizClient() {
  const router = useRouter();
  return (
    <CardPicker
      deck="values"
      step={1}
      limit={10}
      title="Chọn 10 điều quan trọng nhất với bạn ở công việc"
      hint="Bấm điều quan trọng nhất trước. Ba điều đầu tiên sẽ được dùng để so sánh các nghề."
      noun="điều"
      nextLabel="Tiếp tục"
      onNext={(picked) => {
        localStorage.setItem("kv_values", JSON.stringify(picked));
        router.push("/knowdell/skills");
      }}
    />
  );
}
