# Kiểm tra vòng 2: `/nhatuyendung`

Ngày: 09/12/2026 · Nhánh: `feature/nhatuyendung-round2` (tách từ `main`) · Node 22 · pnpm 10

**Đọc trước:** phiên làm việc này **không có tài khoản đăng nhập, file CV thật, API key thật hay máy Mac**, nên mục tự kiểm thủ công trên `localhost:3000` đã đăng nhập **chưa chạy được**. Mỗi dòng dưới đây ghi rõ bằng chứng là gì. Dấu ✅ chỉ nghĩa là có bằng chứng như mô tả, không phải đã chạy trên trình duyệt đã đăng nhập.

## 1. Lệnh kiểm tra

| Lệnh | Kết quả |
|---|---|
| `pnpm test` | ✅ 24 file, 358 test đạt (chạy lặp nhiều lần, không có test chập chờn) |
| `pnpm exec tsc --noEmit` | ✅ không lỗi |
| `pnpm lint` | ✅ không lỗi; không có cảnh báo trong phân hệ (cảnh báo còn lại nằm ở các file cũ ngoài phân hệ) |
| `pnpm build` | ✅ thành công |
| Chạy thử bản build (`next start`, chưa đăng nhập) | ✅ trang giới thiệu 200; `/nhatuyendung/app/*` chuyển sang đăng nhập (307); 4 API trả 401 kèm `no-store`; `/`, `/tuyendung`, `/blog`, `/signup` vẫn 200 |

## 2. Danh sách kiểm thủ công

| # | Mục | Tình trạng | Bằng chứng / việc còn lại |
|---|---|---|---|
| 1 | Người dùng mới → màn hình chào → nhập "Tôi là" → vào app | ⚠️ Đạt trên DOM giả lập | `ui.test.tsx` › "màn hình chào…": bắt buộc nhập tên, Esc và click ra ngoài không đóng được, hoàn tất thì lưu và không hiện lại. **Cần người thật:** đăng nhập tài khoản mới và thử |
| 2 | Tải 2 PDF + 1 DOCX thật qua `/api/nhatuyendung/extract`; tải lại giữa chừng thì hàng chờ còn | ⚠️ Một phần | Route `extract` đọc đúng PDF và DOCX thật do test sinh ra (`api.test.ts`), báo lỗi file thân thiện; hàng chờ khôi phục sau khi tải lại (`ui.test.tsx` › "hàng chờ CV lưu trong trình duyệt", `queue.test.ts`). **Chưa chạy:** CV thật của bạn qua server thật có đăng nhập; đặc biệt CV dạng scan và PDF có font lạ |
| 3 | Chấm CV bằng API key thật; model sai thì có thông báo và nút "Chọn model khác" | ⚠️ Một phần | Nút "Chọn model khác" và ánh xạ lỗi đã test với nhà cung cấp giả lập. **Chưa chạy:** gọi thật 1 trong 3 hãng. Đây là việc quan trọng nhất còn lại (xem mục 3) |
| 4 | Mở đợt tuyển mới → tiến độ đặt lại; đủ chỉ tiêu → gợi ý đóng, không tự đóng | ✅ Đạt trên DOM giả lập | `ui.test.tsx` › "mở đợt tuyển mới…", `jobWave.test.ts` (đợt cũ không bị cộng, đủ, thừa, dữ liệu cũ không có `openedAt`) |
| 5 | Đổi trình duyệt sang tiếng Anh → mọi ô ngày vẫn `dd/mm/yyyy` | ✅ Đạt trên trình duyệt thật | Dựng các trang Vị trí, Báo cáo, Hồ sơ ứng viên rồi mở bằng Edge `--lang=en-US`: ô ngày gốc của trình duyệt (đối chứng) hiện `12/08/2026` cho ngày 8/12/2026, còn mọi ô của phân hệ hiện `08/12/2026`, `09/12/2026`, `14/12/2026`. Đây là trang tĩnh dựng từ bản build, chưa phải phiên đã đăng nhập |
| 6 | Xuất Excel → nhập vào tài khoản khác → dữ liệu và báo cáo y hệt; nhập được `DuLieu_DEMO.xlsx` (không có `NgayMo`) | ✅ Đạt ở tầng lưu trữ | `roundTrip.test.ts`: so sánh toàn bộ vị trí, hồ sơ, lịch sử, mẫu tin, cài đặt và báo cáo giữa hai tài khoản; file demo nhập được, ngày mở đợt được bù, phễu `[70,29,28,18,18,7,5,4]` khớp bản HTML. **Chưa chạy:** mở file do web xuất bằng bản HTML đang dùng thật (SheetJS) |
| 7 | Gọi `analyze` vượt giới hạn → 429 + `Retry-After`; giữ đúng sau khi khởi động lại server | ✅ Đạt với Postgres thật chạy trong tiến trình | `rateLimitIntegration.test.ts`: route thật gọi hàm `recruiter_hit` thật (PGlite). 20 lượt qua, lượt 21 bị 429 với `Retry-After` từ 1 đến 3600 giây, xóa bộ nhớ (giả lập khởi động lại) vẫn bị chặn, người dùng khác không bị ảnh hưởng. Khi hàm chưa có thì API vẫn chạy với giới hạn dự phòng và ghi đúng một cảnh báo. `rateLimitSql.test.ts`: quyền truy cập, khung ngày giờ Việt Nam, chạy lại và hoàn tác. **Chưa chạy:** trên database Supabase của dự án (cần chạy migration trước) |
| 8 | Safari: banner cảnh báo hiện đúng | ⚠️ Đạt bằng chuỗi nhận diện | `onboarding.test.ts` và `ui.test.tsx`: Safari Mac, iPhone, Chrome trên iPhone, iPad bật "trang web máy tính" đều hiện; Chrome, Edge, Firefox, Android thì không; đóng thì ẩn 30 ngày. **Cần người thật:** máy Mac hoặc iPhone |

## 3. Cần người thật làm (theo thứ tự ưu tiên)

1. **Chạy migration** `supabase/migrations/20261209_recruiter_rate_limits.sql` trên Supabase (hướng dẫn trong `README.md`). Sau đó đăng nhập, bấm "Kiểm tra kết nối" vài lần và xem `select * from recruiter_rate_limits` có dòng đếm; log server không còn dòng cảnh báo chứa `recruiter_hit`.
2. **Chấm CV bằng key thật** với từng hãng: chọn model từ danh sách (`claude-haiku-5-5`, `gpt-6-luna`, `gemini-3.5-flash-lite`), bấm "Kiểm tra kết nối", rồi "Phân tích tất cả" với 3 CV. Ghi lại thời gian chờ; model suy luận có thể gần mốc 45 giây của ứng dụng.
3. **Tải 2 PDF và 1 DOCX thật** (kể cả một PDF dạng scan để xem thông báo), tải lại trang giữa lúc đang chấm.
4. **Xuất Excel từ web, mở bằng bản HTML cũ** và ngược lại.
5. **Kéo thả Kanban, mở email/Gmail/Zalo, in PDF, liên kết file Excel** (các mục này có từ vòng 1 và chưa được thử trên trình duyệt thật).
6. **Safari/iPhone:** xem banner và thử dùng thường.

## 4. Giới hạn của cách kiểm tra này

- Test giao diện chạy trên DOM giả lập (jsdom) với IndexedDB giả; không thay cho thao tác thật bằng chuột, bàn phím và cảm ứng (kéo thả Kanban, nút mở lịch của ô ngày chỉ kiểm tra ở mức sự kiện).
- Hàm SQL được chạy trên Postgres thật nhưng là PGlite, không phải Supabase; vai trò `anon`/`authenticated` và `auth.uid()` được giả lập theo cách Supabase hoạt động.
- Các lời gọi tới OpenAI, Anthropic, Google trong test đều là giả lập.
