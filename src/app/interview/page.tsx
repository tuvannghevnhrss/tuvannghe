import type { Metadata } from "next";
import Link from "next/link";
import ContinuePracticeCard from "@/components/interview/ContinuePracticeCard";
import InterviewStart from "@/components/interview/InterviewStart";
import { Faq, TextLink, Wrap } from "@/components/site/ui";
import { INTERVIEW_PACKAGES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";

export const metadata: Metadata = {
  title: "Luyện phỏng vấn với AI, thử miễn phí | Tư vấn nghề nghiệp",
  description: "Nghe câu hỏi theo ngành, trả lời bằng giọng nói và nhận góp ý cho từng câu. Thử ngay, không cần đăng ký.",
};

const faqs = [
  {
    q: "Ba cách luyện khác nhau thế nào?",
    a: "Luyện từng câu giúp bạn sửa kỹ một câu trả lời. Phỏng vấn thử với AI hỏi đáp theo lượt, câu sau dựa vào câu trước. Phỏng vấn như thật là cuộc trò chuyện liên tục, có video và có thể ngắt lời.",
  },
  {
    q: "Có cần chuẩn bị CV hoặc mô tả công việc không?",
    a: "Không cần khi luyện từng câu. Với phỏng vấn thử và phỏng vấn như thật, bạn có thể dán mô tả công việc và tóm tắt CV để câu hỏi sát hơn.",
  },
  {
    q: "Tôi có dùng được trên điện thoại không?",
    a: "Được. Bạn cần cho phép trang dùng micro. Nên chọn chỗ yên tĩnh để máy nghe rõ.",
  },
  {
    q: "Xem lại kết quả ở đâu?",
    a: "Nếu bạn có gói, các buổi luyện nằm trong trang Tiến độ. Kết quả luyện thử chỉ được giữ trên trình duyệt bạn đang dùng.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } })),
};

export default function InterviewHubPage() {
  return (
    <div className="bg-white text-ink">
      <Wrap className="space-y-8 py-11 sm:py-14">
        <ContinuePracticeCard />
        <InterviewStart />
      </Wrap>

      <section className="bg-brand-navy-soft py-10">
        <Wrap className="flex flex-wrap items-center justify-between gap-5">
          <p className="max-w-[640px] text-lg">
            Muốn luyện nhiều buổi và lưu lại tiến bộ? Gói phỏng vấn từ <b>{dong(INTERVIEW_PACKAGES[0].price)}</b>.
          </p>
          <div className="flex gap-6">
            <Link href="/pricing?nhu-cau=phong-van" className="font-semibold text-brand-navy underline underline-offset-4">
              Xem các gói
            </Link>
            <Link href="/interview/dashboard" className="font-semibold text-brand-navy underline underline-offset-4">
              Tiến độ của tôi
            </Link>
          </div>
        </Wrap>
      </section>

      <section className="py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-6 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Câu hỏi thường gặp</h2>
          <Faq items={faqs} />
          <p className="mt-6">
            Chưa rõ nên ứng tuyển vị trí nào? <TextLink href="/career">Tìm nhóm nghề hợp với bạn</TextLink>
          </p>
        </Wrap>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
    </div>
  );
}
