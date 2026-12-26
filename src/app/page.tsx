import Link from "next/link";
import { HollandSample } from "@/components/site/HollandBars";
import { btn, Faq, MentorBand, Wrap } from "@/components/site/ui";

const faqs = [
  {
    q: "Tôi có phải trả tiền không?",
    a: "Trắc nghiệm Holland và luyện thử phỏng vấn đều miễn phí. Bạn chỉ trả tiền khi muốn so sánh nghề, lập kế hoạch hoặc luyện thêm.",
  },
  {
    q: "Kết quả trắc nghiệm có quyết định nghề của tôi không?",
    a: "Không. Kết quả cho biết bạn thích kiểu công việc nào, để bạn có vài hướng nên tìm hiểu trước. Bạn vẫn cần thử việc thật và nói chuyện với người trong nghề.",
  },
  {
    q: "Kết quả và bản ghi âm của tôi được giữ thế nào?",
    a: "Khi chưa đăng nhập, kết quả trắc nghiệm chỉ nằm trên trình duyệt của bạn. Bản ghi âm được gửi tới dịch vụ AI để chuyển thành chữ và góp ý. Nếu bạn dùng gói luyện phỏng vấn, bản ghi được lưu trong tài khoản để bạn nghe lại.",
  },
];

function Compass() {
  return (
    <svg viewBox="0 0 96 96" fill="none" className="hidden h-24 md:block" aria-hidden>
      <circle cx="48" cy="48" r="43" fill="#fff" opacity=".16" />
      <circle cx="48" cy="48" r="34" fill="#fff" />
      <path d="M66 30 54 54 42 42Z" fill="#ffcb2e" />
      <path d="M30 66 42 42 54 54Z" fill="#1d6334" />
      <circle cx="48" cy="48" r="4" fill="#fff" />
    </svg>
  );
}

function Mic() {
  return (
    <svg viewBox="0 0 96 96" fill="none" className="hidden h-24 md:block" aria-hidden>
      <circle cx="48" cy="48" r="43" fill="#fff" opacity=".16" />
      <rect x="36" y="14" width="24" height="42" rx="12" fill="#fff" />
      <path d="M36 26h10M36 34h10M36 42h10" stroke="#22356b" strokeWidth="3" />
      <path d="M27 44a21 21 0 0 0 42 0M48 66v14M36 81h24" stroke="#ffcb2e" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

const door = "flex flex-col items-start gap-3 px-5 py-7 text-white md:min-h-[430px] md:gap-4 md:px-12 md:py-12";

export default function HomePage() {
  return (
    <div className="bg-white text-ink">
      <Wrap className="pb-10 pt-11">
        <h1 className="text-balance text-[33px] font-extrabold leading-tight tracking-tight sm:text-[52px]">Bạn đang cần gì lúc này?</h1>
        <p className="mt-3.5 max-w-[620px] text-lg text-muted">Chọn một việc để bắt đầu. Bạn thử trước, thấy hợp rồi mới trả phí.</p>
      </Wrap>

      <Wrap>
        <div className="grid overflow-hidden rounded-2xl md:grid-cols-2">
          <section className={`${door} bg-brand-green`}>
            <Compass />
            <h2 className="text-balance text-[25px] font-extrabold leading-tight md:text-4xl">Tôi chưa biết mình hợp nghề gì</h2>
            <p className="max-w-[430px] md:text-lg">Trả lời 54 câu về sở thích để xem nhóm nghề hợp với bạn.</p>
            <Link href="/holland/quiz" className={`${btn.yellow} mt-2 w-full md:mt-auto md:w-auto`}>
              Làm trắc nghiệm miễn phí
            </Link>
            <p className="text-[15px]">Không cần đăng ký để làm.</p>
          </section>
          <section className={`${door} bg-brand-navy`}>
            <Mic />
            <h2 className="text-balance text-[25px] font-extrabold leading-tight md:text-4xl">Tôi sắp đi phỏng vấn</h2>
            <p className="max-w-[430px] md:text-lg">Nghe câu hỏi, trả lời bằng giọng nói và nhận góp ý cho từng câu.</p>
            <Link href="/interview" className={`${btn.yellow} mt-2 w-full md:mt-auto md:w-auto`}>
              Trả lời thử câu đầu tiên
            </Link>
            <p className="text-[15px]">Xem câu hỏi không cần đăng ký. AI góp ý thử 3 câu khi đăng nhập.</p>
          </section>
        </div>
      </Wrap>

      <section className="py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-8 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Bạn sẽ nhận được gì?</h2>
          <div className="grid gap-9 md:grid-cols-2 md:gap-14">
            <div>
              <h3 className="mb-4 text-xl font-bold">Sau bài trắc nghiệm</h3>
              <HollandSample />
            </div>
            <div>
              <h3 className="mb-4 text-xl font-bold">Sau mỗi câu phỏng vấn</h3>
              <div className="rounded-2xl border border-line p-5 sm:p-7">
                <p className="text-sm font-semibold text-muted">Góp ý minh họa</p>
                <p className="mb-4 mt-1 text-xl font-bold">Sửa trước: nói rõ kết quả bạn tạo ra</p>
                <p className="mb-1.5 text-[15px] font-bold">Bạn đã nói</p>
                <blockquote className="rounded-xl bg-[#f1f3f1] px-4 py-3.5">
                  “Em phụ trách fanpage của câu lạc bộ, <mark className="rounded bg-brand-yellow px-1">công việc khá tốt</mark>.”
                </blockquote>
                <p className="mb-1.5 mt-4 text-[15px] font-bold">Thử nói lại</p>
                <blockquote className="rounded-xl bg-brand-green-soft px-4 py-3.5">
                  “Em phụ trách fanpage của câu lạc bộ. Trong ba tháng, em đăng đều mỗi tuần và <b>kéo được 120 bạn đăng ký sự kiện</b>.”
                </blockquote>
              </div>
            </div>
          </div>
        </Wrap>
      </section>

      <MentorBand
        title="Cần một người gỡ rối cùng bạn?"
        text="Trần Thanh Phong làm nghề nhân sự, giúp bạn đọc kết quả, chọn hướng đi và chuẩn bị ứng tuyển qua buổi trò chuyện 1-1."
      >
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
    </div>
  );
}
