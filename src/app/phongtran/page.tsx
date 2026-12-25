import type { Metadata } from "next";
import { btn, MentorBand, Wrap } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";

const ZALO = "https://zalo.me/0919122225";

export const metadata: Metadata = {
  title: "Tư vấn hướng nghiệp 1-1 cùng Trần Thanh Phong | Tư vấn nghề nghiệp",
  description:
    "Trò chuyện 1-1 để chọn hướng nghề hoặc chuẩn bị ứng tuyển, từ 500.000 đ. Trao đổi 15 phút miễn phí trước khi đặt lịch.",
  openGraph: {
    title: "Tư vấn hướng nghiệp 1-1 cùng Trần Thanh Phong",
    description: "Trao đổi 15 phút miễn phí để biết buổi tư vấn có hợp với bạn không.",
    type: "website",
    images: ["/avatar-phongtran.jpg"],
  },
  alternates: { canonical: "/phongtran" },
};

const packages = [
  {
    name: "Gỡ rối",
    who: "Đang phân vân giữa vài hướng",
    text: "Một buổi 60 phút để chọn 2 đến 3 hướng nên thử trước, có bản tóm tắt sau buổi.",
    price: 500_000,
  },
  {
    name: "Chuẩn bị ứng tuyển",
    who: "Đã có vị trí muốn ứng tuyển",
    text: "Đọc CV trước, rồi 60 phút phỏng vấn thử và góp ý.",
    price: 700_000,
  },
  {
    name: "Lộ trình cá nhân",
    who: "Chọn ngành hoặc chuyển nghề",
    text: "Trọn bộ trắc nghiệm, hai buổi 90 và 60 phút, kế hoạch 3 đến 6 tháng.",
    price: 1_500_000,
  },
];

const steps = [
  { title: "Nhắn Zalo", text: "Kể ngắn tình huống của bạn. Hai bên trao đổi 15 phút miễn phí để biết có hợp không." },
  { title: "Chọn gói và hẹn lịch", text: "Bạn thanh toán, chọn giờ, rồi gửi kết quả Holland hoặc CV để buổi nói chuyện đi thẳng vào việc." },
  { title: "Nhận bản tóm tắt", text: "Trong 48 giờ sau buổi, bạn có một trang ghi hướng đã chọn, lý do và ba việc cần làm." },
];

const rules = [
  "Không hứa có việc làm và không chọn nghề thay bạn.",
  "Đổi lịch miễn phí nếu báo trước 24 giờ.",
  "Bạn dưới 18 tuổi cần có phụ huynh đồng ý.",
];

export default function MentorPage() {
  return (
    <div className="bg-white text-ink">
      <MentorBand
        as="h1"
        title="Trò chuyện 1-1 để chọn hướng nghề"
        text="Trần Thanh Phong làm nghề nhân sự. Trao đổi 15 phút miễn phí trước để biết buổi tư vấn có hợp với bạn không."
      >
        <a href={ZALO} target="_blank" rel="noopener noreferrer" className={`${btn.navy} w-full md:w-auto`}>
          Nhắn Zalo 0919 122 225
        </a>
        <p className="mt-3.5 text-[15px] text-muted">Mỗi tuần chỉ nhận 3 đến 4 buổi, bạn nên nhắn sớm.</p>
      </MentorBand>

      <section className="py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-7 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Chọn theo tình huống của bạn</h2>
          <ul>
            {packages.map((item) => (
              <li key={item.name} className="grid gap-2 border-t border-line py-6 md:grid-cols-[1fr_1.5fr_auto] md:items-center md:gap-8">
                <div>
                  <h3 className="text-xl font-bold">{item.name}</h3>
                  <p className="text-muted">{item.who}</p>
                </div>
                <p>{item.text}</p>
                <p className="whitespace-nowrap text-2xl font-extrabold text-brand-navy md:text-right">{dong(item.price)}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-line pt-6">Đã mua trọn bộ hướng nghiệp? Bạn được trừ lại {dong(PRICES.knowdell)}.</p>
        </Wrap>
      </section>

      <section className="bg-[#f4f6f3] py-14 sm:py-[72px]">
        <Wrap>
          <h2 className="mb-8 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Buổi tư vấn diễn ra thế nào?</h2>
          <ol className="grid gap-7 md:grid-cols-3 md:gap-9">
            {steps.map((step) => (
              <li key={step.title} className="border-t-4 border-brand-navy pt-5">
                <h3 className="mb-1.5 text-xl font-bold">{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10">
            <h3 className="mb-3 text-xl font-bold">Nói rõ trước với bạn</h3>
            <ul className="list-disc space-y-1.5 pl-5">
              {rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        </Wrap>
      </section>

      <section className="bg-brand-navy py-12 text-white sm:py-14">
        <Wrap className="grid gap-7 md:grid-cols-2 md:items-center md:gap-14">
          <h2 className="text-balance text-[26px] font-extrabold leading-tight sm:text-[34px]">Khi nhắn tin, bạn chỉ cần gửi ba điều</h2>
          <div className="text-lg">
            <p className="py-1.5">Bạn đang học hoặc làm gì</p>
            <p className="py-1.5">Bạn đang phân vân điều gì</p>
            <p className="py-1.5">Bạn cần quyết định trước khi nào</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href={ZALO} target="_blank" rel="noopener noreferrer" className={`${btn.yellow} w-full sm:w-auto`}>
                Nhắn Zalo
              </a>
              <a href="tel:0919122225" className="font-semibold underline underline-offset-4">
                Gọi điện
              </a>
              <a href="mailto:vnhrss@gmail.com" className="font-semibold underline underline-offset-4">
                Gửi email
              </a>
            </div>
          </div>
        </Wrap>
      </section>
    </div>
  );
}
