# Phân hệ Nhà tuyển dụng (`/nhatuyendung`) — chế độ LOCAL

Tài liệu cho người bảo trì: kiến trúc, cách chạy, giới hạn và việc còn lại.
Hướng dẫn cho người dùng cuối nằm trong ứng dụng (`/nhatuyendung/app/huong-dan`).

## 1. Tổng quan

| URL | Nội dung |
|---|---|
| `/nhatuyendung` | Trang giới thiệu (công khai, cho phép index) |
| `/nhatuyendung/app` | Việc cần làm, chỉ số, phễu, theo nguồn |
| `/nhatuyendung/app/{vi-tri,phan-tich-cv,ung-vien,kho-ung-vien,lich-pv,tin-nhan,bao-cao,cai-dat,huong-dan}` | Ứng dụng (cần đăng nhập, `noindex`) |
| `POST /api/nhatuyendung/extract` | File CV → `{text, email, phone}` |
| `POST /api/nhatuyendung/ai/{analyze,rewrite,jd,test}` | Chuyển tiếp lời gọi AI bằng key của người dùng (`jd`: soạn mô tả công việc) |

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
- [ ] Chạy hai migration giới hạn lượt gọi trên database Supabase (xem mục Migration database).
- [ ] Chạy phần "Cần người thật" trong `TEST_VONG3.md` (mở `.ics` trong Outlook/Google Calendar, mở thư offer `.docx` trong Word, in PDF, gọi AI thật cho soạn JD).
- [x] Trang `/privacy` (mới, 10/12/2026) mô tả dữ liệu nằm ở đâu, CV đi qua máy chủ, việc gửi tới nhà cung cấp AI, thời hạn lưu và ẩn danh hóa; chỉ phạm vi phân hệ Nhà tuyển dụng. **Chủ site cần rà lại** (căn cứ pháp lý, thông tin liên hệ, và có cần chính sách chung cho toàn site) và cập nhật mỗi khi đổi cách xử lý dữ liệu (hằng `UPDATED` trong `src/app/privacy/page.tsx`).
- [x] Xóa dữ liệu cá nhân: đã có ẩn danh hóa (vòng 3, mục 4.1). Còn việc người dùng tự xóa các file sao lưu cũ đã tải.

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

## Vòng 3 (khớp cách làm thực tế, báo cáo cho quản lý, tuân thủ)

Kiểm thử: `pnpm test` (34 file, hơn 500 test; vòng 3.1: 44 file, 600 test), `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`. Kết quả và những mục chưa chạy được: `TEST_VONG3.md`.

| Mục | Thay đổi |
|---|---|
| 1.1 | Kho ứng viên (`/kho-ung-vien`): một người nhiều hồ sơ ứng tuyển (khóa `personKey` theo SĐT, rồi email), ứng tuyển vị trí khác, chấm lại bằng nội dung CV đã lưu (`cvTexts`) |
| 1.2 | Chọn nhiều hồ sơ: đổi trạng thái, phân công, ẩn, nhắn nhóm (BCC), xuất Excel; một giao dịch, hoàn tác trong 10 giây |
| 1.3 | Việc cần làm / gọi lại (`tasks`), "Kết quả liên hệ" trong hồ sơ, gợi ý loại sau 3 lần không nghe máy |
| 2.1 | Nhập ứng viên từ Excel/CSV của trang tuyển dụng: tự tìm dòng tiêu đề, ghép cột (nhớ theo nguồn), xử lý trùng |
| 2.2 | Phỏng vấn nhiều vòng (`interviews`) + phiếu đánh giá + phiếu in + file mời `.ics` + lịch tuần `/lich-pv` |
| 3.1 | Thử việc: trạng thái "Qua thử việc" (bước phễu thứ 9) và "Không qua thử việc", hạn thử việc, nhắc việc |
| 3.2 | Lương mong muốn, tự tách số từ chuỗi (`salary.ts`), so với offer, trung vị theo vị trí |
| 3.3 | Chi phí tuyển dụng theo nguồn × tháng (`sourceCosts`), phân bổ về từng CV, chi phí/CV, /người nhận việc, /người qua thử việc |
| 4.1 | Đồng ý xử lý dữ liệu, thời hạn lưu hồ sơ, gia hạn, ẩn danh hóa (không hoàn tác) |
| 4.2 | AI soạn JD (`POST /api/nhatuyendung/ai/jd`), cảnh báo yêu cầu phân biệt đối xử |
| 4.3 | Xuất thư offer Word (`docx`) và trang in A4 |

### Mô hình dữ liệu thêm ở vòng 3

| Thay đổi | Ghi chú |
|---|---|
| `Candidate` thêm `personKey`, `expectedSalary(+Value)`, `offerSalaryValue`, `probationEndDate`, `probationNote`, `consentStatus/Date/Note`, `retentionUntil`, `anonymizedAt` | Các trường PV cũ (`interviewDate/Time/Place/interviewer/interviewResult`) giữ nguyên và tự đồng bộ theo vòng sắp tới (hoặc vòng cuối) |
| `Interview` (mới), `Task` (mới), `SourceCost` (mới) | Thêm vào `Dataset`; `datasetSchema` cho phép thiếu (mặc định rỗng) nên file Excel cũ vẫn nhập được |
| `Activity` thêm loại `contact`, `interview` và cờ `redacted` | Khi gộp, bản đã xóa nội dung (`redacted`) luôn thắng để dữ liệu cá nhân không quay lại từ file / máy khác |
| `Job.interviewCriteria` | Tiêu chí chấm phỏng vấn; trống thì lấy từ yêu cầu BẮT BUỘC + 3 tiêu chí chung |
| `Settings` thêm `saveCvText`, `importMappings`, `probationDays`, `retentionMonths`, `offerLetterTemplate`, `signerName`, `signerTitle`, `logoDataUrl` | `logoDataUrl` chỉ ở máy này, không vào Excel và không bị file nhập ghi đè |
| Mẫu tin mặc định thêm 2 mẫu "Xin đồng ý lưu hồ sơ" (Email, Zalo) | Người dùng cũ được bổ sung khi nâng cấp IndexedDB (không đè mẫu đã sửa) |

### Sheet và cột Excel thêm (chỉ thêm, không đổi cột cũ)

- Sheet mới: `PhongVan`, `CongViec`, `ChiPhi`; `NoiDungCV` (chỉ khi người dùng chọn "Kèm nội dung CV").
- `UngVien`: `MaNguoi`, `LuongMongMuon`, `LuongMongMuonSo`, `LuongOfferSo`, `NgayHetThuViec`, `GhiChuThuViec`, `DongYXuLyDuLieu`, `NgayDongY`, `GhiChuDongY`, `GiaHanLuuDen`, `NgayAnDanh`.
- `JD`: `TieuChiPV` (sau `NgayMo`). `LichSu`: `DaAnDanh`.
- `CaiDat`: `LuuNoiDungCV`, `SoNgayThuViec`, `SoThangLuuHoSo`, `MauThuOffer`, `NguoiKy`, `ChucVuNguoiKy`, `GhepCot` (JSON theo nguồn).
- Bản HTML cũ không biết hai trạng thái thử việc mới: hồ sơ ở trạng thái đó sẽ bị đổi thành "Mới" khi mở bằng công cụ cũ.

## Vòng 3.1 (sửa lỗi dữ liệu và hoàn thiện sau đánh giá vòng 3)

Kiểm thử và bảng đỏ → xanh: `TEST_VONG3_1.md`.

| Mục | Thay đổi |
|---|---|
| 1.1 | Hoàn tác thao tác hàng loạt **không xóa** dòng nhật ký mà đánh dấu `voided` (+ `voidedAt`; cột Excel `DaHuy`, `NgayHuy` ở `LichSu`) và ghi thêm dòng "Hoàn tác thao tác hàng loạt". Khi gộp, bản `voided` luôn thắng (như `redacted`). Mọi phép tính từ nhật ký (báo cáo, số ngày ở bước, tin đã gửi, nhắc việc, kho ứng viên, đếm "không nghe máy") bỏ qua dòng `voided` qua `liveActivities()` |
| 1.2 | Ẩn danh hóa "dính": `enforceAnonymization()` (trong `privacy.ts`) được áp ở cuối `mergeDatasets` và khi nhập "Thay thế": hồ sơ đã ẩn danh ở **bất kỳ bên nào** thì kết quả bị xóa các trường cá nhân dù bản kia mới hơn, nhưng giữ thay đổi không phải thông tin cá nhân của bản mới hơn. Áp cả cho phỏng vấn, việc cần làm, nhật ký. Nội dung CV trong file sao lưu của người đã ẩn danh không được nhập lại (`cvTextsToImport`, nhận ra người qua mã hồ sơ nên không lưu số điện thoại cũ). Nhập "Thay thế" mặc định giữ ẩn danh; khôi phục cần tick và xác nhận hai lần (`importAll(data, mode, { restoreAnonymized })`) |
| 1.3 | Nâng cấp IndexedDB: `blocking` (tab cũ đóng kết nối, lưu file liên kết lần cuối trong tối đa 2 giây, hiện banner Tải lại), `blocked` (tab mới hiện hướng dẫn rồi tự tiếp tục), `terminated`, quá 10 giây báo lỗi. Các bước nâng cấp xếp v1 → v8 tăng dần; thêm v9 chỉ cần thêm khối `if (oldVersion < 9)` cuối và tăng `DB_VERSION` |
| 2.1 | Kho ứng viên phân trang 100 người/lần (`POOL_PAGE_SIZE`) |
| 2.2 | Ngăn chi tiết ứng viên chia 5 tab, một nút "Lưu thay đổi", dấu chấm thay đổi chưa lưu |
| 2.3 | `.ics`: UID riêng từng bản (`pv-<id>-uv@`, `pv-<id>-pv@`); bản người phỏng vấn `METHOD:PUBLISH` không `ORGANIZER`; link Google Calendar của người phỏng vấn không chứa thông tin cá nhân của ứng viên |
| 2.4 | Nhãn "Tôi là" gọn; dữ liệu mẫu không tính vào nhắc sao lưu; 0 cảnh báo lint trong phân hệ |

**Thay đổi dữ liệu:** `Activity` thêm `voided`, `voidedAt` (mặc định false / rỗng; file Excel cũ vẫn nhập được). Không có phiên bản IndexedDB mới (vẫn v8).

**Quy tắc khi sửa hàm gộp / nhập:** mọi đường đưa dữ liệu vào (`importAll` chế độ gộp, `syncWithFile`, nhập Excel) đều đi qua `mergeDatasets`; đừng ghi thẳng bản ghi từ bên ngoài vào kho mà không qua nó, nếu không sẽ bỏ qua ẩn danh hóa và dòng đã hoàn tác.

### Nâng cấp IndexedDB (tự động; có test nâng cấp từng bước)

v4 kho `cvTexts` + `personKey` cho hồ sơ cũ · v5 `tasks` · v6 `interviews` (hồ sơ có ngày PV thành vòng 1, mã `pv-<mãHồSơ>-1` cố định) · v7 `sourceCosts` + điền số tiền lương cho hồ sơ cũ · v8 mẫu tin "Xin đồng ý lưu hồ sơ".

### Phụ thuộc mới

`docx` (tạo file Word tại trình duyệt). Không thêm thư viện nào khác.

### Việc cần lưu ý khi vận hành

- Ẩn danh hóa chỉ xóa dữ liệu trong trình duyệt này; file Excel đã tải, file liên kết và máy khác phải được người dùng xử lý. Giao diện đã nhắc sao lưu lại ngay sau khi ẩn danh.
- Số liệu báo cáo giữ nguyên sau ẩn danh hóa vì chỉ xóa thông tin nhận ra người; `reason` (lý do loại) được giữ nên người dùng không nên ghi tên người vào ô này.
- Phân bổ chi phí: mỗi khoản chia đều cho các CV cùng nguồn nhận trong tháng đó (gắn vị trí thì chỉ CV của vị trí đó). Khoản chưa có CV nào khớp được cảnh báo ở Cài đặt và chưa vào báo cáo.

## Migration database: giới hạn lượt gọi API

Phân hệ cần hai migration, chạy theo thứ tự: `supabase/migrations/20261209_recruiter_rate_limits.sql` (bảng `recruiter_rate_limits` và hàm `recruiter_hit`) rồi `supabase/migrations/20261210_recruiter_rate_limits_jd.sql` (thêm loại giới hạn `jd` cho AI soạn JD; chưa chạy thì route `/ai/jd` vẫn dùng được với giới hạn dự phòng và ghi một cảnh báo).
Chỉ lưu số lượt theo người dùng và khung giờ/ngày, không lưu nội dung request. Bảng bật RLS và không có policy, nên client không đọc hay ghi trực tiếp được.

Chạy một trong hai cách:

- Supabase CLI (đã `supabase login`): `supabase db query --linked -f supabase/migrations/20261209_recruiter_rate_limits.sql`
- Hoặc dán nội dung file vào Supabase Dashboard → SQL Editor → Run.

An toàn khi chạy lại. Hoàn tác: `supabase/rollbacks/20261210_recruiter_rate_limits_jd_down.sql` (chỉ bỏ `jd`) và `supabase/rollbacks/20261209_recruiter_rate_limits_down.sql`.
Hàm đã được kiểm thử trên Postgres thật (PGlite) trong `tests/recruiter/rateLimitSql.test.ts`, chưa chạy trên database Supabase của dự án.

| API | Theo giờ | Theo ngày (giờ Việt Nam) |
|---|---|---|
| extract | 200 | 500 |
| analyze | 60 | 300 |
| rewrite | 60 | — |
| jd | 30 | — |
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
7. Yêu cầu tuyển dụng và phê duyệt, phê duyệt offer.
8. Link riêng cho người phỏng vấn tự điền phiếu đánh giá (hiện HR nhập lại từ phiếu in).
9. Đồng bộ lịch (Google / Microsoft) thay cho file `.ics`; gửi email thật từ hệ thống.
