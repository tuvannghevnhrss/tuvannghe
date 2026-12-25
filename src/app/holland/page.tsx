import type { Metadata } from "next";
import Link from "next/link";
import { HollandSample } from "@/components/site/HollandBars";
import { btn, Ticks, Wrap } from "@/components/site/ui";

export const metadata: Metadata = {
  title: "Trắc nghiệm Holland miễn phí | Tư vấn nghề nghiệp",
  description: "Trả lời 54 câu về sở thích theo mô hình Holland (RIASEC), xem điểm cả 6 nhóm và nghề gợi ý. Không cần đăng ký.",
};

export default function HollandPage() {
  return (
    <div className="bg-white text-ink">
      <Wrap className="grid items-center gap-9 py-11 md:grid-cols-2 md:gap-14 md:py-16">
        <div>
          <h1 className="text-balance text-[33px] font-extrabold leading-tight tracking-tight sm:text-[46px]">Trắc nghiệm sở thích nghề nghiệp Holland</h1>
          <p className="mb-6 mt-4 text-lg text-muted">
            Mô hình Holland xếp công việc vào 6 nhóm theo điều bạn thích làm. Bài này cho biết bạn nghiêng về nhóm nào để tìm hiểu trước.
          </p>
          <Ticks items={["Miễn phí, xem đủ điểm 6 nhóm và nghề gợi ý", "Không cần đăng ký, bài làm tự lưu khi bạn dừng giữa chừng", "Kết quả là gợi ý để tìm hiểu, không chọn nghề thay bạn"]} />
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/holland/quiz" className={`${btn.green} w-full sm:w-auto`}>
              Bắt đầu 54 câu hỏi
            </Link>
            <Link href="/holland/result" className={`${btn.outline} w-full sm:w-auto`}>
              Xem kết quả đã làm
            </Link>
          </div>
        </div>
        <HollandSample />
      </Wrap>
    </div>
  );
}
