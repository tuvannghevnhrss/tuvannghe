# Phân hệ Nhà tuyển dụng (`/nhatuyendung`) — chế độ LOCAL

Tài liệu cho người bảo trì: kiến trúc, cách chạy, giới hạn và việc còn lại.
Hướng dẫn cho người dùng cuối nằm trong ứng dụng (`/nhatuyendung/app/huong-dan`).

## 1. Tổng quan

| URL | Nội dung |
|---|---|
| `/nhatuyendung` | Trang giới thiệu (công khai, cho phép index) |
| `/nhatuyendung/app` | Việc cần làm, chỉ số, phễu, theo nguồn |
| `/nhatuyendung/app/{vi-tri,phan-tich-cv,ung-vien,tin-nhan,bao-cao,cai-dat,huong-dan}` | Ứng dụng (cần đăng nhập, `noindex`) |
| `POST /api/nhatuyendung/extract` | File CV → `{text, email, phone}` |
| `POST /api/nhatuyendung/ai/{analyze,rewrite,test}` | Chuyển tiếp lời gọi AI bằng key của người dùng |

Dữ liệu ứng viên chỉ nằm ở trình duyệt. Server không có bảng, file hay log nào cho phân hệ này.

## 2. Cách chạy

```bash
pnpm install
pnpm dev      # cần NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY (đăng nhập)
pnpm test     # vitest: logic, API, giao diện (jsdom + fake-indexeddb)
pnpm build
```

Không cần biến môi trường AI: phân hệ này không dùng key của hệ thống.

## 3. Cấu trúc mã

```
src/lib/recruiter/
  types, constants, schema     mô hình dữ liệu (zod)
  store/                       RecruiterStore (interface) · localStore (IndexedDB) · hooks React
  merge, excel, fileLink       gộp dữ liệu · xuất/nhập .xlsx · tự lưu vào file (Chrome/Edge)
  report, reportExport         tính báo cáo (hàm thuần) · kiểu dáng và file HTML xuất ra
  pivot, compare               bảng tự dựng · so sánh hai kỳ (cùng công thức với báo cáo)
  candidates, candidateViews   quy tắc đổi trạng thái · lọc, việc cần làm
  analysis, pii, templates, messaging
  ai/                          providers (tên model) · prompts · parseResult · callProvider (server) · client · config
  server/api                   đăng nhập, giới hạn lượt, lỗi an toàn cho các route
src/components/recruiter/      giao diện
src/app/nhatuyendung/          trang
src/app/api/nhatuyendung/      route handlers
tests/recruiter/               test
```

Quy ước quan trọng:

- **UI chỉ đọc/ghi qua `RecruiterStore`.** Nhật ký đổi trạng thái do store tự ghi, nơi gọi không ghi tay.
- **Thời điểm** có dạng `YYYY-MM-DD HH:mm:ss` theo giờ máy, giống bản HTML; gộp dữ liệu so sánh chuỗi này.
- **Xóa là ẩn** (`hidden`, cột `An`), để gộp dữ liệu không làm bản ghi sống lại.
- **Tên model** chỉ khai báo ở `ai/providers.ts`.

## 4. Bảo mật và quyền riêng tư

- Mỗi route tự kiểm tra phiên đăng nhập (`auth.getUser()`), trả `Cache-Control: no-store`, không ghi log.
- API key lưu ở `localStorage` theo user id, mỗi nhà cung cấp một key; gửi qua header `x-user-ai-key`.
- URL nhà cung cấp cố định trong mã; tên model và key được kiểm tra định dạng trước khi gọi.
- Lỗi của nhà cung cấp được đổi thành thông báo của mình, không chép lại nguyên văn.
- Che PII (SĐT, email, CCCD/CMND, ngày đầy đủ) bật mặc định. **Họ tên, địa chỉ và nội dung khác trong CV vẫn được gửi cho AI.**
- "Ẩn hồ sơ" không xóa dữ liệu cá nhân khỏi trình duyệt hay file sao lưu.

## 5. Tương thích với bản HTML

- Giữ nguyên tên sheet và thứ tự cột; thêm cột `An` ở cuối `JD` và `UngVien`. Bản HTML giữ được cột này nhưng vẫn hiện bản ghi đã ẩn.
- Công thức báo cáo, 9 mẫu tin và prompt chấm CV đã đối chiếu khớp với `reference-TuyenDung.html`.
- Khác có chủ ý: nhận dạng SĐT chặt hơn (bản HTML nhận nhầm CCCD 12 số và để lộ chữ số cuối); mã mẫu tin mặc định cố định để gộp không nhân đôi.
- **Chưa kiểm chứng:** mở file do web xuất ra bằng bản HTML (SheetJS) đang dùng thật.

## 6. Giới hạn của chế độ LOCAL

- Dữ liệu theo từng trình duyệt trên từng máy. Xóa dữ liệu trình duyệt là mất nếu chưa sao lưu.
- Không đồng bộ thời gian thực. Làm nhóm qua file dùng chung chỉ có trên Chrome/Edge, và hai người ghi cùng lúc vẫn có thể gặp bản xung đột của OneDrive.
- File CV tối đa 4 MB (Vercel giới hạn kích thước request). Không đọc được CV scan; người dùng dán chữ.
- AI chỉ đọc 15.000 ký tự đầu của CV.
- Giới hạn lượt gọi dùng database (mục 7). Nếu database lỗi hoặc chưa chạy migration thì dùng bộ nhớ từng instance serverless, nên chỉ tương đối.
- Hàng chờ phân tích CV mất khi tải lại trang.

## 7. Việc cần làm trước khi phát hành

- [ ] Kiểm tra lại tên model trong `ai/providers.ts` (lần gần nhất: 09/12/2026).
- [ ] Gọi thử AI thật với cả ba nhà cung cấp.
- [ ] Chạy hết tiêu chí nghiệm thu trong `PROMPT_MVP_LOCAL.md` trên trình duyệt thật, gồm kéo thả Kanban, mở email/Gmail/Zalo, in PDF, liên kết file Excel.
- [ ] Mở file xuất từ web bằng bản HTML đang dùng.
- [ ] Chạy migration giới hạn lượt gọi trên database Supabase (xem mục Migration database).
- [ ] Rà trang `/privacy` để mô tả việc CV đi qua máy chủ và tới nhà cung cấp AI.
- [ ] Quyết định có cần chức năng xóa hẳn dữ liệu cá nhân của ứng viên.

## Migration database: giới hạn lượt gọi API

Phân hệ chỉ cần một migration: `supabase/migrations/20261209_recruiter_rate_limits.sql` (bảng `recruiter_rate_limits` và hàm `recruiter_hit`).
Chỉ lưu số lượt theo người dùng và khung giờ/ngày, không lưu nội dung request. Bảng bật RLS và không có policy, nên client không đọc hay ghi trực tiếp được.

Chạy một trong hai cách:

- Supabase CLI (đã `supabase login`): `supabase db query --linked -f supabase/migrations/20261209_recruiter_rate_limits.sql`
- Hoặc dán nội dung file vào Supabase Dashboard → SQL Editor → Run.

An toàn khi chạy lại. Hoàn tác: `supabase/rollbacks/20261209_recruiter_rate_limits_down.sql`.
Hàm đã được kiểm thử trên Postgres thật (PGlite) trong `tests/recruiter/rateLimitSql.test.ts`, chưa chạy trên database Supabase của dự án.

| API | Theo giờ | Theo ngày (giờ Việt Nam) |
|---|---|---|
| extract | 200 | 500 |
| analyze | 60 | 300 |
| rewrite | 60 | — |
| test | 20 | — |

Chỉnh ở `RATE_LIMITS` trong `src/lib/recruiter/server/api.ts`.

Chưa chạy migration hoặc database lỗi: API vẫn dùng được, chuyển sang giới hạn trong bộ nhớ (chỉ tương đối) và ghi **một dòng** cảnh báo
chứa `recruiter_hit` vào log server. Thấy dòng đó sau khi đã chạy migration nghĩa là hàm đang lỗi.

Kiểm tra sau khi chạy: đăng nhập, bấm "Kiểm tra kết nối" vài lần, rồi vào SQL Editor chạy `select * from recruiter_rate_limits` sẽ thấy dòng đếm.
Hàm tự dọn bản ghi cũ hơn 2 ngày thỉnh thoảng; muốn chắc chắn, bật `pg_cron` theo comment cuối file migration.

## 8. Giai đoạn 2 (chưa làm)

Chế độ CLOUD trên Supabase cho làm việc nhóm:

1. Bảng `recruiter_orgs`, `recruiter_members`, `recruiter_jobs`, `recruiter_candidates`, `recruiter_activities`, `recruiter_templates`, RLS theo thành viên tổ chức.
2. `cloudStore.ts` cài đặt cùng interface `RecruiterStore`; UI giữ nguyên.
3. Chuyển dữ liệu local → cloud bằng `exportAll()` / `importAll()`.
4. Giới hạn lượt gọi chuyển sang Supabase/Upstash.
5. Gói trả phí qua hệ thống thanh toán hiện có; điểm mở rộng `provider: "tuvannghe"`.
6. Nối tin đăng ở `/tuyendung` để ứng viên nộp hồ sơ thẳng vào phễu.
