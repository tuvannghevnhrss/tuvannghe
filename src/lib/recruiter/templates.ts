/** Mẫu tin mặc định (nguyên văn bản HTML) và điền biến. */
import { formatDate, formatWeekdayDate } from "./dates";
import type { Candidate, Channel, Job, MessageTemplate, Settings, Status } from "./types";

/**
 * Thời điểm cố định của dữ liệu mặc định: mọi chỉnh sửa của người dùng đều mới hơn,
 * nên khi gộp, bản mặc định chưa sửa không đè lên bản đã sửa ở máy khác.
 */
export const SEED_TIMESTAMP = "2000-01-01 00:00:00";

type Seed = [name: string, channel: Channel, moveToStatus: Status | "", subject: string, body: string];

const SEEDS: Seed[] = [
  ["Liên hệ lần đầu", "Zalo", "Đã liên hệ", "",
    "Chào {ho_ten}, mình là {nguoi_phu_trach} - phụ trách tuyển dụng của {cong_ty}.\nCảm ơn bạn đã ứng tuyển vị trí {vi_tri}. Hồ sơ của bạn khá phù hợp, mình muốn trao đổi thêm vài phút qua điện thoại. Khi nào bạn tiện nghe máy ạ?"],
  ["Mời phỏng vấn", "Email", "Hẹn PV", "[{cong_ty}] Thư mời phỏng vấn vị trí {vi_tri}",
    "Chào {ho_ten},\n\nCảm ơn bạn đã quan tâm đến vị trí {vi_tri} tại {cong_ty}. Chúng tôi trân trọng mời bạn tham dự buổi phỏng vấn:\n\n- Thời gian: {gio_pv}, {ngay_pv}\n- Địa điểm: {dia_diem}\n- Người liên hệ: {nguoi_phu_trach} - {sdt_lien_he}\n\nBạn vui lòng phản hồi email này để xác nhận tham dự. Nếu thời gian chưa phù hợp, hãy cho chúng tôi biết khung giờ thuận tiện của bạn.\n\nTrân trọng,\n{nguoi_phu_trach}\nPhòng Tuyển dụng - {cong_ty}"],
  ["Mời phỏng vấn (Zalo)", "Zalo", "Hẹn PV", "",
    "Chào {ho_ten}, {cong_ty} mời bạn phỏng vấn vị trí {vi_tri}:\n- {gio_pv}, {ngay_pv}\n- Tại: {dia_diem}\nBạn nhắn lại \"Xác nhận\" giúp mình nhé. Cần hỗ trợ gọi {sdt_lien_he} ({nguoi_phu_trach})."],
  ["Nhắc lịch phỏng vấn", "Zalo", "", "",
    "Chào {ho_ten}, mình nhắc lịch phỏng vấn vị trí {vi_tri} vào {gio_pv}, {ngay_pv} tại {dia_diem}. Hẹn gặp bạn! Có thay đổi gì bạn báo mình qua số {sdt_lien_he} nhé."],
  ["Cảm ơn sau phỏng vấn", "Email", "", "[{cong_ty}] Cảm ơn bạn đã tham gia phỏng vấn",
    "Chào {ho_ten},\n\nCảm ơn bạn đã dành thời gian tham gia phỏng vấn vị trí {vi_tri}. Chúng tôi sẽ phản hồi kết quả trong vòng 3-5 ngày làm việc.\n\nTrân trọng,\n{nguoi_phu_trach}\n{cong_ty}"],
  ["Thư mời nhận việc (offer)", "Email", "Gửi offer", "[{cong_ty}] Thư mời nhận việc - {vi_tri}",
    "Chào {ho_ten},\n\nChúc mừng bạn! {cong_ty} trân trọng mời bạn đảm nhận vị trí {vi_tri} - {phong_ban}.\n\n- Mức thu nhập: {muc_luong}\n- Ngày bắt đầu dự kiến: {ngay_nhan_viec}\n- Chi tiết chế độ: theo thư mời đính kèm\n\nBạn vui lòng phản hồi chấp nhận trước ngày {han_phan_hoi}. Mọi thắc mắc xin liên hệ {nguoi_phu_trach} - {sdt_lien_he}.\n\nRất mong được làm việc cùng bạn!\n\nTrân trọng,\n{nguoi_phu_trach}\n{cong_ty}"],
  ["Báo offer (Zalo)", "Zalo", "Gửi offer", "",
    "Chúc mừng {ho_ten}! {cong_ty} đã gửi thư mời nhận việc vị trí {vi_tri} qua email của bạn. Bạn kiểm tra và phản hồi giúp mình trước ngày {han_phan_hoi} nhé. Cần trao đổi gì cứ nhắn mình ạ."],
  ["Từ chối khéo", "Email", "Loại", "[{cong_ty}] Kết quả ứng tuyển vị trí {vi_tri}",
    "Chào {ho_ten},\n\nCảm ơn bạn đã quan tâm và dành thời gian cho vị trí {vi_tri} tại {cong_ty}. Sau khi cân nhắc kỹ, chúng tôi rất tiếc chưa thể tiếp tục cùng bạn ở vị trí này.\n\nHồ sơ của bạn sẽ được lưu lại và chúng tôi sẽ liên hệ khi có cơ hội phù hợp hơn. Chúc bạn nhiều thành công!\n\nTrân trọng,\n{nguoi_phu_trach}\n{cong_ty}"],
  ["Chào mừng nhận việc", "Email", "", "[{cong_ty}] Chào mừng bạn gia nhập - thông tin ngày đầu đi làm",
    "Chào {ho_ten},\n\nChào mừng bạn gia nhập {cong_ty}! Thông tin ngày đầu đi làm:\n\n- Ngày: {ngay_nhan_viec}, có mặt lúc 8:00\n- Địa điểm: {dia_diem}\n- Mang theo: CCCD, sổ BHXH (nếu có), bằng cấp bản sao\n- Liên hệ khi đến: {nguoi_phu_trach} - {sdt_lien_he}\n\nHẹn gặp bạn!\n{cong_ty}"],
  ["Xin đồng ý lưu hồ sơ", "Email", "", "[{cong_ty}] Xin phép lưu hồ sơ ứng tuyển của bạn",
    "Chào {ho_ten},\n\nCảm ơn bạn đã ứng tuyển vị trí {vi_tri} tại {cong_ty}. Để có thể liên hệ khi có cơ hội phù hợp, chúng tôi xin phép lưu thông tin hồ sơ của bạn (họ tên, liên hệ, CV, kết quả trao đổi) trong {thoi_han_luu} tháng, chỉ dùng cho mục đích tuyển dụng của {cong_ty}.\n\nBạn vui lòng phản hồi email này với nội dung \"Đồng ý\" nếu bạn đồng ý. Nếu không đồng ý, hoặc muốn chúng tôi xóa thông tin của bạn bất cứ lúc nào, bạn cứ báo lại, chúng tôi sẽ xử lý.\n\nTrân trọng,\n{nguoi_phu_trach}\n{cong_ty} - {sdt_lien_he}"],
  ["Xin đồng ý lưu hồ sơ (Zalo)", "Zalo", "", "",
    "Chào {ho_ten}, {cong_ty} xin phép lưu hồ sơ ứng tuyển của bạn trong {thoi_han_luu} tháng để liên hệ khi có vị trí phù hợp (chỉ dùng cho tuyển dụng). Bạn nhắn lại \"Đồng ý\" giúp mình nhé. Nếu không đồng ý hoặc muốn xóa thông tin, bạn cứ báo, mình xử lý ngay ạ."],
];

export function defaultTemplates(): MessageTemplate[] {
  return SEEDS.map(([name, channel, moveToStatus, subject, body], i) => ({
    // id cố định: hai máy cùng khởi tạo rồi gộp sẽ không bị nhân đôi mẫu
    id: `MT-default-${i + 1}`,
    name,
    channel,
    moveToStatus,
    subject,
    body,
    hidden: false,
    updatedAt: SEED_TIMESTAMP,
  }));
}

export function buildMessageVars(candidate: Candidate, job: Job | undefined, settings: Settings) {
  const nameParts = candidate.fullName.trim().split(/\s+/);
  return {
    ho_ten: candidate.fullName,
    ten_goi: nameParts[nameParts.length - 1] ?? "",
    vi_tri: candidate.jobTitle || job?.title || "",
    phong_ban: job?.department ?? "",
    ngay_pv: candidate.interviewDate ? formatWeekdayDate(candidate.interviewDate) : "[ngày PV]",
    gio_pv: candidate.interviewTime || "[giờ PV]",
    dia_diem: candidate.interviewPlace || settings.defaultPlace || "[địa điểm]",
    muc_luong: candidate.offerSalary || "[mức lương]",
    han_phan_hoi: candidate.offerDeadline ? formatDate(candidate.offerDeadline) : "[hạn phản hồi]",
    ngay_nhan_viec: candidate.startDate ? formatWeekdayDate(candidate.startDate) : "[ngày nhận việc]",
    thoi_han_luu: String(settings.retentionMonths ?? 12),
    nguoi_phu_trach: candidate.owner || settings.currentUserName,
    cong_ty: settings.companyName,
    sdt_lien_he: settings.contactPhone,
    email_lien_he: settings.contactEmail,
  };
}

/** Thay {bien}; biến không biết được giữ nguyên để người dùng thấy. */
export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (Object.hasOwn(vars, key) ? vars[key] : match));
}
