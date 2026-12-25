"use client";

import { useRouter } from "next/navigation";
import { btn, TextLink } from "@/components/site/ui";
import { PRICES, SERVICE } from "@/lib/constants";
import { dong } from "@/lib/formatVND";

type Props = {
  hasPaid: boolean;
  hasResult: boolean;
};

const STEPS = [
  "Chọn 10 giá trị, 10 kỹ năng và 20 nghề bạn quan tâm",
  "Chấm 3 nghề bạn đang cân nhắc theo những điều vừa chọn",
  "Nhận kế hoạch 30 ngày để thử một nghề",
];

export default function KnowdellIntro({ hasPaid, hasResult }: Props) {
  const router = useRouter();

  const onStart = () => {
    if (hasResult) {
      router.push("/profile");                 // đã hoàn thành
    } else if (hasPaid) {
      router.push("/knowdell/quiz");           // đã trả tiền
    } else {
      router.push(`/payment?product=${SERVICE.KNOWDELL}`); // chưa trả
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-ink">
      <h1 className="text-balance text-[32px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Điều gì quan trọng với bạn khi chọn việc?</h1>
      <p className="mt-4 text-lg text-muted">Holland cho biết bạn thích làm gì. Phần này giúp bạn chọn giữa vài nghề cụ thể.</p>
      <ol className="my-8 space-y-4">
        {STEPS.map((step, index) => (
          <li key={step} className="flex gap-4 border-t border-line pt-4">
            <span className="font-extrabold text-brand-green">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <button type="button" onClick={onStart} className={`${btn.green} w-full sm:w-auto`}>
        {hasResult ? "Mở hồ sơ của tôi" : hasPaid ? "Bắt đầu chọn" : `Mua trọn bộ ${dong(PRICES.knowdell)}`}
      </button>
      {hasResult && hasPaid && (
        <p className="mt-5">
          <TextLink href="/knowdell/quiz">Sửa lựa chọn của tôi</TextLink>
        </p>
      )}
    </main>
  );
}
