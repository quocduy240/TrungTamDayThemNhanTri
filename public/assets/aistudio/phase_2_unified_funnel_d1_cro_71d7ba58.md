# PHASE 2 — Hợp nhất Phễu Đăng ký 2 Bước, Ghi D1 Trực tiếp & Tối ưu UX/CRO

- **Dự án:** `TrungTamDayThemNhanTri` (`https://daythemnhantri.com/`)
- **Mục tiêu:** Hợp nhất 3 form rời rạc (`submitTrialLead`, `handleEnrollSubmit`, `ProspectRegistrationPanel`) thành một phễu chuyển đổi 2 bước thống nhất (`Lead → Prospect DK-... → Student`), tách lưu trữ khách hàng tiềm năng ra bảng D1 trực tiếp để không ghi đè blob `nhantri_state`, và sắp xếp lại thứ tự trang chủ ưu tiên chuyển đổi trên di động.
- **Ràng buộc bắt buộc:** 100% logic xác định phía server (Zero-LLM). SQL D1 thuần, tuyệt đối không dùng comment `--` và không dùng CTE (`WITH ...`).

## 1. Lược đồ Cloudflare D1 (`migrations/0005_unified_leads_funnel.sql`)

Tạo tệp `migrations/0005_unified_leads_funnel.sql` với các câu lệnh SQL trực tiếp (không có `--`, không có `WITH`):

```sql
CREATE TABLE IF NOT EXISTS unified_leads (
  id TEXT PRIMARY KEY,
  tracking_code TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL DEFAULT 'LANDING_CTA',
  applicant_role TEXT NOT NULL DEFAULT 'PARENT',
  parent_name TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  phone_digits TEXT NOT NULL,
  grade INTEGER NOT NULL DEFAULT 6,
  level TEXT NOT NULL DEFAULT 'CAP_2',
  school TEXT NOT NULL DEFAULT '',
  campus TEXT NOT NULL DEFAULT 'CS1',
  course_id TEXT NOT NULL DEFAULT '',
  selected_subjects_json TEXT NOT NULL DEFAULT '[]',
  has_boarding INTEGER NOT NULL DEFAULT 0,
  has_shuttle INTEGER NOT NULL DEFAULT 0,
  annual_prepaid INTEGER NOT NULL DEFAULT 0,
  sibling_count INTEGER NOT NULL DEFAULT 1,
  estimated_monthly_fee INTEGER NOT NULL DEFAULT 0,
  estimated_total_fee INTEGER NOT NULL DEFAULT 0,
  preferred_test_slot TEXT NOT NULL DEFAULT '',
  pe_conflict_note TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'NEW',
  converted_student_id TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_unified_leads_status_created
  ON unified_leads (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_leads_phone_digits
  ON unified_leads (phone_digits, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_leads_tracking
  ON unified_leads (tracking_code);
```

## 2. Kiến trúc Phễu Chuyển đổi Thống nhất (2 Bước)

### 2.1. Luồng người dùng (Userflow)
1. **Điểm chạm thống nhất**: Tất cả nút CTA công khai (*Đăng ký học thử miễn phí*, *Đăng ký & Tính học phí* trên thẻ khóa học, *Đăng ký giữ chỗ ngay* trong Dự toán 30s, *Đăng ký tư vấn ngay* ở Quy trình 3 bước, và thanh Sticky CTA di động) đều mở cùng một component mới `src/components/UnifiedRegistrationSheet.tsx` (dạng Bottom Sheet trên mobile, Modal giữa màn hình trên desktop).
2. **Bước 1 — Giữ chỗ nhanh (3 trường bắt buộc, dưới 15 giây)**:
   - Tự động nhận ngữ cảnh truyền vào (`source`, `courseId`, `level`, `grade`, `hasBoarding`, `hasShuttle`, `annualPrepaid`, `siblingCount`, `estimatedMonthlyFee`, `estimatedTotalFee`) và hiển thị thẻ tóm tắt 1 dòng ở đầu sheet.
   - Chỉ yêu cầu người dùng điền 3 trường:
     1. **Họ tên Phụ huynh / Học sinh** (`required`)
     2. **SĐT / Zalo (10 số)** (`required`, kiểm tra Regex `^0\d{9}$`)
     3. **Khối lớp** (chọn nhanh dạng pill `Lớp 6` .. `Lớp 12` theo `activeLevelVis`)
   - Bấm **"Giữ chỗ học thử & Nhận TKB"** → gọi `POST /api/v1/public/register-unified`.
3. **Bước 2 — Xác nhận & Kích hoạt chuyển đổi kép (Zalo + Bổ sung lịch)**:
   - Hiển thị ngay **Mã hồ sơ `DK-XXXXXX`** kèm nút sao chép.
   - Nút chính nổi bật nhất: **"Nhắn Zalo Cô Mẫn (đã điền sẵn thông tin)"** — tự động copy đoạn tóm tắt cấu hình (`Mã DK-XXXX | Lớp 8 | Gói THCS + Bán trú | Dự toán 2.615.000đ/tháng`) vào clipboard và mở `https://zalo.me/0383884575`.
   - Khối tùy chọn không bắt buộc ngay bên dưới (*"Giúp thầy cô xếp lịch nhanh hơn — 10 giây"*):
     - Chọn trường đang học (`SchoolSelectField`)
     - Chọn khung giờ kiểm tra đầu vào (`Sáng T7`, `Chiều T7`, `Sáng CN`, `Chiều trong tuần`)
     - Ghi chú lịch trùng tiết Thể dục (`VD: Trùng tiết Thể dục sáng thứ 4`)
     - Bấm **"Cập nhật bổ sung"** → gọi `PATCH /api/v1/public/register-unified/:trackingCode` (xác thực bằng 4 số cuối SĐT).

### 2.2. Luồng dữ liệu & Bảo mật (Dataflow & Security)
- Tạo mới `worker/lib/unifiedLeadsRepository.ts`:
  - Ghi trực tiếp vào bảng D1 `unified_leads` bằng `env.DB.prepare(...).bind(...).run()` — **không gọi `saveState(env, db)`**, loại bỏ hoàn toàn xung đột `409 Conflict` khi nhiều phụ huynh đăng ký cùng lúc.
  - Chống trùng lặp (Idempotency / Deduplication): nếu cùng `phone_digits` và cùng `grade` gửi lại trong vòng 10 phút, cập nhật bản ghi hiện có thay vì tạo rác.
  - Rate limit theo IP (`isWorkerRateLimited(request, 'unified-lead', 8, 60_000)`). Nếu `env.TURNSTILE_SECRET_KEY` có cấu hình, xác thực token qua `worker/lib/turnstile.ts`.
  - Bắn sự kiện realtime lên `REALTIME_HUB` (`channel: 'notifications'`, `type: 'NEW_LEAD'`) để quản trị viên đang mở CMS nhận thông báo ngay lập tức.
- **Tương thích ngược cho CMS (`LeadsManagementModule.tsx`)**:
  - `GET /api/v1/leads` (quyền `MANAGER`) đọc từ `unified_leads` trong D1 (gộp thêm `db.trialLeads` cũ nếu có) để ban học vụ quản lý tập trung toàn bộ hồ sơ trên một bảng duy nhất.
  - `PATCH /api/v1/leads/:id` cập nhật trạng thái (`NEW` → `CONTACTED` → `TEST_SCHEDULED` → `ENROLLED` → `ARCHIVED`). Khi bấm **"Chuyển thành học sinh chính thức"**, tạo bản ghi trong `students` và lưu `converted_student_id`.

### 2.3. Tái cấu trúc thứ tự trang chủ (Mobile-First UX)
Trong `src/components/FrontendPortal.tsx` (chế độ `GUEST`):
1. **Hero gọn + CTA kép**: *Đăng ký học thử miễn phí* (mở `UnifiedRegistrationSheet`) và *Tính học phí 30 giây* (cuộn mượt tới `#du-toan-30s`).
2. **Gói khóa học (`#khoa-hoc`)**: Nút trên mỗi thẻ khóa học mở `UnifiedRegistrationSheet` truyền sẵn `courseId`, `level`, `monthlyPrice`.
3. **Dự toán học phí 30 giây (`#du-toan-30s`)**: Đưa lên ngay dưới Gói khóa học; nút *Đăng ký giữ chỗ ngay* mở `UnifiedRegistrationSheet` với đầy đủ cấu hình đã chọn (bỏ form inline trùng lặp nếu muốn gọn, hoặc giữ 3 ô nhập gọi chung `POST /api/v1/public/register-unified`).
4. **Quy trình Soạn–Trả bài 4 bước** & **Đội ngũ Giáo viên nổi bật** (mặc định hiển thị 6 giáo viên trên mobile, nút *"Xem toàn bộ 19 thầy cô"* để tránh kéo trang quá dài).
5. **Tách khối cộng đồng & thư viện**: Gộp *Tin tức*, *Thư viện truyền thông* và *Góc Lớp Học* vào một khối có **3 Tab chuyển đổi** (`Bản tin & Kinh nghiệm` | `Video & Hoạt động` | `Góc Lớp Học`), cắt giảm ~45% chiều dài cuộn trang chủ.
6. **Sticky Mobile Bar tối ưu**: Thay thanh đáy 4 nút dày đặc bằng thanh đáy 2 nút chuyển đổi rõ ràng cho khách vãng lai: `Tính học phí` + `Đăng ký học thử` (kèm nút nhỏ `Vào lớp / Tra điểm`).

## 3. Master Prompt dán trực tiếp vào Google AI Studio (Phase 2)

```text
Bạn là Senior Fullstack Engineer phụ trách nâng cấp hệ thống Trung Tâm Nhân Trí (React 19 + Vite 8 + Tailwind v4 + Cloudflare Workers/D1/KV/R2).
Hãy thực hiện ĐÚNG VÀ ĐỦ PHASE 2 theo đặc tả dưới đây.
RÀNG BUỘC BẮT BUỘC:
- 100% mã thuần xác định phía server (Zero-LLM, không gọi Gemini/OpenAI API).
- Mọi câu lệnh SQL D1 tuyệt đối KHÔNG dùng comment `--` và KHÔNG dùng CTE (`WITH ...`).

NHIỆM VỤ PHASE 2:
1. Tạo migration `migrations/0005_unified_leads_funnel.sql` định nghĩa bảng `unified_leads` và 3 index (`idx_unified_leads_status_created`, `idx_unified_leads_phone_digits`, `idx_unified_leads_tracking`). Đảm bảo hàm `ensureD1RelationalSchema` trong `worker/lib/storage.ts` cũng tạo bảng này an toàn bằng `prepare().run()`.
2. Tạo `worker/lib/unifiedLeadsRepository.ts` cung cấp các hàm D1 thuần:
   - `createOrMergeUnifiedLead(db, input)`: kiểm tra SĐT hợp lệ (10 số), chống gửi trùng trong 10 phút theo `phone_digits + grade`, sinh mã `DK-` + 6 ký tự in hoa, ghi trực tiếp vào bảng D1 `unified_leads` (KHÔNG ghi đè `nhantri_state`).
   - `updateUnifiedLeadDetails(db, trackingCode, phoneLast4, patch)`: cho phép phụ huynh bổ sung `school`, `preferred_test_slot`, `pe_conflict_note`, `note` ở Bước 2 sau khi đối chiếu đúng 4 số cuối SĐT.
   - `listUnifiedLeads(db, statusFilter?)` và `updateUnifiedLeadStatus(db, id, status, convertedStudentId?)`.
3. Gắn API vào `worker/index.ts`:
   - `POST /api/v1/public/register-unified`: áp dụng `isWorkerRateLimited`, xác thực Turnstile nếu có `TURNSTILE_SECRET_KEY`, ghi D1 qua `createOrMergeUnifiedLead`, và đẩy thông báo `NEW_LEAD` lên `REALTIME_HUB`.
   - `PATCH /api/v1/public/register-unified/:trackingCode`: cập nhật bổ sung Bước 2.
   - Cập nhật `GET /api/v1/leads` và `PATCH /api/v1/leads/:id` (quyền `MANAGER`) đọc/ghi trực tiếp bảng `unified_leads` và gộp tương thích ngược với dữ liệu `trialLeads` cũ.
4. Xây dựng component `src/components/UnifiedRegistrationSheet.tsx`:
   - Bước 1: Hiển thị thẻ tóm tắt khóa học/dự toán đã chọn + đúng 3 trường bắt buộc (`Họ tên PH/HS`, `SĐT/Zalo`, `Khối lớp`) + nút "Giữ chỗ học thử & Nhận TKB".
   - Bước 2: Hiển thị Mã hồ sơ `DK-XXXXXX` + nút "Chép thông tin & Mở Zalo Cô Mẫn" + form bổ sung tùy chọn (Trường học, Khung giờ test đầu vào, Lịch trùng Thể dục).
5. Cập nhật `src/components/FrontendPortal.tsx` và `src/components/LeadsManagementModule.tsx`:
   - Kết nối toàn bộ CTA công khai (Hero, CoursePackagesShowcase, Dự toán 30s, Quy trình 3 bước) vào `UnifiedRegistrationSheet`.
   - Đưa khối Dự toán 30s lên ngay dưới Gói khóa học; giới hạn hiển thị 6 giáo viên đầu trên mobile kèm nút "Xem tất cả"; gộp Tin tức + Thư viện truyền thông + Góc Lớp Học thành 1 khu vực 3 Tab để rút gọn chiều dài trang chủ.
   - Hiển thị đầy đủ các cột mới (`tracking_code`, `preferred_test_slot`, `pe_conflict_note`, `estimated_monthly_fee`) trong `LeadsManagementModule.tsx`.

TIÊU CHÍ NGHIỆM THU:
- `npm run lint` và `npm run build` thành công không lỗi.
- Gửi đăng ký Bước 1 ghi thẳng vào D1 `unified_leads`, trả về mã `DK-...` trong `< 300ms` mà không tăng `nhantri_state.version`.
- Bổ sung thông tin Bước 2 lưu thành công và hiện ngay trong tab Quản lý Leads của CMS.
```

## 4. Checklist kiểm thử sau khi hoàn tất Phase 2

- Chạy `wrangler d1 migrations apply nhantri-db --local` (và `--remote` khi deploy) xác nhận migration `0005` chạy sạch không lỗi cú pháp.
- Thử gửi form Bước 1 từ 3 vị trí khác nhau (Hero, Thẻ khóa học, Dự toán 30s) và kiểm tra cấu hình học phí được đính kèm chính xác trong `unified_leads`.
- Thử gửi trùng cùng SĐT & khối lớp trong vòng 1 phút: xác nhận hệ thống gộp bản ghi thay vì nhân đôi.
- Kiểm tra trên màn hình di động (390px): người dùng nhìn thấy CTA và Dự toán 30s nhanh chóng, hoàn tất đăng ký trong 2 bước và mở được Zalo Cô Mẫn kèm nội dung đã chép sẵn.
