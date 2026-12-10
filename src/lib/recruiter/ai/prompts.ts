/** Prompt gửi AI — nguyên văn từ bản HTML. Dùng chung cho chế độ API và copy-dán. */
import { AI_LIMITS } from "./providers";

export type JobBrief = { title: string; department?: string; description?: string; requirements?: string };

export function buildRewritePrompt(body: string): string {
  return `Viết lại tin nhắn tuyển dụng sau cho tự nhiên, lịch sự, thân thiện, ngắn gọn hơn. Giữ nguyên mọi thông tin (tên, ngày giờ, địa điểm, mức lương, số điện thoại) và giữ nguyên các chỗ trong ngoặc vuông. Chỉ trả về nội dung tin nhắn, không giải thích.

---
${body}`;
}

export function buildAnalyzePrompt(jd: JobBrief, cv: string): string {
  return `Bạn là chuyên viên tuyển dụng giàu kinh nghiệm. Hãy đánh giá mức độ phù hợp của CV với mô tả công việc (JD) dưới đây.

QUY TẮC:
- Chỉ dựa trên thông tin có trong CV, không suy đoán. Thông tin không có thì ghi "Không có trong CV".
- KHÔNG dùng tuổi, giới tính, quê quán, tình trạng hôn nhân, ngoại hình, tôn giáo làm tiêu chí đánh giá.
- Thang điểm 0-100: đáp ứng yêu cầu bắt buộc 40%, kinh nghiệm liên quan 30%, kỹ năng chuyên môn 20%, học vấn/chứng chỉ 10%.
- Xếp loại: A (>=75, nên mời phỏng vấn), B (55-74, cân nhắc), C (<55, chưa phù hợp).
- Viết tiếng Việt, ngắn gọn, cụ thể, có dẫn chứng từ CV.
- "luong_mong_muon": CHỈ điền khi CV ghi rõ mức lương mong muốn (giữ đúng cách viết, ví dụ "15-18 triệu"); không có thì để chuỗi rỗng, KHÔNG suy đoán.

CHỈ trả về MỘT khối JSON hợp lệ, không thêm chữ nào khác, đúng cấu trúc:
{
 "ho_ten": "",
 "so_nam_kinh_nghiem": 0,
 "ky_nang": ["", ""],
 "cong_ty_gan_nhat": "",
 "chuc_danh_gan_nhat": "",
 "hoc_van": "",
 "luong_mong_muon": "",
 "danh_gia_yeu_cau": [{"yeu_cau": "", "dap_ung": "Có|Một phần|Không", "bang_chung": ""}],
 "diem_phu_hop": 0,
 "xep_loai": "A|B|C",
 "tom_tat": "2-3 câu nhận xét tổng quan",
 "diem_manh": ["", "", ""],
 "can_lam_ro": ["", "", ""],
 "cau_hoi_phong_van": ["", "", ""]
}

=== JD: ${jd.title} (${jd.department || ""}) ===
Mô tả công việc:
${jd.description || ""}

Yêu cầu:
${jd.requirements || ""}

=== CV ỨNG VIÊN ===
${cv.slice(0, AI_LIMITS.promptCvChars)}`;
}
