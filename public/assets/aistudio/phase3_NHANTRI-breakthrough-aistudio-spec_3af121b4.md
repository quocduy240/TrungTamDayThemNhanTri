# Đặc Tả Kỹ Thuật Phase 3 & Cải Tiến Đột Phá — `daythemnhantri.com` (AI Studio Ready)

> **Tài liệu triển khai chuẩn cho Google AI Studio / Developer**\
> **Dự án:** Trung Tâm Dạy Thêm Học Thêm Nhân Trí (`quocduy240/TrungTamDayThemNhanTri`, nền tảng sau commit `5a8687d`)\
> **Hạ tầng:** Cloudflare Workers (`trungtamdaythemnhantri`) + D1 (`nhantri-db`) + KV (`NHANTRI_KV`) + R2 (`nhantri-media`) + Durable Objects (`NhanTriRealtimeHub`) + React 19 / Vite 8 / Tailwind CSS v4.

---

## 1. Bối cảnh & Mục tiêu đo lường của Phase 3

Dựa trên kiểm toán mã nguồn thực tế (`168.912` dòng code) và dữ liệu production (`daythemnhantri.com`, `/api/v1/bootstrap` `44,48 KB`, `ETag: W/"v2682"`), Phase 1 & Phase 2 đã giải quyết tốt bootstrap nhẹ và phễu `unified_leads`. Tuy nhiên, 4 nút thắt lớn đang kìm hãm tốc độ, SEO tự nhiên và tỷ lệ chuyển đổi:

| Hạng mục | Hiện trạng đo được | Mục tiêu Phase 3 |
| :--- | :--- | :--- |
| **Entry JS Bundle** | `/assets/index-o2TsRXRc.js` \~**1,04 MB** chưa nén do `FrontendPortal.tsx` (`4.446` dòng) import tĩnh cả 3 cổng + nhiều widget dưới nếp gấp | Giảm entry JS xuống **<= 350 KB** chưa nén (giảm 65–70%) bằng tách 3 cổng lazy-load & tách `timetableEngine` khỏi entry |
| **Local SEO & Chia sẻ MXH** | `60` bài viết chỉ nằm trong SPA; chưa có `/sitemap.xml`, `/robots.txt`, chưa có Edge OG meta cho `/bai-viet/:slug` | Triển khai Edge SEO hoàn chỉnh (`/sitemap.xml`, `/robots.txt`, inject OG/JSON-LD `Article` động từ D1/KV tại Worker) |
| **Thu hút & Chuyển đổi (CRO)** | `PublicLibraryPreviewSection` khóa tải đề bằng đăng nhập đầy đủ; chưa có công cụ tự kiểm tra lỗ hổng kiến thức & ghép lịch bù Thể dục | Mở **Soft Lead-Gate** tải đề trường Long Xuyên, **Diagnostic Mini-Quiz 5 phút** (Zero-LLM), **Interactive Schedule Matcher** & **Referral `REF-XXXX`** |
| **Giữ chân (PH / HS / GV)** | Tổ Giáo viên Trả kiểm bài chưa có giao diện ghi nhận 1 chạm trên mobile; phụ huynh phải chủ động đăng nhập xem tiến độ | Thêm **Teacher Pocket Mode** (tick trả bài 10 giây/nhóm 6–7 em) & **Weekly Parent Digest Card** (link bảo mật theo token gửi 1 chạm qua Zalo) |

---

## 2. Quy ước kỹ thuật BẮT BUỘC (Hard Constraints cho AI Studio)

Mọi thay đổi trong Phase 3 phải tuân thủ tuyệt đối 6 nguyên tắc sau:

1. **Zero-LLM 100% cho luồng công khai & cốt lõi:** Diagnostic Quiz, Schedule Matcher, Soft Lead-Gate, SEO Edge, Referral và Teacher Pocket Mode chạy hoàn toàn bằng TypeScript/D1 xác định. Không thêm bất kỳ lời gọi Gemini/LLM nào vào các route `/api/v1/public/*`.
2. **Cloudflare D1 SQL sạch tuyệt đối:**
   * **KHÔNG** viết bất kỳ comment `--` nào trong file migration `.sql` mới (`0006_*`) hoặc chuỗi SQL trong Worker.
   * **KHÔNG** dùng CTE (`WITH ... AS (...)`). Chỉ dùng `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `ALTER TABLE`, `CREATE TABLE`, `CREATE INDEX`.
   * Mọi truy vấn bắt buộc dùng `env.DB.prepare(sql).bind(...params)`.
3. **Refactor Gate (Chống phình Monolith):**
   * **KHÔNG** nhồi logic mới vào `worker/index.ts` (`9.809` dòng), `server.ts` (`11.781` dòng), `FrontendPortal.tsx` (`4.446` dòng) hay `TimetableModule.tsx` (`4.871` dòng).
   * Bắt buộc tạo module riêng theo đúng tên file quy định ở Mục 3 & 4, rồi chỉ thêm tối thiểu số dòng đấu nối (routing/import).
4. **Giữ đồng bộ 2 Runtime 1:1:** Mọi endpoint mới tạo trong `worker/lib/*` và gắn vào `worker/index.ts` đều phải có route tương ứng trong `server.ts` (dùng local store tương thích) để `npm run dev` chạy giống hệt Cloudflare Workers.
5. **An toàn UI & Bảo mật:** Không dùng `window.alert`, `window.confirm`, `window.open`; không lộ secret xuống `VITE_*`; không ghi đè `nhantri_state` cho các tương tác công khai tần suất cao.
6. **Pre-Deploy Gate bắt buộc:**
   * `npm run lint` (`tsc --noEmit`) — 0 lỗi.
   * `npm run build` — 0 lỗi, xác minh kích thước chunk chính trong `dist/assets/`.
   * `npx wrangler deploy --dry-run` — đóng gói thành công.
   * Chạy migration mới lên D1 remote trước khi push deploy.

---

## 3. Lộ trình kỹ thuật Phase 3 (Chia 4 Gói công việc độc lập)

### Gói 3A — Tối ưu Hiệu năng & Tách Monolith `FrontendPortal.tsx` (P0)

**Vấn đề gốc:** `src/App.tsx` import tĩnh `FrontendPortal`, trong khi `FrontendPortal.tsx` import tĩnh các component của Cổng Phụ huynh (`PortalAuthGates`, `PortalModeVisualEnhancements`, `SmartLearningRetentionWidgets`), các khối dưới nếp gấp (`SocialActivityLibrary`, `PublicLibraryPreviewSection`, `FrontendEditorialFeed`, `SoanTraBaiShowcase`) và engine nặng (`src/lib/timetableEngine.ts` — `1.851` dòng).

**Kiến trúc tách mới:**

1. Tạo `src/components/portal/ParentPortalView.tsx`: Chứa toàn bộ giao diện chế độ `PARENT` (chỉ được `lazy()` load khi `frontendMode === 'PARENT'`). Chuyển `vietqr`, `tuitionCalculator` (phần lịch sử đóng phí), `ParentAuthGate`, `ParentTodayStatusDashboard` vào đây.
2. Tạo `src/components/portal/ClassroomPortalView.tsx`: Chứa toàn bộ giao diện chế độ `TEACHER_STUDENT` (chỉ được `lazy()` load khi `frontendMode === 'TEACHER_STUDENT'`). Chuyển `ClassroomAuthGate`, `StudentDailyChecklistCard`, `MicroRemediationChallenge`, `StudentProgressStreakCard`, `timetableEngine` vào đây.
3. Chuyển các khối dưới nếp gấp của chế độ `NEW_CUSTOMER` sang `React.lazy` kèm `Suspense` + skeleton nhẹ (tải khi cuộn gần tới hoặc sau khi render Hero):
   * `SocialActivityLibrary`
   * `PublicLibraryPreviewSection`
   * `FrontendEditorialFeed`
   * `SoanTraBaiShowcase`
4. Cập nhật `vite.config.ts`: Bổ sung `codeSplitting` group cho `vendor-motion` (`motion`) và `vendor-katex-mafs-three` (`katex|mafs|three`) để không bao giờ rò vào entry chunk.

**Tiêu chí nghiệm thu 3A:**

* Entry JS chunk (`dist/assets/index-*.js`) giảm từ \~`1.040 KB` xuống **<= 350 KB** chưa nén.
* Không phá vỡ bất kỳ hành vi nào của 3 chế độ cổng (`NEW_CUSTOMER`, `PARENT`, `TEACHER_STUDENT`) và chế độ CMS.

---

### Gói 3B — Edge Local SEO & Dynamic Social Preview tại Cloudflare Worker (P0)

**Vấn đề gốc:** 60 bài viết SEO trong D1 hiện không có URL công khai được Googlebot/Zalo/Facebook đọc đúng tiêu đề, mô tả và ảnh bìa R2; chưa có `/sitemap.xml` và `/robots.txt`.

**Module mới cần tạo:**

* `worker/lib/seoEdgeRoutes.ts` (và gắn 1 dòng gọi `handleSeoEdgeRoutes(...)` trong `worker/index.ts` + mirror trong `server.ts`).
* Cập nhật `wrangler.jsonc`: Thêm `"/sitemap.xml"`, `"/robots.txt"`, `"/bai-viet/*"`, `"/khoa-hoc/*"` vào `assets.run_worker_first` để Worker xử lý trước khi trả static `index.html`.

**Chức năng chi tiết trong `worker/lib/seoEdgeRoutes.ts`:**

1. `GET /robots.txt`: Cho phép crawl toàn bộ trang công khai, `/bai-viet/`, `/khoa-hoc/`; `Disallow: /api/`; khai báo `Sitemap: https://daythemnhantri.com/sitemap.xml`. Cache `public, max-age=86400`.
2. `GET /sitemap.xml`: Truy vấn trực tiếp danh sách `slug, updated_at` từ bảng D1 `articles` (`status = 'PUBLISHED'`) + các URL tĩnh chính (`/`), sinh XML hợp lệ, cache trên Edge Cache (`s-maxage=3600`).
3. `GET /bai-viet/:slug`:
   * Tải `index.html` từ `env.ASSETS.fetch(new Request(new URL('/', request.url)))`.
   * Truy vấn metadata bài viết theo `slug` từ D1/Edge Cache (`title`, `excerpt`, `cover_image_url`, `published_at`, `updated_at`, `author_name`).
   * Dùng `HTMLRewriter` (native của Cloudflare Workers, cực nhanh, không tốn RAM) thay thế `<title>`, `<meta name="description">`, `<link rel="canonical">`, các thẻ `og:title`, `og:description`, `og:image`, `og:url`, `twitter:*` và chèn thêm `<script type="application/ld+json">` kiểu `Article` + `BreadcrumbList`.
   * Client SPA khi mở URL `/bai-viet/:slug` tự động đọc `window.location.pathname` để mở thẳng modal/view đọc bài viết đó mà không cần người dùng bấm lại.

---

### Gói 3C — Động cơ Tăng trưởng & Chuyển đổi Đột phá (CRO & Acquisition — P1)

Gói này tập trung trực tiếp vào 4 tính năng giúp **tăng mạnh lượng khách hàng tìm đến** và **tăng tỷ lệ chuyển đổi thành học sinh chính thức** tại Long Xuyên:

#### 1. Soft Lead-Gate cho Kho Đề Thi & Bài Soạn Trường Long Xuyên

* **File cập nhật/tạo mới:** `src/components/LibraryLeadGateModal.tsx` (gắn vào `PublicLibraryPreviewSection.tsx`).
* **Luồng UX:** Khi khách chưa đăng nhập bấm "Xem / Tải đề" (ví dụ đề giữa kỳ Toán 8 THCS Lý Thường Kiệt, đề vào 10 Thoại Ngọc Hầu), thay vì bắt đăng nhập tài khoản học sinh, mở modal 10 giây chỉ hỏi **Tên phụ huynh/HS + SĐT Zalo + Khối lớp**.
* **Backend:** Gọi thẳng `POST /api/v1/public/register-unified` với `source: 'LIBRARY_EXAM_GATE'` và `note: 'Tải tài liệu: <tên đề>'`. Ngay sau khi nhận `200 OK`, mở khóa tải/xem đề ngay trong phiên (lưu cờ tạm trên memory/sessionStorage, không lưu token nhạy cảm) và gợi ý nút "Nhận lịch học thử miễn phí cùng lớp này".

#### 2. Công cụ "Khám Lỗ Hổng Kiến Thức 5 Phút" (Zero-LLM Diagnostic Mini-Quiz)

* **File mới:** `src/lib/diagnosticQuizBank.ts` + `src/components/DiagnosticQuizSheet.tsx`.
* **Luồng UX:** Cho phép học sinh Khối 6–12 chọn **Khối + Môn (Toán / Văn / Tiếng Anh / KHTN)**, làm nhanh **5 câu trắc nghiệm chuẩn GDPT 2018** (chấm điểm tức thì 100% client-side, Zero-LLM).
* **Kết quả & Chuyển đổi:** Hiển thị ngay **Biểu đồ Radar/Thanh 3 mảng kiến thức** (Nền tảng / Vận dụng / Trình bày), chỉ rõ mảng đang hổng, đề xuất đúng gói lớp tại Nhân Trí và nút **"Nhận lộ trình bù lỗ hổng & Học thử miễn phí"** mở `UnifiedRegistrationSheet` đã điền sẵn `grade`, `selectedSubjects`, `source: 'DIAGNOSTIC_QUIZ'` và tóm tắt kết quả vào `note`.

#### 3. Interactive Schedule Matcher — "Xếp Lịch Chống Trùng Tiết Thể Dục"

* **File mới:** `src/components/ScheduleMatcherWidget.tsx` (đặt gọn trong khối Quy trình / Dự toán học phí).
* **Luồng UX:** Phụ huynh chọn **Trường đang học** (Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP...) + **Buổi học chính khóa** (Sáng / Chiều) + **Thứ có tiết Thể dục trái buổi** (T2–T7).
* **Kết quả:** Engine xác định (`timetableEngine` hoặc hàm thuần nhẹ `src/lib/scheduleMatcherCore.ts`) hiển thị ngay **Lịch học mẫu tại Nhân Trí** + tự động đánh dấu **Ca học bù 17h30–19h00** cho ngày trùng Thể dục, kèm nút **"Giữ suất lịch này"** truyền thẳng `school` và `peConflictNote` vào `UnifiedRegistrationSheet`.

#### 4. Hệ thống Giới thiệu Phụ huynh (Referral `REF-XXXX`)

* **Migration mới:** `migrations/0006_phase3_growth_and_retention.sql` (sạch 100% — KHÔNG `--`, KHÔNG `WITH`).
* Thêm cột `referral_code TEXT NOT NULL DEFAULT ''` và `diagnostic_summary TEXT NOT NULL DEFAULT ''` vào `unified_leads` (hoặc bảng liên kết `lead_attributions` nếu tránh `ALTER TABLE` lặp).
* Phụ huynh đã đăng nhập trong Cổng Phụ huynh có nút **"Mời bạn học cùng — Nhận ưu đãi học phí"** tạo link `https://daythemnhantri.com/?ref=NT-<mã>` tự động lưu `referral_code` khi người được mời đăng ký qua `UnifiedRegistrationSheet`.

---

### Gói 3D — Tiện ích Giữ chân Học sinh, Giáo viên & Phụ huynh (Retention — P1)

#### 1. Teacher Pocket Mode — Chấm Trả Bài 1 Chạm (Tổ Giáo viên Trả kiểm bài)

* **File mới:** `src/components/TeacherPocketCheckin.tsx` + `worker/lib/pocketCheckinRoutes.ts`.
* **Nghiệp vụ thực tế tại Nhân Trí:** Tổ Giáo viên Trả kiểm bài kèm nhóm nhỏ 6–7 em mỗi buổi. Giao diện mobile 1 tay cho phép:
  * Chọn lớp/nhóm hiện tại → danh sách 6–7 em hiện ngay dạng thẻ lớn.
  * 1 chạm chọn trạng thái: **Thuộc bài tốt (Xanh)** / **Cần kèm thêm (Vàng)** / **Chưa làm BT (Đỏ)** + chọn nhanh 1–2 tag nhận xét sẵn (*"Chữ đẹp, làm nhanh"*, *"Cần ôn lại công thức"*, *"Đã bù bài đầy đủ"*).
  * Ghi trực tiếp vào bảng D1 mới `daily_recitation_logs` (không đụng `nhantri_state`), đồng thời phát sự kiện `RECITATION_UPDATED` qua `NhanTriRealtimeHub`.

#### 2. Weekly Parent Digest — Sổ Liên Lạc Tuần 1-Chạm (Zalo Ready)

* **File mới:** `worker/lib/parentDigestRoutes.ts` + `src/components/PublicWeeklyDigestView.tsx`.
* **Luồng hoạt động:**
  * Endpoint `GET /api/v1/public/digest/:token` (read-only, Edge-cached 5 phút, ký HMAC có hạn 14 ngày) hiển thị trang báo cáo tuần siêu gọn trên điện thoại (không cần phụ huynh nhớ mật khẩu): số buổi chuyên cần, kết quả ca Trả bài từ `daily_recitation_logs`, điểm mới nhất chuẩn Thông tư 22, và mã VietQR nếu sắp đến kỳ học phí.
  * Trong CMS & Cổng GV, 1 nút **"Chép tin nhắn Zalo tuần"** tạo sẵn đoạn tin ngắn ấm áp kèm link digest để gửi phụ huynh trong 2 giây.

---

## 4. Schema Migration D1 Chuẩn (`migrations/0006_phase3_growth_and_retention.sql`)

> Lưu ý: SQL dưới đây đã loại bỏ hoàn toàn `--` và `WITH` để tương thích 100% với Cloudflare D1.

```sql
CREATE TABLE IF NOT EXISTS daily_recitation_logs (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  center_class TEXT NOT NULL DEFAULT '',
  session_date TEXT NOT NULL,
  teacher_id TEXT NOT NULL DEFAULT '',
  teacher_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'GOOD',
  tags_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recitation_student_date ON daily_recitation_logs (student_id, session_date DESC);

CREATE INDEX IF NOT EXISTS idx_recitation_class_date ON daily_recitation_logs (center_class, session_date DESC);

CREATE TABLE IF NOT EXISTS lead_attributions (
  lead_id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  diagnostic_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lead_attr_referral ON lead_attributions (referral_code, created_at DESC);
```

---

## 5. Checklist Chuẩn hóa Dữ liệu Live CMS & Đồng bộ Repo (Làm song song)

Những điểm lệch phát hiện khi kiểm tra trực tiếp production `daythemnhantri.com` ngày 16/12/2026:

1. **Đồng bộ thông điệp cấp học (`CAP_1` & STEM):** Hiện `levelVisibility.CAP_1 = false` nên trang chủ chỉ mở Cấp 2 & Cấp 3, nhưng chữ trong `EnrollmentMarqueeBar`, Hero, và JSON-LD `index.html` vẫn nhắc "Tiểu học Lớp 3–5" / "Cấp 1–2–3" / "4 khóa STEM". Cần gắn nội dung Hero/Marquee theo `getPublishedLevelsHeadline(activeLevelVis)` để tự động khớp 100% với cấu hình đang bật.
2. **Chuẩn hóa dữ liệu 19 Giáo viên trong CMS:** Cập nhật đúng số năm kinh nghiệm, bộ môn chính và phòng học cho các hồ sơ giáo viên hiện đang mang giá trị mặc định (`3 năm kinh nghiệm`, `Toán`, `Phòng 1`).
3. **Chuẩn hóa địa chỉ 2 Cơ sở:**
   * Sửa `campuses[1].address` từ `"Nhân Trí 2"` thành `"80B Lê Lợi, P. Long Xuyên, Tỉnh An Giang"`.
   * Sửa chính tả footer từ `"TT Nhan Trí 1"` thành `"TT Nhân Trí 1"`.
4. **Cập nhật `README.md` trên GitHub:** Thay thế `README.md` cũ (26 dòng, còn ghi Cloud Firestore) bằng nội dung `README_DayThemNhanTri.md` chuẩn hóa mới nhất.

---

## 6. Prompt Khởi chạy Trực tiếp cho Google AI Studio

Copy nguyên khối dưới đây gửi kèm file `README_DayThemNhanTri.md` vào Google AI Studio để triển khai từng gói an toàn:

```text
Bạn là Principal Full-Stack Engineer phụ trách nâng cấp Phase 3 cho dự án Trung Tâm Dạy Thêm Học Thêm Nhân Trí (daythemnhantri.com) trên Cloudflare Workers + D1 + KV + R2 + Durable Objects + React 19 + Vite 8 + Tailwind v4.

TUÂN THỦ TUYỆT ĐỐI 6 HARD CONSTRAINTS:
1. Zero-LLM 100% cho mọi luồng công khai & cốt lõi (không gọi Gemini API trong /api/v1/public/*).
2. SQL Cloudflare D1 sạch tuyệt đối: KHÔNG comment `--`, KHÔNG dùng CTE `WITH ... AS (...)`, luôn dùng `.prepare().bind()`.
3. Refactor Gate: KHÔNG nhồi code mới vào worker/index.ts, server.ts, FrontendPortal.tsx, TimetableModule.tsx. Tách module riêng theo đúng cấu trúc trong tài liệu đặc tả Phase 3 rồi chỉ đấu nối tối thiểu.
4. Giữ đồng bộ 1:1 giữa Cloudflare Worker (worker/) và Local Express (server.ts).
5. Không dùng window.alert / window.confirm / window.open; không đưa secret xuống VITE_*; không ghi nhantri_state cho tương tác công khai tần suất cao.
6. Pre-Deploy Gate sau mỗi gói: chạy `npm run lint`, `npm run build` (báo cáo kích thước entry JS chunk), và `npx wrangler deploy --dry-run`.

THỨ TỰ TRIỂN KHAI (thực hiện lần lượt từng gói và báo cáo kết quả kiểm chứng trước khi sang gói kế tiếp):
- Bước 1 (Gói 3A): Tách `ParentPortalView.tsx` và `ClassroomPortalView.tsx` ra khỏi `FrontendPortal.tsx` dưới dạng React.lazy(), lazy-load các khối dưới nếp gấp (`SocialActivityLibrary`, `PublicLibraryPreviewSection`, `FrontendEditorialFeed`, `SoanTraBaiShowcase`), tách `timetableEngine` khỏi entry chunk, bổ sung codeSplitting trong `vite.config.ts`. Mục tiêu: entry chunk <= 350 KB chưa nén.
- Bước 2 (Gói 3B): Tạo `worker/lib/seoEdgeRoutes.ts` triển khai `/robots.txt`, `/sitemap.xml` (từ D1 `articles`) và Edge `HTMLRewriter` inject OG/JSON-LD động cho `/bai-viet/:slug`, cập nhật `wrangler.jsonc` (`run_worker_first`) và mirror sang `server.ts`.
- Bước 3 (Gói 3C): Tạo `migrations/0006_phase3_growth_and_retention.sql`, triển khai `LibraryLeadGateModal.tsx` (Soft Lead-Gate tải đề thi trường Long Xuyên), `DiagnosticQuizSheet.tsx` + `diagnosticQuizBank.ts` (Khám lỗ hổng 5 phút Zero-LLM), `ScheduleMatcherWidget.tsx` (Xếp lịch chống trùng Thể dục), và ghi nhận `referral_code` (`?ref=`) vào `lead_attributions`.
- Bước 4 (Gói 3D): Triển khai `TeacherPocketCheckin.tsx` + `worker/lib/pocketCheckinRoutes.ts` (chấm trả bài 1 chạm ghi bảng `daily_recitation_logs` + phát sự kiện realtime) và `PublicWeeklyDigestView.tsx` + `worker/lib/parentDigestRoutes.ts` (Sổ liên lạc tuần 1-chạm qua token HMAC cho phụ huynh).
```