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
  jobs                         đợt tuyển của vị trí (openedAt) và bù cho dữ liệu cũ
  queue                        hàng chờ phân tích CV: khôi phục khi mở lại, dọn dẹp
  onboarding, backup           màn hình chào, cảnh báo Safari, nhắc sao lưu
  dateInput, sampleData        đọc ngày/giờ dd/mm/yyyy · dữ liệu mẫu (chỉ localhost)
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
- Hàng chờ phân tích CV lưu **nội dung chữ của CV chưa duyệt** trong IndexedDB của trình duyệt (store `cvQueue`, theo từng tài khoản). Không lưu file gốc, không có trong `exportAll()` hay file Excel, không lên máy chủ. CV đã lưu tự rời hàng chờ sau 24 giờ; CV chưa lưu quá 7 ngày thì hỏi xóa; "Thay thế dữ liệu" và nút "Xóa hàng chờ" xóa hẳn.

## 5. Tương thích với bản HTML

- Giữ nguyên tên sheet và thứ tự cột; thêm cột `An` (xóa mềm) ở cuối `JD` và `UngVien`, và cột `NgayMo` (ngày mở đợt tuyển) ở cuối `JD`. Bản HTML giữ được các cột này nhưng vẫn hiện bản ghi đã ẩn.
- File cũ không có `NgayMo` vẫn nhập được: ngày mở đợt được bù bằng ngày sớm hơn giữa ngày cập nhật vị trí và ngày nhận CV sớm nhất, nên mọi hồ sơ cũ vẫn thuộc đợt hiện tại.
- Công thức báo cáo, 9 mẫu tin và prompt chấm CV đã đối chiếu khớp với `reference-TuyenDung.html`.
- Khác có chủ ý: nhận dạng SĐT chặt hơn (bản HTML nhận nhầm CCCD 12 số và để lộ chữ số cuối); mã mẫu tin mặc định cố định để gộp không nhân đôi.
- **Chưa kiểm chứng:** mở file do web xuất ra bằng bản HTML (SheetJS) đang dùng thật.

## 6. Giới hạn của chế độ LOCAL

- Dữ liệu theo từng trình duyệt trên từng máy. Xóa dữ liệu trình duyệt là mất nếu chưa sao lưu.
- Không đồng bộ thời gian thực. Làm nhóm qua file dùng chung chỉ có trên Chrome/Edge, và hai người ghi cùng lúc vẫn có thể gặp bản xung đột của OneDrive.
- File CV tối đa 4 MB (Vercel giới hạn kích thước request). Không đọc được CV scan; người dùng dán chữ.
- AI chỉ đọc 15.000 ký tự đầu của CV.
- Giới hạn lượt gọi dùng database (mục 7). Nếu database lỗi hoặc chưa chạy migration thì dùng bộ nhớ từng instance serverless, nên chỉ tương đối.
- Hàng chờ phân tích CV chỉ khôi phục trên cùng trình duyệt, cùng tài khoản; không chuyển sang máy khác.

## 7. Việc cần làm trước khi phát hành

- [ ] Kiểm tra lại tên model trong `ai/providers.ts` (lần gần nhất: 09/12/2026).
- [ ] Gọi thử AI thật với cả ba nhà cung cấp, chọn model từ danh sách.
- [ ] Chạy phần "Cần người thật" trong `TEST_VONG2.md` (đăng nhập thật, file CV thật, API key thật, Safari).
- [ ] Chạy hết tiêu chí nghiệm thu trong `PROMPT_MVP_LOCAL.md` trên trình duyệt thật, gồm kéo thả Kanban, mở email/Gmail/Zalo, in PDF, liên kết file Excel.
- [ ] Mở file xuất từ web bằng bản HTML đang dùng.
- [ ] Chạy migration giới hạn lượt gọi trên database Supabase (xem mục Migration database).
- [ ] Rà trang `/privacy` để mô tả việc CV đi qua máy chủ và tới nhà cung cấp AI.
- [ ] Quyết định có cần chức năng xóa hẳn dữ liệu cá nhân của ứng viên.

## Vòng 2 (sửa lỗi và hoàn thiện)

Kiểm thử: `pnpm test` (358 test), `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`. Kết quả kiểm tra và những mục chưa chạy được: `TEST_VONG2.md`.

| Mục | Thay đổi |
|---|---|
| 1.1 | Danh sách model đề xuất theo từng hãng (chọn hoặc "Khác…"), nút "Chọn model khác" khi model không tồn tại |
| 1.2 | Tiến độ vị trí chỉ tính đợt tuyển hiện tại (`Job.openedAt`, cột Excel `NgayMo`), nút "Mở đợt tuyển mới", gợi ý đóng vị trí khi đủ chỉ tiêu |
| 1.3 | Màn hình chào, trạng thái lưu trữ của trình duyệt, cảnh báo Safari/iOS, nhắc sao lưu khi quá 20 hồ sơ mới/sửa |
| 1.4 | Giới hạn lượt gọi API bằng Supabase (migration bên dưới), có chế độ dự phòng |
| 2.1 | Ô "Tôi là" trên thanh trên; hỏi tên một lần nếu chưa biết |
| 2.2 | Ô ngày/giờ luôn `dd/mm/yyyy` và `HH:mm` (`DateInput`, `TimeInput`) |
| 2.3 | Hàng chờ CV lưu trong trình duyệt, không mất khi tải lại |
| 2.4 | Ô "Việc cần làm" gọn, "+N nữa" mở danh sách đã lọc |

**Nâng cấp dữ liệu trong trình duyệt (tự động, không cần làm gì):** IndexedDB lên version 3. v2 bù `openedAt` cho vị trí cũ; v3 thêm kho `cvQueue`. Đã có test nâng cấp từ version 1 và 2.

**Việc phải làm trên server:** chạy migration `20261209_recruiter_rate_limits.sql` (mục dưới). Trước khi chạy, API vẫn dùng được với giới hạn dự phòng.

**Model đã đối chiếu với tài liệu chính thức ngày 09/12/2026** (đối chiếu lại trước mỗi lần phát hành; xem comment đầu `ai/providers.ts`):

| Hãng | Model (mặc định in đậm) | Nguồn |
|---|---|---|
| OpenAI | **`gpt-6-luna`**, `gpt-6.2-sol` (Chat Completions: Supported) | developers.openai.com/api/docs/models |
| Anthropic | **`claude-haiku-5-5`**, `claude-sonnet-5-5` | platform.claude.com/docs/en/about-claude/models/overview |
| Google | **`gemini-3.5-flash-lite`**, `gemini-3.8-flash` (badge Stable) | aistudio.google.com/docs/models |

`gpt-6.2-astra` chưa đưa vào vì chưa xác nhận được hỗ trợ Chat Completions. Một đánh giá bên ngoài từng cho rằng `gpt-6-luna` không tồn tại; kiểm tra lại trên trang chính thức cho thấy nó là model hiện hành (nhãn "Latest"), còn `gpt-6-astra` và `gpt-5.6-luna` mới là tên không có trên trang.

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
