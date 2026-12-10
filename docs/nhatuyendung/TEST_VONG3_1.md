# Kiểm tra vòng 3.1: `/nhatuyendung`

Ngày: 10/12/2026 · Nhánh: `feature/nhatuyendung-round3-1` (tách từ `main` tại `0e0cc21`) · Node 22 · pnpm 10

**Đọc trước:** phiên làm việc này **không có tài khoản đăng nhập, hai trình duyệt thật, Outlook / Google Calendar, hay máy in**, nên mục tự kiểm thủ công trên `localhost:3000` đã đăng nhập **chưa chạy được**. Mỗi dòng ghi rõ bằng chứng là gì. Dấu ✅ chỉ nghĩa là có bằng chứng như mô tả (thường là test tự động trên DOM giả lập và IndexedDB giả `fake-indexeddb`), **không** phải đã chạy trên trình duyệt thật.

## 1. Lệnh kiểm tra

| Lệnh | Kết quả |
|---|---|
| `pnpm test` (vitest) | ✅ 44 file, 600 test đạt (chạy hai lần liên tiếp, không có test chập chờn) |
| `pnpm exec tsc --noEmit` | ✅ không lỗi |
| `pnpm lint` | ✅ 0 lỗi, **0 cảnh báo trong phân hệ** (cảnh báo còn lại của toàn dự án nằm ở file ngoài phân hệ). Không đổi cấu hình eslint chung |
| `pnpm build` | ✅ thành công |
| Chạy thử bản build (`next start`, chưa đăng nhập) | ✅ `/nhatuyendung`, `/privacy` 200; `/nhatuyendung/app`, `/kho-ung-vien`, `/lich-pv` chuyển sang đăng nhập (307); 5 API (`analyze`, `rewrite`, `test`, `jd`, `extract`) trả 401 kèm `no-store`; `/`, `/tuyendung`, `/blog`, `/signup` vẫn 200 |

## 2. Hai lỗi dữ liệu: bảng đỏ → xanh

Test tái hiện được viết và chạy **trước khi sửa** (đỏ), rồi mới sửa mã (xanh).

| Lỗi | File test | Trước khi sửa | Sau khi sửa |
|---|---|---|---|
| 1.1 Hoàn tác thao tác hàng loạt bị mất tác dụng khi file liên kết đã tự lưu | `bulkUndoSync.test.ts` | ❌ **7/8 test đỏ**. Test chính: `expected 7 to be +0` (người bị hoàn tác vẫn có mức phễu 7 = "đã nhận việc"); gửi tin nhóm: `expected 1 to be +0` (tin đã hoàn tác vẫn tính vào "Tin đã gửi"); đổi người phụ trách: dòng "Sửa: Phụ trách" quay lại | ✅ 8/8 |
| 1.2 Ẩn danh hóa bị đảo ngược khi gộp với bản sửa mới hơn | `anonMerge.test.ts` | ❌ **6/8 test đỏ**. Họ tên "Nguyễn Văn Bí Mật", SĐT, email, ghi chú, nhận xét phỏng vấn quay lại sau khi gộp với bản sửa mới hơn (2 test còn lại đã xanh vì chỉ kiểm hành vi mặc định đúng sẵn) | ✅ 8/8, thêm 3 test giao diện nhập file (`anonImportUi.test.tsx`) |

Sau khi sửa, 3 test cũ ở `bulk.test.tsx` khẳng định "dòng nhật ký bị xóa sau hoàn tác" được sửa lại theo hành vi mới (dòng được giữ, đánh dấu đã hoàn tác). Đây là thay đổi hành vi có chủ ý, không phải nới test.

## 3. Danh sách tự kiểm của prompt (nhóm 3, mục 3)

| # | Mục | Tình trạng | Bằng chứng / việc còn lại |
|---|---|---|---|
| 1 | Bật liên kết file Excel → đổi hàng loạt 5 người sang "Đã nhận việc" → chờ "Đã lưu vào file" → Hoàn tác → chờ đồng bộ → báo cáo phễu không tính 5 người; dòng thời gian hiện "Đã hoàn tác" | ⚠️ Đạt ở tầng lưu trữ và giao diện giả lập | `bulkUndoSync.test.ts` mô phỏng đúng chuỗi: bulk → xuất (file đã tự lưu) → hoàn tác → `importAll(file, "merge")`; phễu về 0, báo cáo không tính; dòng thời gian gạch ngang kèm nhãn "Đã hoàn tác" (mã `Timeline`, kiểm ở mức DOM). **Chưa chạy:** File System Access API thật (chọn file, quyền ghi, độ trễ 2,5 giây) |
| 2 | Hai trình duyệt cùng liên kết một file: A ẩn danh, B sửa ghi chú rồi đồng bộ, A đồng bộ → không còn tên/SĐT/email ở cả hai | ⚠️ Đạt ở tầng lưu trữ | `anonMerge.test.ts` › "file liên kết": đồng bộ qua `syncWithFile` với file do máy khác sửa **sau** khi ẩn danh; dữ liệu trên máy và cả file vừa ghi ra đều sạch. Cả hai thứ tự đối số của hàm gộp đều đúng. **Chưa chạy:** hai trình duyệt thật |
| 3 | Mở app ở 2 tab, chạy bản có phiên bản DB cao hơn ở tab thứ ba → tab cũ hiện banner, tab mới không treo | ⚠️ Đạt ở tầng giả lập | `dbUpgrade.test.ts` + `shellVersion.test.tsx`: tab cũ nhận `blocking`, chạy các xử lý đăng ký (lưu file lần cuối), đóng kết nối, hiện banner "Đã có phiên bản mới…" có nút Tải lại; tab mới mở được; nếu xử lý của tab cũ treo thì vẫn đóng sau 2 giây; tab bản rất cũ không nhường → tab mới hiện "Hãy đóng các tab…" rồi tự tiếp tục. **Chưa chạy:** hành vi `versionchange` của Chrome/Edge thật. **Giới hạn:** chỉ có tác dụng với tab đã chạy bản này trở đi (bản vòng 3 đang chạy trên www chưa có xử lý `blocking`) |
| 4 | Mở `.ics` bản ứng viên và bản người phỏng vấn trong cùng một Outlook/Google Calendar → thành 2 sự kiện riêng | ⚠️ Một phần | Hai bản có UID khác nhau (`pv-<id>-uv@…` / `pv-<id>-pv@…`), `METHOD` khác nhau (REQUEST / PUBLISH), bản người PV không có `ORGANIZER` (`interviews.test.tsx`). **Chưa chạy:** nhập vào Outlook, Google Calendar, Apple Calendar thật |

## 4. Các mục khác của vòng 3.1

| Mục | Tình trạng | Bằng chứng |
|---|---|---|
| 1.3 Nâng cấp từ v1, v3, v5, v7 lên v8 cho cùng kết quả | ✅ | `dbUpgrade.test.ts`: 4 baseline, cùng kết quả (khóa người, vòng PV, số tiền lương, mẫu tin, ngày mở đợt) và đúng 10 kho |
| 1.3 `blocked` / `blocking` / `terminated` / quá 10 giây | ✅ giả lập | `dbUpgrade.test.ts`, `shellVersion.test.tsx`, `shellTimeout.test.tsx` |
| 2.1 Kho ứng viên phân trang | ✅ | `poolPaging.test.tsx`. Với 5.000 hồ sơ giả → 4.000 người (trong jsdom): gộp theo người 12 ms, lọc kho 70 ms, tìm "excel" 12 ms, mở trang gồm đọc IndexedDB 336 ms (vẽ 100 dòng đầu). **Không** thay cho đo trên trình duyệt thật |
| 2.2 Ngăn chi tiết chia tab, một nút lưu | ✅ giả lập | `drawerTabs.test.tsx` (23 test): tab mở sẵn theo trạng thái, sửa trên nhiều tab rồi một lần lưu, dấu chấm, không mất dữ liệu khi đổi tab, hỏi khi đóng. **Chưa xem bằng mắt** (ảnh chụp chưa có, vì không có phiên đăng nhập) |
| 2.3 `.ics` và link Google Calendar | ✅ chuỗi | UID, METHOD, ORGANIZER theo từng bản; link người PV không chứa SĐT, email, tóm tắt AI, câu hỏi, link CV |
| 2.4 Lỗi nhỏ | ✅ | `smallFixes.test.tsx`: dữ liệu mẫu không tính vào nhắc sao lưu; nhãn "Tôi là" `whitespace-nowrap`, gọn trên điện thoại (`sm:` breakpoint, kiểm ở mức class) |

## 5. Cần người thật làm (theo thứ tự ưu tiên)

1. **Hai trình duyệt thật cùng liên kết một file Excel** (Chrome/Edge, hai hồ sơ Chrome): thử đúng hai kịch bản mục 1 và 2 ở trên. Đây là chỗ rủi ro dữ liệu lớn nhất, test mới chỉ chứng minh ở tầng lưu trữ.
2. **Hai tab + deploy bản có DB version cao hơn:** để kiểm banner nhường nâng cấp trên trình duyệt thật. Lưu ý giới hạn đã nêu: tab đang chạy bản vòng 3 chưa có xử lý nhường nên vẫn có thể giữ kết nối; người dùng đóng các tab đó thì tab mới tự tiếp tục.
3. **Nhập hai file `.ics`** vào Outlook và Google Calendar, kiểm tra thành hai sự kiện riêng, giờ Việt Nam, đổi lịch và hủy.
4. **Xem ngăn chi tiết dạng tab** trên màn hình rộng và điện thoại: thanh trên cùng dính, thanh lưu dính ở cuối, tab cuộn ngang. Chụp ảnh để lưu vào tài liệu.
5. Các mục "Cần người thật" còn lại của `TEST_VONG3.md` (gọi AI thật, mở thư offer `.docx` bằng Word, in PDF, nhập file thật từ TopCV / VietnamWorks, chạy migration Supabase đã làm).

## 6. Giới hạn còn lại

- **Hoàn tác khi có file liên kết:** nay đúng (dòng nhật ký được đánh dấu chứ không xóa). Cột Excel mới `DaHuy`, `NgayHuy` ở sheet `LichSu`; bản HTML cũ không biết hai cột này nên sẽ giữ nguyên và coi như cột lạ.
- **Hồ sơ ẩn danh** vẫn chỉ xóa trong trình duyệt này; file sao lưu đã tải trước đó phải được người dùng tự xóa. Khi nhập file cũ chứa người đã ẩn danh trên máy này, mặc định vẫn giữ ẩn danh; khôi phục cần tick và xác nhận hai lần.
- **Nâng cấp DB:** `blocking` chỉ có tác dụng với tab đã chạy bản này trở đi.
- Trang Kho ứng viên chưa có "chọn nhiều" (chỉ trang Ứng viên có).
- Các giới hạn của vòng 3 không liên quan tới vòng này vẫn nguyên (xem `TEST_VONG3.md` mục 4).
