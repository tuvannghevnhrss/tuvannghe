import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Công cụ quản lý tuyển dụng cho doanh nghiệp | Tư vấn nghề",
  description:
    "Sàng lọc CV bằng AI, theo dõi ứng viên, soạn tin nhắn và báo cáo tuyển dụng ngay trên trình duyệt. Dữ liệu ứng viên lưu trên máy của bạn.",
  alternates: { canonical: "/nhatuyendung" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "Nhà tuyển dụng | Tư vấn nghề",
    description: "Sàng lọc CV, theo dõi ứng viên và báo cáo tuyển dụng. Không cần cài đặt.",
    type: "website",
  },
};

const BENEFITS = [
  ["Sàng lọc CV nhanh hơn", "Đọc CV PDF/Word, để AI chấm mức phù hợp với mô tả công việc kèm dẫn chứng. Người quyết định vẫn là bạn."],
  ["Không sót ứng viên", "Theo dõi từng bước từ nhận CV đến đi làm, nhắc lịch phỏng vấn, offer sắp hết hạn, hồ sơ tồn đọng."],
  ["Nhắn tin nhất quán", "Mẫu thư mời phỏng vấn, offer, từ chối khéo tự điền tên và lịch hẹn, gửi qua Email hoặc Zalo của bạn."],
  ["Biết nguồn nào hiệu quả", "Phễu tuyển dụng, tỷ lệ chuyển đổi theo nguồn, người qua thử việc, chi phí trên mỗi người tuyển được và tiến độ từng vị trí."],
  ["Kho ứng viên và phỏng vấn nhiều vòng", "Một người nhiều lần ứng tuyển, chấm lại CV cho vị trí khác, lịch phỏng vấn tuần, phiếu đánh giá và file mời họp."],
  ["Nhập từ file và làm hàng loạt", "Nhập danh sách từ TopCV, VietnamWorks; chọn nhiều hồ sơ để đổi trạng thái, nhắn nhóm, hoàn tác."],
  ["Thư offer và dữ liệu cá nhân", "Xuất thư mời nhận việc Word/PDF; theo dõi đồng ý xử lý dữ liệu, thời hạn lưu và ẩn danh hóa."],
];

const STEPS = [
  ["Đăng nhập", "Chỉ cần trình duyệt Chrome, Edge, Safari hoặc Firefox. Không cài phần mềm."],
  ["Tạo vị trí tuyển", "Nhập mô tả công việc và yêu cầu bắt buộc, ưu tiên."],
  ["Tải CV lên", "Dùng API key AI của bạn để chấm tự động, hoặc copy prompt sang ChatGPT, Gemini, Claude miễn phí."],
  ["Theo dõi và báo cáo", "Cập nhật trạng thái, gửi tin, xem báo cáo và sao lưu ra Excel."],
];

const PRIVACY = [
  "Hồ sơ ứng viên được lưu trong trình duyệt trên máy bạn, không lưu trên máy chủ của chúng tôi.",
  "Khi bạn tải CV, máy chủ chỉ đọc nội dung chữ rồi trả lại ngay, không lưu file hay nội dung.",
  "Nếu dùng chấm tự động, nội dung CV được chuyển tới nhà cung cấp AI bạn chọn, bằng API key của bạn. SĐT, email, số giấy tờ và ngày sinh được che theo mặc định.",
  "Bạn xuất toàn bộ dữ liệu ra file Excel bất cứ lúc nào.",
];

const ctaClass =
  "inline-block rounded-full bg-blue-600 px-6 py-3 text-base font-semibold text-white transition hover:bg-blue-700";

export default function RecruiterLandingPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-8 pt-10 text-slate-800 sm:pt-14">
      <header className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Dành cho nhà tuyển dụng</p>
        <h1 className="mx-auto mt-3 max-w-3xl text-3xl font-bold text-slate-950 sm:text-4xl">
          Quản lý tuyển dụng gọn trong trình duyệt, dữ liệu ứng viên ở trên máy bạn
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-600">
          Sàng lọc CV, theo dõi tiến độ, soạn tin nhắn và báo cáo cho nhóm tuyển dụng nhỏ, thay cho những bảng tính rời rạc.
        </p>
        <Link href="/nhatuyendung/app" prefetch={false} className={`${ctaClass} mt-7`}>
          Bắt đầu miễn phí
        </Link>
      </header>

      <section aria-labelledby="loi-ich" className="mt-14">
        <h2 id="loi-ich" className="text-xl font-semibold text-slate-950">Bạn được gì</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {BENEFITS.map(([title, text]) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="cach-dung" className="mt-12">
        <h2 id="cach-dung" className="text-xl font-semibold text-slate-950">Cách hoạt động</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700">
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="du-lieu" className="mt-12 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <h2 id="du-lieu" className="text-xl font-semibold text-emerald-950">Dữ liệu ứng viên ở trên máy bạn</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-emerald-950">
          {PRIVACY.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className="mt-3 text-sm text-emerald-900">
          Vì vậy, xóa dữ liệu trình duyệt hoặc đổi máy mà chưa sao lưu sẽ mất dữ liệu. Phiên bản này chưa đồng bộ giữa nhiều người. Chi tiết ở <Link href="/privacy" className="font-medium underline">trang quyền riêng tư</Link>.
        </p>
      </section>

      <div className="mt-12 text-center">
        <Link href="/nhatuyendung/app" prefetch={false} className={ctaClass}>
          Bắt đầu miễn phí
        </Link>
      </div>
    </div>
  );
}
