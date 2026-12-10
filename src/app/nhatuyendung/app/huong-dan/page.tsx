import Link from "next/link";
import type { ReactNode } from "react";

const link = "font-medium text-blue-700 underline";
const App = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link className={link} href={`/nhatuyendung/app${to}`}>{children}</Link>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-5">
    <h3 className="font-semibold text-slate-900">{title}</h3>
    <div className="mt-2 space-y-2">{children}</div>
  </section>
);

export default function GuidePage() {
  return (
    <article className="max-w-3xl rounded-xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-700">
      <h2 className="text-lg font-semibold text-slate-900">Hướng dẫn sử dụng</h2>

      <Section title="Lần đầu (làm một lần)">
        <ol className="list-decimal space-y-1 pl-5">
          <li><App to="/cai-dat">Cài đặt</App>: nhập tên công ty, SĐT và email tuyển dụng, địa điểm phỏng vấn, nguồn tuyển, nhân viên, và chọn “Tôi là”.</li>
          <li><App to="/vi-tri">Vị trí tuyển</App>: nhập mô tả công việc và ghi rõ yêu cầu BẮT BUỘC, ƯU TIÊN. AI chấm theo đúng nội dung này. Tuyển lại vị trí cũ thì bấm “Mở đợt tuyển mới”: báo cáo tiến độ chỉ tính CV nhận từ ngày mở đợt.</li>
          <li>Chỉnh lại các mẫu tin nhắn cho đúng giọng công ty.</li>
          <li>Chọn cách dùng AI: <b>miễn phí</b> (copy-dán với ChatGPT, Gemini, Claude bản web) hoặc <b>tự động</b> (API key của bạn, nhà cung cấp tính phí).</li>
          <li>Đã dùng bản HTML: <App to="/cai-dat#du-lieu">nhập file Excel cũ</App> và chọn “Thay thế”.</li>
        </ol>
      </Section>

      <Section title="Hằng ngày">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Xem <App to="">Việc cần làm</App>: lịch phỏng vấn, offer quá hạn, CV tồn, người sắp nhận việc, hồ sơ lâu chưa cập nhật.</li>
          <li>
            <App to="/phan-tich-cv">Phân tích CV</App>: chọn vị trí và nguồn, kéo thả file. Chế độ miễn phí: bấm “Copy prompt”, dán vào AI chat,
            copy toàn bộ câu trả lời, dán lại rồi bấm “Đọc kết quả”. Xem lại, sửa nếu cần, chọn quyết định và lưu.
          </li>
          <li>Có file Excel/CSV tải từ TopCV, VietnamWorks…: ở <App to="/phan-tich-cv">Phân tích CV</App> chọn tab “Nhập từ Excel”, ghép cột (hệ thống tự đoán và nhớ theo nguồn), xem trước rồi nhập. Dòng trùng SĐT/email được báo để bạn chọn bỏ qua hoặc vẫn tạo hồ sơ ứng tuyển mới.</li>
          <li><App to="/ung-vien">Ứng viên</App>: bấm vào một người để mở hồ sơ. Hồ sơ chia tab (Thông tin, Phỏng vấn, Offer & thử việc, Dữ liệu cá nhân, Lịch sử); thanh trên cùng luôn hiện để đổi trạng thái và soạn tin. Sửa ở bất kỳ tab nào rồi bấm <b>Lưu thay đổi</b> ở cuối một lần; tab nào còn thay đổi chưa lưu có dấu chấm cam. Kanban cho phép kéo thả.</li>
          <li>Làm việc với nhiều người cùng lúc: tick ô đầu dòng (hoặc “Chọn tất cả … đang lọc”), rồi dùng thanh hành động: đổi trạng thái, phân công, ẩn, soạn tin cho nhóm, xuất Excel. Sau mỗi thao tác có nút “Hoàn tác” trong 10 giây.</li>
          <li><App to="/kho-ung-vien">Kho ứng viên</App>: mỗi người một dòng, gộp các lần ứng tuyển theo SĐT (hoặc email). Mặc định hiện người đã loại, lưu pool hoặc từ chối offer; bấm “Ứng tuyển vị trí mới” để tạo hồ sơ cho vị trí khác, hoặc chấm lại bằng nội dung CV đã lưu mà không cần tải lại file.</li>
          <li>Gọi điện cho ứng viên: trong hồ sơ, mục “Kết quả liên hệ” có 4 nút nhanh (Không nghe máy, Hẹn gọi lại, Đã trao đổi, Sai số). Hai nút đầu hỏi ngày gọi lại và tự tạo việc “Gọi lại …”; không nghe máy 3 lần liên tiếp thì hệ thống gợi ý chuyển sang “Loại – Không liên lạc được”. Việc của bạn đến hạn hiện ở ô “Việc hôm nay / quá hạn” trên trang Tổng quan, tick để hoàn thành; cũng tạo được việc tự do ở thẻ “Việc cần làm của nhóm”.</li>
          <li>Phỏng vấn nhiều vòng: trong hồ sơ, mục “Phỏng vấn” → “+ Thêm vòng” (loại vòng, ngày giờ, địa điểm hoặc link họp, người phỏng vấn). Sau buổi PV, bấm “Sửa / chấm điểm” để nhập phiếu đánh giá; có thể “In phiếu đánh giá” cho người phỏng vấn điền tay, và tải lời mời họp (.ics) hoặc thêm vào Google Calendar. <App to="/lich-pv">Lịch PV</App> xem theo tuần và cảnh báo khi một người phỏng vấn bị trùng giờ. Tiêu chí chấm lấy từ yêu cầu BẮT BUỘC của vị trí, sửa được ở trang Vị trí tuyển.</li>
          <li>Thử việc: người “Đã nhận việc” được theo dõi hạn thử việc (mặc định ngày nhận việc + 60 ngày, đổi ở Cài đặt). Hết thử việc, chuyển sang “Qua thử việc” hoặc “Không qua thử việc” để báo cáo biết nguồn nào ra người ở lại. Ô “Việc cần làm” nhắc người sắp hết hoặc đã hết hạn thử việc.</li>
          <li>Lương: ghi “Lương mong muốn” và “Mức lương offer” như bình thường (vd 15-18 triệu, 15tr, 15.000.000); hệ thống tự tách số để so sánh và tính trung vị theo vị trí. Chi phí tuyển dụng nhập ở Cài đặt → Chi phí tuyển dụng để báo cáo có chi phí trên mỗi CV và mỗi người tuyển được.</li>
          <li><App to="/tin-nhan">Tin nhắn</App>: chọn ứng viên và mẫu, gửi qua email hoặc Zalo của bạn, rồi bấm “Đánh dấu đã gửi”.</li>
          <li><App to="/bao-cao">Báo cáo</App>: chọn kỳ, xem phễu và nguồn hiệu quả, xuất HTML hoặc in PDF gửi quản lý. Tab “Tự dựng bảng” cho chọn cách nhóm và chỉ số; tab “So sánh kỳ” đối chiếu với kỳ trước hoặc cùng kỳ năm trước.</li>
        </ol>
      </Section>

      <Section title="Dữ liệu của bạn nằm ở đâu">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Trong trình duyệt của máy này</b>, theo tài khoản đăng nhập. Máy khác hoặc trình duyệt khác sẽ không thấy.</li>
          <li><b>Hãy sao lưu thường xuyên</b> bằng nút “Sao lưu Excel”. Xóa dữ liệu trình duyệt mà chưa sao lưu là mất.</li>
          <li>Chuyển máy: sao lưu ở máy cũ, nhập file ở máy mới.</li>
          <li>Làm nhóm: phiên bản này chưa đồng bộ trực tuyến. Trên Chrome/Edge có thể dùng “Liên kết file Excel” với một file trong thư mục dùng chung.</li>
          <li>Không đổi tên sheet hoặc tên cột trong file Excel.</li>
        </ul>
      </Section>

      <Section title="AI và thông tin cá nhân">
        <p>Mô tả đầy đủ dữ liệu nằm ở đâu và đi qua những nơi nào: <Link className={link} href="/privacy">trang quyền riêng tư</Link>.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>AI chỉ gợi ý</b> và có thể sai. Người quyết định là bạn; hãy đối chiếu với CV gốc.</li>
          <li>Giữ bật “Che SĐT, email, số CCCD, ngày sinh”. Họ tên và nội dung khác trong CV vẫn được gửi cho AI.</li>
          <li>Không dùng tuổi, giới tính, quê quán, hôn nhân, ngoại hình, tôn giáo làm tiêu chí tuyển chọn.</li>
          <li>File sao lưu chứa dữ liệu cá nhân: chỉ chia sẻ trong nhóm tuyển dụng, và xử lý theo quy định lưu trữ của công ty.</li>
          <li>“Ẩn hồ sơ” chỉ bỏ hồ sơ khỏi danh sách và báo cáo; thông tin vẫn còn trong trình duyệt và file sao lưu.</li>
          <li>Nội dung chữ của CV đã duyệt được giữ trong trình duyệt này để chấm lại cho vị trí khác (tắt hoặc xóa ở Cài đặt &amp; dữ liệu). Mặc định không có trong file sao lưu; chỉ có khi bạn tick “Kèm nội dung CV”.</li>
          <li>Đồng ý xử lý dữ liệu: ghi nhận trong hồ sơ (dùng mẫu tin “Xin đồng ý lưu hồ sơ”). Hồ sơ được giữ theo thời hạn đặt ở Cài đặt (mặc định 12 tháng kể từ lần hoạt động cuối). Quá hạn hoặc ứng viên từ chối thì hiện ở Cài đặt → Dữ liệu cá nhân: <b>gia hạn</b> (ghi lý do) hoặc <b>ẩn danh hóa</b>. Ẩn danh hóa xóa họ tên, SĐT, email, link CV, ghi chú và nội dung CV, <b>không hoàn tác được</b>; các số liệu báo cáo vẫn giữ. Sau đó hãy tải bản sao lưu mới và tự xóa các file sao lưu cũ đã tải.</li>
          <li>Soạn JD: ở <App to="/vi-tri">Vị trí tuyển</App> bấm “Soạn JD bằng AI”, nhập vài dòng, xem bản nháp rồi “Dùng nội dung này”. Yêu cầu được tách BẮT BUỘC / ƯU TIÊN để AI chấm CV chuẩn hơn; tiêu chí phỏng vấn điền sẵn. Yêu cầu về giới tính, tuổi, ngoại hình, quê quán, hôn nhân, tôn giáo sẽ bị cảnh báo và không đưa vào JD.</li>
          <li>Thư offer: soạn mẫu thư, người ký và logo ở Cài đặt → Mẫu thư offer. Khi hồ sơ ở bước Gửi offer / Nhận offer, bấm “Xuất thư offer” trong hồ sơ để xem trước, sửa, rồi tải Word (.docx) hoặc In / PDF (khổ A4). Công cụ không lưu thư, chỉ ghi “Đã xuất thư offer” vào lịch sử. Logo chỉ lưu trên máy này.</li>
          <li>Hàng chờ Phân tích CV lưu nội dung chữ của CV trong trình duyệt này (không lưu file gốc, không có trong file sao lưu). Dùng máy chung: bấm “Xóa hàng chờ” và xóa API key trong Cài đặt sau khi dùng.</li>
        </ul>
      </Section>
    </article>
  );
}
