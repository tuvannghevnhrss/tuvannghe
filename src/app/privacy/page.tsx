import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Quyền riêng tư của phân hệ Nhà tuyển dụng | Tư vấn nghề",
  description:
    "Dữ liệu ứng viên nằm ở đâu, CV đi qua những nơi nào, khi nào được gửi tới nhà cung cấp AI, và cách xóa hoặc ẩn danh dữ liệu.",
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
};

/** Cập nhật mỗi khi phân hệ đổi cách xử lý dữ liệu. */
const UPDATED = "10/12/2026";

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="mt-9">
    <h2 id={id} className="text-xl font-semibold text-slate-950">{title}</h2>
    <div className="mt-3 space-y-3 text-sm leading-6 text-slate-700">{children}</div>
  </section>
);

const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="list-disc space-y-2 pl-5">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
);

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 pb-12 pt-10 text-slate-800 sm:pt-14">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Quyền riêng tư</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-950">Dữ liệu của phân hệ Nhà tuyển dụng được xử lý thế nào</h1>
        <p className="mt-3 text-sm text-slate-600">Cập nhật lần cuối: {UPDATED}</p>
        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Trang này chỉ nói về <b>phân hệ Nhà tuyển dụng</b> (<Link className="underline" href="/nhatuyendung">/nhatuyendung</Link>). Các phần khác của
          tuvannghe.com có dữ liệu và cách xử lý riêng, không nằm trong trang này.
        </p>
      </header>

      <Section id="vai-tro" title="Ai chịu trách nhiệm với dữ liệu ứng viên">
        <p>
          Bạn (doanh nghiệp hoặc người làm tuyển dụng) quyết định thu thập hồ sơ ứng viên nào và dùng vào việc gì, nên bạn là bên chịu trách nhiệm với dữ liệu
          của ứng viên. Công cụ này chỉ giúp bạn lưu, sắp xếp và xử lý dữ liệu đó trên máy của bạn. Bạn cần có căn cứ hợp pháp để xử lý dữ liệu cá nhân của
          ứng viên (thường là sự đồng ý của họ) và thông báo cho họ biết; tham khảo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân.
        </p>
        <p>Công cụ có sẵn chỗ ghi nhận đồng ý, thời hạn lưu, ẩn danh hóa và xóa theo yêu cầu (xem mục 6), nhưng không thay cho nghĩa vụ pháp lý của bạn.</p>
      </Section>

      <Section id="luu-o-dau" title="1. Dữ liệu ứng viên được lưu ở đâu">
        <List
          items={[
            <>Hồ sơ ứng viên, lịch sử, vòng phỏng vấn, việc cần làm, chi phí tuyển dụng, mẫu tin và cài đặt được lưu <b>trong trình duyệt trên máy bạn</b> (IndexedDB), tách riêng theo tài khoản đăng nhập.</>,
            <>Máy chủ của chúng tôi <b>không có bảng, file hay log nào chứa hồ sơ ứng viên</b>. Vì vậy chúng tôi không xem được dữ liệu của bạn, và cũng không khôi phục được nếu bạn xóa dữ liệu trình duyệt hoặc đổi máy mà chưa sao lưu.</>,
            <>Nội dung chữ của CV chỉ được giữ lại trong trình duyệt để bạn chấm lại cho vị trí khác. Bạn tắt hoặc xóa tính năng này ở Cài đặt → Dữ liệu. File CV gốc không được lưu.</>,
            <>Cấu hình AI (kể cả API key của bạn) lưu trong bộ nhớ của trình duyệt (localStorage), theo tài khoản, trên máy này.</>,
          ]}
        />
      </Section>

      <Section id="may-chu" title="2. Điều gì đi qua máy chủ">
        <List
          items={[
            <><b>Đọc file CV:</b> khi bạn tải CV (PDF, Word), file được gửi tới máy chủ chỉ để đọc ra chữ rồi trả lại ngay. Máy chủ không lưu file hay nội dung và không ghi chúng vào log.</>,
            <><b>Gọi AI:</b> khi bạn bật chế độ tự động (API key của bạn), máy chủ chuyển nội dung bạn gửi (CV, mô tả vị trí, tin nhắn cần viết lại, mô tả ngắn để soạn JD) tới nhà cung cấp bạn chọn rồi trả kết quả về. API key được gửi kèm từng lời gọi, <b>không được lưu</b> và không được ghi vào log.</>,
            <><b>Giới hạn lượt dùng:</b> để chống lạm dụng, máy chủ lưu số lượt gọi theo mã tài khoản và khung giờ/ngày. Chỉ lưu con số đếm, không lưu nội dung nào.</>,
            <><b>Đăng nhập:</b> tài khoản được quản lý bằng dịch vụ đăng nhập của tuvannghe.com. Máy chủ web chạy trên nền tảng lưu trữ bên thứ ba nên các yêu cầu đi qua hạ tầng đó.</>,
          ]}
        />
      </Section>

      <Section id="ai" title="3. Khi nào dữ liệu được gửi tới nhà cung cấp AI">
        <List
          items={[
            <>Chỉ khi bạn <b>chủ động</b> bật chế độ API và bấm phân tích / soạn / viết lại. Nhà cung cấp là OpenAI, Anthropic hoặc Google tùy bạn chọn, theo điều khoản và chính sách của hãng đó, dưới tài khoản và API key của bạn.</>,
            <>Mặc định công cụ <b>che SĐT, email, số giấy tờ và ngày sinh</b> trong CV trước khi gửi. Họ tên và các nội dung khác trong CV vẫn được gửi. Bạn có thể tắt việc che, nhưng không nên.</>,
            <>Chế độ <b>miễn phí (copy-dán)</b> không gửi gì từ công cụ của chúng tôi: bạn tự copy nội dung sang ứng dụng AI bạn dùng và tự chịu trách nhiệm với việc đó.</>,
            <>Kết quả AI chỉ là gợi ý và có thể sai. Công cụ không tự ra quyết định tuyển hay loại ứng viên.</>,
          ]}
        />
      </Section>

      <Section id="sao-luu" title="4. Sao lưu và chia sẻ file">
        <List
          items={[
            <>File sao lưu Excel chứa dữ liệu cá nhân của ứng viên và do bạn giữ. Chỉ chia sẻ trong nhóm tuyển dụng. Nội dung chữ của CV chỉ có trong file khi bạn tự chọn “Kèm nội dung CV”.</>,
            <>Tính năng “Liên kết file Excel” ghi vào đúng file bạn chọn, trên máy hoặc thư mục dùng chung của bạn (ví dụ OneDrive). Việc ai xem được file đó do bạn quản lý.</>,
            <>Bản sao lưu đã tải trước khi ẩn danh hóa vẫn còn dữ liệu cũ; bạn cần tự xóa chúng.</>,
          ]}
        />
      </Section>

      <Section id="giu-bao-lau" title="5. Giữ dữ liệu bao lâu">
        <List
          items={[
            <>Hồ sơ được giữ theo thời hạn bạn đặt (mặc định 12 tháng kể từ lần hoạt động cuối của người đó; chọn 6, 12, 24 hoặc 36 tháng ở Cài đặt).</>,
            <>Hết hạn, hoặc khi ứng viên không đồng ý, công cụ nhắc bạn <b>gia hạn</b> (kèm lý do) hoặc <b>ẩn danh hóa</b>. Công cụ không tự xóa dữ liệu.</>,
            <>“Ẩn hồ sơ” chỉ bỏ hồ sơ khỏi danh sách và báo cáo; dữ liệu vẫn còn trong máy cho tới khi ẩn danh hóa.</>,
          ]}
        />
      </Section>

      <Section id="quyen" title="6. Quyền của ứng viên và cách xử lý yêu cầu">
        <List
          items={[
            <><b>Ghi nhận đồng ý:</b> mỗi hồ sơ có trạng thái đồng ý xử lý dữ liệu (đã đồng ý / chưa xác nhận / từ chối), ngày và ghi chú nguồn đồng ý; có mẫu tin “Xin đồng ý lưu hồ sơ”.</>,
            <><b>Xóa theo yêu cầu:</b> nút “Xóa dữ liệu theo yêu cầu của ứng viên” trong hồ sơ ẩn danh hóa ngay mọi hồ sơ của cùng một người, kể cả hồ sơ đã ẩn.</>,
            <><b>Ẩn danh hóa</b> xóa họ tên, SĐT, email, link và tên file CV, ghi chú tự do, nội dung CV đã lưu, nội dung lịch sử và nhận xét phỏng vấn. Vị trí, nguồn, trạng thái, ngày và điểm được giữ để báo cáo thống kê không đổi. Thao tác này <b>không hoàn tác được</b>.</>,
            <>Chỉnh sửa hoặc xem dữ liệu của một ứng viên: bạn làm trực tiếp trong hồ sơ, hoặc xuất ra Excel.</>,
          ]}
        />
        <p>Nếu ứng viên liên hệ trực tiếp với chúng tôi về dữ liệu họ đã gửi cho bạn, chúng tôi chỉ có thể hướng dẫn họ liên hệ với bạn, vì chúng tôi không giữ dữ liệu đó.</p>
      </Section>

      <Section id="luu-y" title="Những điều cần biết">
        <List
          items={[
            "Xóa dữ liệu trình duyệt hoặc đổi máy mà chưa sao lưu là mất dữ liệu. Hãy sao lưu thường xuyên.",
            "Dùng máy chung: bấm “Xóa hàng chờ” ở Phân tích CV và xóa API key trong Cài đặt sau khi dùng.",
            "Không dùng tuổi, giới tính, quê quán, hôn nhân, ngoại hình, tôn giáo làm tiêu chí tuyển chọn; công cụ cảnh báo khi mô tả công việc có các yêu cầu này.",
            "Trang này mô tả cách phân hệ hoạt động, không phải tư vấn pháp lý. Nếu doanh nghiệp bạn có nghĩa vụ pháp lý riêng về dữ liệu cá nhân, hãy tham khảo người có chuyên môn.",
          ]}
        />
        <p>
          Hướng dẫn sử dụng chi tiết ở <Link className="underline" href="/nhatuyendung/app/huong-dan">trang Hướng dẫn</Link>.
        </p>
      </Section>
    </article>
  );
}
