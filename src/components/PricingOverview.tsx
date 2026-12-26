import Link from "next/link";
import { btn, Faq, TextLink, Ticks, Wrap } from "@/components/site/ui";
import { INTERVIEW_PACKAGES, MODULE_NAMES, PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";
import { ROOM_MINUTES } from "@/lib/interview/limits";
import { UPGRADE_WINDOW_DAYS } from "@/lib/pricing";

type Tab = "career" | "interview";

const TABS: { id: Tab; label: string; href: string }[] = [
  { id: "career", label: "Hướng nghiệp", href: "/pricing" },
  { id: "interview", label: "Luyện phỏng vấn", href: "/pricing?nhu-cau=phong-van" },
];

const NOTICE: Record<string, { title: string; text: string }> = {
  quota: { title: "Bạn đã dùng hết lượt của cách luyện này", text: "Chọn gói cao hơn để luyện tiếp." },
  package: {
    title: "Cách luyện này cần có gói phù hợp",
    text: "Bạn vẫn luyện thử từng câu miễn phí được. Xem bảng dưới để biết gói nào có cách luyện bạn vừa chọn.",
  },
};

const sessions = (count: number | "unlimited") => (count === 0 ? "Không có" : count === "unlimited" ? "Không giới hạn" : `${count} buổi`);

const ROWS = [
  { label: MODULE_NAMES["module-1"], note: "Mỗi buổi 5 câu. Trả lời xong câu nào, AI góp ý câu đó để bạn nói lại.", cells: INTERVIEW_PACKAGES.map((pkg) => sessions(pkg.limits.module1)) },
  { label: MODULE_NAMES["module-2"], note: "Mỗi buổi 6 câu. AI hỏi tiếp theo câu trả lời của bạn, góp ý ở cuối buổi.", cells: INTERVIEW_PACKAGES.map((pkg) => sessions(pkg.limits.module2)) },
  { label: MODULE_NAMES["module-3"], note: `Nói chuyện liền mạch với AI, tối đa ${ROOM_MINUTES} phút mỗi buổi. Góp ý ở cuối buổi.`, cells: INTERVIEW_PACKAGES.map((pkg) => sessions(pkg.limits.module3)) },
  { label: "Tặng kèm hướng nghiệp", note: "So sánh 3 nghề và lên kế hoạch 30 ngày để thử nghề.", cells: INTERVIEW_PACKAGES.map((pkg) => pkg.limits.assessments) },
];

const faqs: Record<Tab, { q: string; a: string }[]> = {
  career: [
    {
      q: "Bản miễn phí khác trọn bộ ở đâu?",
      a: "Bản miễn phí cho biết bạn thích nhóm nghề nào. Trọn bộ giúp bạn chọn giữa vài nghề cụ thể: làm rõ điều bạn cần ở công việc, chấm điểm 3 nghề và lên lịch thử.",
    },
    { q: "Tôi có phải làm hết trong một lần không?", a: "Không. Kết quả được lưu trong tài khoản, bạn quay lại làm tiếp lúc nào cũng được." },
  ],
  interview: [
    {
      q: "Nâng cấp gói tính tiền thế nào?",
      a: `Trong ${UPGRADE_WINDOW_DAYS} ngày kể từ lúc mua, bạn chỉ trả phần chênh lệch giữa hai gói. Trang thanh toán tự trừ số tiền này.`,
    },
    { q: "Nên chọn gói nào nếu mới bắt đầu?", a: "Hãy luyện thử miễn phí vài câu trước. Nếu thấy hợp, gói Khởi động đủ cho một đợt ứng tuyển ngắn." },
  ],
};

function CareerPlans() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="flex flex-col rounded-2xl border border-line p-6 sm:p-9">
        <h2 className="text-xl font-bold">Bắt đầu</h2>
        <p className="mb-4 text-[40px] font-extrabold leading-tight sm:text-[44px]">Miễn phí</p>
        <Ticks items={["Điểm cả 6 nhóm Holland", "Nghề gợi ý cho các nhóm nổi bật", "Kiểu tính cách MBTI"]} />
        <Link href="/holland/quiz" className={`${btn.outline} mt-8`}>
          Làm trắc nghiệm miễn phí
        </Link>
      </section>
      <section className="flex flex-col rounded-2xl bg-brand-green-soft p-6 sm:p-9">
        <h2 className="text-xl font-bold">Trọn bộ hướng nghiệp</h2>
        <p className="mb-4 text-[40px] font-extrabold leading-tight sm:text-[44px]">{dong(PRICES.knowdell)}</p>
        <Ticks items={["Điều quan trọng với bạn khi chọn việc", "So sánh 3 nghề bạn đang cân nhắc", "Kế hoạch 30 ngày để thử nghề"]} />
        <Link href="/payment?product=knowdell" className={`${btn.green} mt-8`}>
          Mua trọn bộ
        </Link>
      </section>
    </div>
  );
}

function InterviewPlans() {
  return (
    <>
      <p className="mb-7 text-lg text-muted">
        Luyện thử miễn phí trước, rồi chọn gói theo lịch phỏng vấn. <TextLink href="/interview">Luyện thử một câu</TextLink>
      </p>

      {/* Máy tính: một bảng để so sánh theo hàng */}
      <table className="hidden w-full border-collapse text-center text-[17px] md:table">
        <thead>
          <tr>
            <td />
            {INTERVIEW_PACKAGES.map((pkg) => (
              <th key={pkg.id} scope="col" className={`rounded-t-2xl px-4 pb-5 pt-6 font-normal ${pkg.popular ? "bg-brand-navy-soft" : ""}`}>
                <span className="block text-xl font-bold">{pkg.name}</span>
                <span className="block text-[32px] font-extrabold leading-snug">{dong(pkg.price)}</span>
                <span className="text-muted">{pkg.duration} ngày</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="border-t border-line py-4 text-left font-semibold">
                {row.label}
                <span className="block max-w-[340px] text-[15px] font-normal text-muted">{row.note}</span>
              </th>
              {row.cells.map((cell, index) => (
                <td key={index} className={`border-t border-line px-4 py-4 ${INTERVIEW_PACKAGES[index].popular ? "bg-brand-navy-soft" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <td />
            {INTERVIEW_PACKAGES.map((pkg) => (
              <td key={pkg.id} className={`rounded-b-2xl px-4 py-6 ${pkg.popular ? "bg-brand-navy-soft" : ""}`}>
                <Link href={`/payment?product=${pkg.id}`} className={`${pkg.popular ? btn.navy : btn.outline} w-full`}>
                  Chọn {pkg.name}
                </Link>
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {/* Điện thoại: từng gói một */}
      <div className="space-y-5 md:hidden">
        {INTERVIEW_PACKAGES.map((pkg, index) => (
          <section key={pkg.id} className={`rounded-2xl p-6 ${pkg.popular ? "bg-brand-navy-soft" : "border border-line"}`}>
            <h2 className="text-xl font-bold">{pkg.name}</h2>
            <p className="text-[32px] font-extrabold leading-snug">{dong(pkg.price)}</p>
            <p className="text-muted">{pkg.duration} ngày</p>
            <dl className="my-5 divide-y divide-line">
              {ROWS.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 py-2.5">
                  <dt>
                    <span className="font-semibold">{row.label}</span>
                    <span className="block text-[15px] text-muted">{row.note}</span>
                  </dt>
                  <dd className="shrink-0 font-bold">{row.cells[index]}</dd>
                </div>
              ))}
            </dl>
            <Link href={`/payment?product=${pkg.id}`} className={`${pkg.popular ? btn.navy : btn.outline} w-full`}>
              Chọn {pkg.name}
            </Link>
          </section>
        ))}
      </div>
      <p className="mt-6 text-muted">Nâng cấp trong {UPGRADE_WINDOW_DAYS} ngày đầu, bạn chỉ trả phần chênh lệch.</p>
    </>
  );
}

export default function PricingOverview({ reason, tab }: { reason?: string; tab: Tab }) {
  const notice = reason ? NOTICE[reason] : undefined;

  return (
    <div className="bg-white text-ink">
      <Wrap className="py-11 sm:py-14">
        {notice && (
          <div className="mb-8 rounded-2xl bg-[#fff4cf] p-5" role="status">
            <p className="font-bold">{notice.title}</p>
            <p>{notice.text}</p>
          </div>
        )}
        <h1 className="text-[33px] font-extrabold leading-tight tracking-tight sm:text-[52px]">Bạn muốn làm gì?</h1>
        <nav aria-label="Chọn nhu cầu" className="mb-9 mt-6 flex w-full rounded-2xl bg-[#eceeec] p-1.5 sm:inline-flex sm:w-auto">
          {TABS.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              scroll={false}
              aria-current={item.id === tab ? "page" : undefined}
              className={`flex-1 whitespace-nowrap rounded-xl px-4 py-3 text-center font-bold sm:px-7 ${item.id === tab ? "bg-white shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {tab === "career" ? <CareerPlans /> : <InterviewPlans />}

        <div className="mt-14">
          <Faq items={faqs[tab]} />
          <p className="border-t border-line pt-6">
            Muốn trò chuyện với người thật? <TextLink href="/phongtran">Xem tư vấn 1-1</TextLink>
          </p>
        </div>
      </Wrap>
    </div>
  );
}
