import type { Metadata } from "next";
import Link from "next/link";
import { HollandSample } from "@/components/site/HollandBars";
import { btn, Faq, MentorBand, TextLink, Wrap } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";

export const metadata: Metadata = {
  title: "Trắc nghiệm hướng nghiệp Holland miễn phí | Tư vấn nghề nghiệp",
  description:
    "Trả lời 54 câu về sở thích để xem nhóm nghề hợp với bạn. Miễn phí, xem đủ kết quả, không cần đăng ký để làm bài.",
};

const steps = [
  { title: "Sở thích nghề nghiệp", text: "Trắc nghiệm Holland cho biết nhóm nghề nên tìm hiểu.", note: "Miễn phí, xem đủ 6 nhóm" },
  { title: "Điều quan trọng với bạn", text: "Chọn những giá trị bạn cần có ở một công việc.", note: "Có trong trọn bộ" },
  { title: "So sánh và thử nghề", text: "So sánh 3 nghề bạn đang cân nhắc và lập kế hoạch thử trong 30 ngày.", note: "Có trong trọn bộ" },
];

const faqs = [
  {
    q: "Nên làm Holland hay MBTI trước?",
    a: "Nên làm Holland trước, vì bài này hỏi thẳng về loại công việc bạn thích. MBTI nói về cách bạn suy nghĩ và làm việc, phù hợp để hiểu thêm bản thân, không nên dùng một mình để chọn nghề.",
  },
  {
    q: "Tôi đã đi làm rồi, có nên làm không?",
    a: "Có, nhất là khi bạn muốn đổi ngành hoặc đổi môi trường làm việc. Hãy so kết quả với những việc bạn từng thấy thích và từng thấy mệt.",
  },
  {
    q: "Có kết quả rồi, tôi nên làm gì tiếp?",
    a: "Chọn 2 đến 3 nghề trong nhóm gợi ý, đọc tin tuyển dụng và nói chuyện với người đang làm. Trọn bộ hướng nghiệp giúp bạn so sánh các nghề đó và lên lịch thử trong 30 ngày.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } })),
};

export default function CareerPage() {
  return (
    <div className="bg-white text-ink">
      <Wrap className="grid items-center gap-9 py-11 md:grid-cols-2 md:gap-14 md:py-14">
        <div>
          <h1 className="text-balance text-[33px] font-extrabold leading-tight tracking-tight sm:text-[52px]">Tìm nhóm nghề hợp với bạn</h1>
          <p className="mb-7 mt-4 text-lg text-muted">Trả lời theo điều bạn thật sự thích. Không có câu đúng hay sai.</p>
          <Link href="/holland/quiz" className={`${btn.green} w-full sm:w-auto`}>
            Bắt đầu 54 câu hỏi
          </Link>
          <p className="mt-3.5 text-[15px] text-muted">Miễn phí, xem đủ kết quả. Không cần đăng ký để làm bài.</p>
        </div>
        <HollandSample />
      </Wrap>

      <section className="bg-brand-green-soft py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-9 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Đi từng bước, dừng lúc nào cũng được</h2>
          <ol className="grid gap-7 md:grid-cols-3 md:gap-0">
            {steps.map((step, index) => (
              <li key={step.title} className={`border-t-[6px] pt-6 md:pr-7 ${index === 0 ? "border-brand-green" : "border-[#9dbd9f]"}`}>
                <h3 className="mb-1.5 text-xl font-bold">{step.title}</h3>
                <p>{step.text}</p>
                <p className="mt-3 font-bold">{step.note}</p>
              </li>
            ))}
          </ol>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/payment?product=knowdell" className={`${btn.green} w-full sm:w-auto`}>
              Mua trọn bộ {dong(PRICES.knowdell)}
            </Link>
            <span>
              Muốn hiểu thêm phong cách làm việc? <TextLink href="/mbti">Làm MBTI miễn phí</TextLink>
            </span>
          </div>
        </Wrap>
      </section>

      <MentorBand title="Có kết quả rồi mà vẫn phân vân?" text="Mang kết quả đến buổi 1-1 để cùng chọn ra 2 đến 3 hướng nên thử trước.">
        <Link href="/phongtran" className={`${btn.navy} w-full md:w-auto`}>
          Xem tư vấn 1-1
        </Link>
      </MentorBand>

      <section className="py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-6 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Câu hỏi thường gặp</h2>
          <Faq items={faqs} />
        </Wrap>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
    </div>
  );
}
