# Kiểm tra vòng 3: `/nhatuyendung`

Ngày: 10/12/2026 · Nhánh: `feature/nhatuyendung-round3` (tách từ `feature/nhatuyendung-round2` = `main` tại `795e4fa`) · Node 22 · pnpm 10

**Đọc trước:** phiên làm việc này **không có tài khoản đăng nhập, API key thật, Outlook / Google Calendar / Word thật, máy in, hay trình duyệt đã đăng nhập**, nên mục tự kiểm thủ công trên `localhost:3000` đã đăng nhập **chưa chạy được**. Mỗi dòng dưới đây ghi rõ bằng chứng là gì. Dấu ✅ chỉ nghĩa là có bằng chứng như mô tả (thường là test tự động trên DOM giả lập và IndexedDB giả), **không** phải đã chạy trên trình duyệt thật.

## 1. Lệnh kiểm tra

| Lệnh | Kết quả |
|---|---|
| `pnpm test` (vitest) | ✅ 34 file, 530 test đạt (chạy lặp nhiều lần; có một test giao diện từng chập chờn ở mục 1.3, nguyên nhân là đọc dữ liệu cũ và đã sửa ở mã nguồn, xem mục 4) |
| `pnpm exec tsc --noEmit` | ✅ không lỗi |
| `pnpm lint` | ✅ không lỗi. Cảnh báo (warning) trong phân hệ chỉ còn ở một số test và vài chỗ bỏ biến không dùng; phần lớn cảnh báo toàn dự án nằm ở file cũ ngoài phân hệ |
| `pnpm build` | ✅ thành công; có thêm route `/nhatuyendung/app/kho-ung-vien`, `/nhatuyendung/app/lich-pv`, `POST /api/nhatuyendung/ai/jd` |
| Chạy thử bản build (`next start`, chưa đăng nhập) | ✅ `/nhatuyendung` 200; `/nhatuyendung/app`, `/lich-pv`, `/kho-ung-vien` chuyển sang đăng nhập (307); 5 API (`analyze`, `rewrite`, `test`, `jd`, `extract`) trả 401 kèm `cache-control: no-store`; `/`, `/tuyendung`, `/blog`, `/signup` vẫn 200 |

## 2. Danh sách kiểm cuối (12 mục của `PROMPT_VONG3.md`)

| # | Mục | Tình trạng | Bằng chứng / việc còn lại |
|---|---|---|---|
| 1 | Dữ liệu vòng 2 (IndexedDB cũ) mở lên đầy đủ sau nâng cấp; vòng PV cũ hiện thành vòng 1 | ✅ Đạt ở tầng lưu trữ | Test nâng cấp từng bước: v3→v4 (`people.test.ts`), v4→v5 (`tasks.test.tsx`), v5→v6 (`interviews.test.tsx`: hồ sơ có ngày PV thành vòng 1 mã cố định, trường PV cũ giữ nguyên), v6→v7 (`group3.test.tsx`), v7→v8 (`privacy.test.tsx`). **Chưa chạy:** mở một IndexedDB thật do bản vòng 2 đang chạy tạo ra |
| 2 | Nhập file Excel giả lập TopCV 50 dòng (có trùng, có cột lạ) → ghép cột → nhập đúng; lần 2 tự nhớ cách ghép | ✅ Đạt trên DOM giả lập | `importSheet.test.tsx` › "file 50 dòng giả lập TopCV": 45 hợp lệ + 5 trùng trong file, nhập 45 hồ sơ; file thứ hai cùng nguồn nhưng **thứ tự cột khác** tự nhận đúng cột nhờ bộ ghép đã nhớ theo tên cột. Thêm: CSV `;` có BOM, `xlsx` giả (`tests/recruiter/data/*_mau.*`), chặn công thức, giới hạn 2.000 dòng. **Chưa chạy:** file xuất thật từ TopCV / VietnamWorks (tên cột thực tế có thể khác) |
| 3 | Kho ứng viên: tìm theo kỹ năng → ứng tuyển vị trí khác → AI chấm lại không cần tải CV | ⚠️ Một phần | Tìm theo kỹ năng, tạo hồ sơ ứng tuyển mới (nguồn "Kho ứng viên", không mang điểm AI), và đưa nội dung CV đã lưu vào hàng chờ chấm lại (`people.test.ts`, `kho.test.tsx`, `ui` đều đạt). **Chưa chạy:** bước gọi AI thật để chấm lại |
| 4 | Chọn 20 ứng viên → loại hàng loạt có lý do → Hoàn tác → dữ liệu trở lại như cũ | ✅ Đạt | `bulk.test.tsx`: 20 hồ sơ ở tầng kho (hồ sơ và nhật ký trở lại đúng như cũ); luồng giao diện bắt buộc nhập lý do với trạng thái kết thúc, nút Hoàn tác (3 hồ sơ) |
| 5 | Soạn tin nhóm → copy BCC → đánh dấu đã gửi tất cả | ✅ Đạt trên DOM giả lập | `bulk.test.tsx` (3 người; BCC bỏ trống/trùng, ghi tin riêng từng người, chuyển trạng thái theo mẫu). **Chưa chạy:** dán danh sách BCC vào Gmail / Outlook thật; mở Zalo |
| 6 | "Không nghe máy" → task gọi lại ngày mai hiện đúng ở Tổng quan hôm sau | ✅ Đạt (giả lập ngày) | `tasks.test.tsx`: ghi "Không nghe máy" tạo việc; **đổi ngày hệ thống sang ngày mai** (`vi.useFakeTimers`) thì việc hiện ở ô "Việc hôm nay / quá hạn"; lần thứ 3 gợi ý "Loại – Không liên lạc được" |
| 7 | Tạo 2 vòng PV → tải `.ics` mở được trong Outlook và Google Calendar đúng giờ Việt Nam; lịch tuần cảnh báo trùng giờ | ⚠️ Một phần | `.ics` đúng chuỗi mong đợi (CRLF, gập dòng 75 byte, escape `, ; \`, `VTIMEZONE`, `UID`/`SEQUENCE`, `METHOD:CANCEL`), trùng giờ cùng người được báo (`interviews.test.tsx`). **Chưa chạy:** mở file bằng Outlook, Google Calendar, Apple Calendar thật; xem lưới lịch tuần bằng mắt |
| 8 | Nhận việc → qua thử việc → báo cáo nguồn hiện "CV → Qua thử việc"; nhập chi phí → hiện chi phí/người | ✅ Đạt ở tầng tính toán và giao diện giả lập | `group3.test.tsx`: tỷ lệ qua thử việc, cột theo nguồn, phân bổ chi phí (theo tháng, theo vị trí, theo kỳ), chi phí/CV, /người nhận việc, /người qua thử việc, nguồn không có chi phí là "—" chứ không phải 0, bảng tự dựng có chỉ số chi phí. Số liệu báo cáo cũ không đổi (phễu cũ + một bước cuối bằng 0) |
| 9 | Ẩn danh hóa 1 người → không còn tên/SĐT/email/nội dung CV ở bất kỳ màn hình nào; số liệu báo cáo không đổi | ✅ Đạt ở tầng dữ liệu | `privacy.test.tsx`: quét toàn bộ dữ liệu xuất, nội dung CV đã lưu, hàng chờ CV — không còn tên, SĐT, email, link/tên file CV, ghi chú, nội dung nhật ký; kể cả hồ sơ đã ẩn khỏi danh sách; báo cáo (phễu, nguồn, lý do, vị trí) y hệt trước; gộp với file cũ chưa ẩn danh không đưa dữ liệu trở lại. **Bổ sung ở vòng 3.1:** trường hợp bản sửa MỚI HƠN từ máy khác, file liên kết, nội dung CV trong file sao lưu và nhập "Thay thế" đều giữ ẩn danh (`anonMerge.test.ts`, `anonImportUi.test.tsx`); xem `TEST_VONG3_1.md`. **Chưa chạy:** xem bằng mắt từng màn hình |
| 10 | AI viết JD từ 3 dòng mô tả; mô tả có "nữ, dưới 30 tuổi" → có cảnh báo | ⚠️ Một phần | Prompt, parse kết quả, route (key, giới hạn lượt, lỗi) và giao diện đều đạt với AI giả lập; cảnh báo "giới tính / độ tuổi / ngoại hình" được kiểm tra **tại máy**, không phụ thuộc AI (`jd.test.tsx`). **Chưa chạy:** gọi AI thật, xem chất lượng JD và việc AI có tự thêm cảnh báo hay không |
| 11 | Xuất thư offer Word mở được trong Word / Google Docs; In PDF đúng khổ A4 | ⚠️ Một phần | File `.docx` là zip hợp lệ có `word/document.xml`, đủ nội dung, khổ A4 (11906×16838), Times New Roman 12pt, nhúng được logo, ký tự đặc biệt không hỏng XML; trang in có `@page A4`, lề 20/20/20/25 mm, chữ 12pt (`offer.test.tsx`). **Chưa chạy:** mở bằng Word và Google Docs thật; in / lưu PDF bằng trình duyệt thật |
| 12 | Xuất Excel → nhập vào tài khoản khác → mọi dữ liệu mới đầy đủ | ✅ Đạt ở tầng lưu trữ | `roundTrip.test.ts` › "dữ liệu vòng 3 đi qua Excel": việc, vòng PV (điểm, người PV), chi phí, đồng ý, thử việc, mẫu thư, hồ sơ đã ẩn danh; báo cáo hai tài khoản y hệt. **Chưa chạy:** mở file bằng bản HTML cũ (SheetJS) |

## 3. Cần người thật làm (theo thứ tự ưu tiên)

1. **Chạy hai migration** trên Supabase theo thứ tự: `supabase/migrations/20261209_recruiter_rate_limits.sql` rồi `supabase/migrations/20261210_recruiter_rate_limits_jd.sql` (hướng dẫn trong `README.md`). Chưa chạy thì API vẫn dùng được với giới hạn dự phòng. Sau đó gọi "Soạn JD bằng AI" vài lần và xem `select bucket, count from recruiter_rate_limits`.
2. **Gọi AI thật** (một trong ba hãng): chấm lại CV từ kho ứng viên, và soạn JD từ 3 dòng, kể cả một mô tả có "nữ, dưới 30 tuổi".
3. **Mở file `.ics` bằng Outlook và Google Calendar** (bản gửi ứng viên và bản gửi người phỏng vấn), kiểm tra giờ Việt Nam, đổi lịch (SEQUENCE tăng) và hủy.
4. **Mở thư offer `.docx` bằng Word và Google Docs**, và in / lưu PDF từ trang in (khổ A4, logo, lề).
5. **Nhập file thật từ TopCV / VietnamWorks** (không phải file giả) để xem việc đoán cột có đúng với tên cột thực tế không.
6. **Xem bằng mắt** lưới lịch tuần `/lich-pv` (màn hình rộng và điện thoại), bảng báo cáo nguồn nhiều cột, và thanh hành động nổi khi chọn nhiều hồ sơ.
7. **Ẩn danh hóa trên máy thật**, rồi tải bản sao lưu mới và tự xóa các file sao lưu cũ.
8. Các việc của vòng 2 còn tồn (đăng nhập thật, file CV thật, Safari…): xem `TEST_VONG2.md`.

## 4. Giới hạn và việc còn tồn

- **Hoàn tác khi có file Excel liên kết:** nếu file đã tự lưu (sau khoảng 2,5 giây) trước khi bấm Hoàn tác thao tác hàng loạt, các dòng lịch sử đã xóa có thể quay lại ở lần gộp sau. Hồ sơ vẫn đúng. Cách chặn hẳn là hoãn tự lưu trong 10 giây đó; chưa làm.
- **Ẩn danh hóa chỉ xóa trong trình duyệt này.** Bản sao lưu Excel đã tải, file liên kết, máy khác phải được người dùng tự xử lý (giao diện đã nhắc). Ô "lý do loại" được giữ để báo cáo không đổi, nên không nên ghi tên người vào đó.
- **Khóa người theo SĐT / email:** hai người dùng chung SĐT bị coi là một người; SĐT gõ sai thì tách làm hai. Sửa SĐT ở một hồ sơ sẽ đổi khóa cho mọi hồ sơ cùng người và nội dung CV đã lưu.
- **Logo công ty** chỉ lưu trên máy này (không vào Excel, vì giới hạn ô 32.767 ký tự), và không bị file nhập ghi đè.
- **Phân bổ chi phí** chia đều cho CV cùng nguồn nhận trong tháng; chưa có cách phân bổ khác (theo điểm AI, theo kết quả).
- **Bản HTML cũ** không biết hai trạng thái thử việc mới.
- **Chưa làm / ngoài phạm vi:** trang `/privacy` đã được tạo (chưa có trước đó) nhưng chỉ nói về phân hệ Nhà tuyển dụng và cần chủ site rà lại về pháp lý; dữ liệu mẫu chưa có nhiều lần ứng tuyển của cùng một người.
- Một test giao diện ở mục 1.3 từng chập chờn khi chạy cả bộ vì đọc danh sách việc từ dữ liệu hiển thị chưa kịp cập nhật; đã sửa để đọc từ kho khi ghi, và chạy lặp nhiều lần đều đạt.

## 5. Giới hạn của cách kiểm tra này

- Test giao diện chạy trên DOM giả lập (jsdom) với IndexedDB giả; không thay cho thao tác thật bằng chuột, bàn phím và cảm ứng, và không kiểm tra bố cục thật.
- Hàm SQL được chạy trên Postgres thật nhưng là PGlite, không phải Supabase.
- Các lời gọi tới OpenAI, Anthropic, Google trong test đều là giả lập.
- Kiểm tra `.docx` dừng ở mức cấu trúc zip và XML; chưa mở bằng Word.
