# Trung Tâm Dạy Thêm Học Thêm Nhân Trí — `daythemnhantri.com`

> **Tài liệu tổng thể kiến trúc & ngữ cảnh dự án (AI-Ready Context Guide)**  
> Hệ thống WebApp & Backend CMS Full-Stack cho **Trung Tâm Dạy Thêm Học Thêm Nhân Trí** (*"Trao tri thức – Gửi yêu thương"* — Long Xuyên, An Giang), triển khai trên **Cloudflare Workers + D1 + KV + R2 + Durable Objects** kết hợp **React 19 + Vite 8 + Tailwind CSS v4 + Firebase Auth (Gmail)**.

---

## 1. Mục tiêu sản phẩm & Phạm vi nghiệp vụ

Hệ thống phục vụ đồng thời **4 nhóm người dùng** trong cùng một ứng dụng SPA + Edge API:

1. **Khách hàng mới (`NEW_CUSTOMER`):**
   - Khám phá 3 cấp học Văn hóa chuẩn Thông tư 29 & GDPT 2018 (Tiểu học, THCS, THPT) + 4 khóa Công nghệ STEM Độc bản (Lập trình, Arduino Robotics, Sáng tạo Video, Tin học ứng dụng).
   - Công cụ **Dự toán học phí 30s** (tính tự động bán trú, đưa rước, ưu đãi đóng 12 tháng, ưu đãi nhiều con).
   - **Phễu đăng ký 2 bước thống nhất (`UnifiedRegistrationSheet`)**: ghi trực tiếp bảng D1 `unified_leads`, cấp mã `DK-XXXXXX`, nhắn Zalo Cô Mẫn 1 chạm và bổ sung lịch kiểm tra đầu vào / lịch trùng tiết Thể dục.
   - Hệ sinh thái **60 bài viết chuyên sâu** (tải nội dung chi tiết lười theo slug từ Edge Cache), thư viện đề thi / bài soạn xem trước, danh bạ giáo viên và hoạt động trung tâm.
2. **Phụ huynh (`PARENT`):**
   - Tra cứu điểm danh, thời khóa biểu, điểm số & học bạ online chuẩn Thông tư 22, lịch sử học phí + mã VietQR, đăng ký lịch học bù ca tối 17h30–19h00, gửi phản hồi và xem Góc Lớp Học.
3. **Giáo viên & Học sinh (`TEACHER_STUDENT`):**
   - Xem lịch dạy/lịch học đồng bộ, điểm danh QR, làm bài kiểm tra trực tuyến (`ExamSmartWorkbench`), tải/chia sẻ đề từ Google Drive, nhận thông báo đổi lịch thời gian thực.
4. **Ban Quản trị & Học vụ (CMS — `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `TEACHER`):**
   - 13 phân hệ quản trị (`overview`, `leads`, `operations`, `teacher-portal`, `system`, `social`, `timetable`, `teachers`, `students`, `scores`, `exams`, `tuition`, `support`), quản lý điểm chuẩn GDPT 2018 / TT22 (nhập lưới, import Excel 2 bước, OCR phiếu điểm), CRUD gói khóa học, quản lý kho media R2, cấu hình giá động & ẩn/hiện cấp học.

---

## 2. Stack công nghệ & Hạ tầng Cloudflare

| Lớp | Công nghệ / Dịch vụ | Ghi chú quan trọng |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `vite-plugin-pwa`, Lucide Icons, Recharts, KaTeX, Mafs, Three.js | Lazy-loading mạnh cho các module CMS, Exam Studio, Firebase Auth, biểu đồ và modal nặng |
| **Production Runtime** | **Cloudflare Workers** (`worker/index.ts`, `wrangler.jsonc`, `name: trungtamdaythemnhantri`) | Phục vụ cả Static Assets (`./dist`) lẫn `/api/*` và `/media/*` (`run_worker_first`) |
| **Local Dev Runtime** | **Express + Vite Middleware** (`server.ts`, chạy qua `npm run dev` trên cổng `3000`) | Mô phỏng đầy đủ API tương thích 1:1 với Worker cho phát triển cục bộ |
| **Database (Edge SQL)** | **Cloudflare D1** (`binding: DB`, `database_name: nhantri-db`) | Kết hợp state snapshot có optimistic lock (`nhantri_state`) + các bảng quan hệ ghi trực tiếp (`unified_leads`, `student_subject_scores`, ...) |
| **Cache & Session** | **Cloudflare KV** (`binding: NHANTRI_KV`) + Edge Cache API (`caches.default`) | Cache bootstrap/articles/media, lưu token phiên và epoch cache tags |
| **Object Storage** | **Cloudflare R2** (`binding: MEDIA_BUCKET`, `bucket_name: nhantri-media`) | Lưu ảnh minh họa 60 bài viết, ảnh minh chứng điểm số, avatar GV/HS, kho media CMS |
| **Realtime** | **Cloudflare Durable Objects** (`binding: REALTIME_HUB`, class `NhanTriRealtimeHub`) | WebSocket/SSE broadcast sự kiện thời gian thực (`NEW_LEAD`, điểm danh, TKB, học phí...) |
| **Auth** | **Firebase Auth (Gmail)** + HMAC Session Token + Phone/Student-Code Portal Auth | Firebase Auth được lazy-import ở client; phiên làm việc lưu trong bộ nhớ (memory token), không lưu `localStorage` |
| **Cron** | Cloudflare Cron Trigger `*/10 * * * *` | Xử lý hàng đợi công việc nền (`jobQueue.ts`) & nhắc lịch tự động |

---

## 3. Kiến trúc thư mục tổng thể

```text
/
├── index.html                      # Entry HTML + SEO meta tags + JSON-LD đồng bộ thương hiệu
├── wrangler.jsonc                  # Cấu hình Cloudflare Worker, D1, KV, R2, DO, AI, Assets, Cron
├── vite.config.ts                  # Cấu hình Vite 8, code splitting, PWA manifest & service worker
├── package.json                    # Scripts dev/build/lint/deploy và dependencies
├── server.ts                       # Local dev Express server + Vite middleware (mirror của Worker)
├── schema.sql                      # Snapshot schema SQL tham chiếu
├── migrations/                     # Cloudflare D1 SQL migrations (thuần SQL, KHÔNG `--`, KHÔNG `WITH`)
│   ├── 0001_master_cms_schema.sql  # Courses, pricing_rules, articles, exam_library, lesson_preps, leads...
│   ├── 0002_scores_module.sql      # school_scores, center_practice_scores, score_audit_logs, alerts
│   ├── 0003_seed_60_articles.sql   # Seed 60 bài viết chuẩn SEO
│   ├── 0004_scores_gradebook_tt22.sql # Hệ thống điểm & học bạ chuẩn Thông tư 22 (GDPT 2018)
│   └── 0005_unified_leads_funnel.sql  # Bảng unified_leads + 3 index cho phễu đăng ký 2 bước
├── worker/                         # Cloudflare Worker (Production Backend)
│   ├── index.ts                    # Entry Worker, router chính, export NhanTriRealtimeHub DO & cron
│   └── lib/
│       ├── storage.ts              # Quản lý nhantri_state (optimistic locking) + ensureD1RelationalSchema
│       ├── d1Repository.ts         # Truy vấn trực tiếp bảng quan hệ D1 (students, scores, timetable...)
│       ├── unifiedLeadsRepository.ts # CRUD trực tiếp bảng D1 unified_leads (dedup 10p, verify 4 số cuối)
│       ├── unifiedLeadsRoutes.ts   # Endpoints /api/v1/public/register-unified* & /api/v1/leads*
│       ├── edgeRoutes.ts           # Edge APIs phụ trợ (health, cache purge, jobs, search, PDF...)
│       ├── edgeCache.ts            # Edge Cache tagging & invalidation epoch
│       ├── r2Media.ts              # Upload/list/delete & ký URL ảnh trên R2
│       ├── realtimeHub.ts          # Durable Object NhanTriRealtimeHub + publishRealtimeEvent
│       ├── security.ts             # Rate limiter, HMAC session verification, RBAC helpers
│       ├── turnstile.ts            # Xác thực Cloudflare Turnstile chống spam form công khai
│       ├── emailService.ts         # Tạo & gửi email thông báo trung tâm
│       ├── jobQueue.ts             # Hàng đợi tác vụ nền (cron)
│       ├── pdfGenerator.ts         # Kết xuất báo cáo/phiếu A4 HTML chuẩn in
│       ├── edgeAi.ts               # Search & phân tích hỗ trợ phía edge
│       └── types.ts                # Kiểu WorkerEnv, RealtimeBroadcastEvent, EdgeJobType
├── server/                         # Module hỗ trợ Local Express (dev mode)
│   ├── db.ts                       # Lưu/đọc state cục bộ + media cục bộ
│   ├── seedData.ts                 # Dữ liệu khởi tạo trung tâm, 60 bài viết, khóa học, GV, TKB mẫu
│   ├── unifiedLeadsStore.ts        # Lưu tách biệt data/unified-leads.json (không đổi nhantri_state.version)
│   ├── auth.ts                     # Xác thực & phân quyền cục bộ
│   ├── gemini.ts / schoolReportVision.ts # Tích hợp vision/OCR khi được gọi có kiểm soát
│   └── schemaSql.ts                # Định nghĩa SQL khởi tạo cục bộ
├── src/
│   ├── main.tsx & App.tsx          # Root SPA, điều phối FrontendPortal, CMS Shell & Exam Studio
│   ├── types.ts                    # Toàn bộ TypeScript domain types dùng chung Client/Server/Worker
│   ├── components/                 # 100+ React components chia theo phân hệ
│   │   ├── FrontendPortal.tsx      # Cổng công khai + Cổng Phụ huynh + Cổng GV/HS
│   │   ├── UnifiedRegistrationSheet.tsx # Phễu đăng ký 2 bước (Bottom Sheet mobile / Modal desktop)
│   │   ├── HeroIntroCarousel.tsx, CoursePackagesShowcase.tsx, OnboardingStepsInfographic.tsx
│   │   ├── FacultyDirectoryShowcase.tsx, PublicLibraryPreviewSection.tsx, SoanTraBaiShowcase.tsx
│   │   ├── FrontendPromoLayer.tsx, SocialActivityLibrary.tsx, CommunitySocialFeed.tsx
│   │   ├── CmsNavigationShell.tsx, CmsOverview.tsx, LeadsManagementModule.tsx
│   │   ├── StudentsAttendanceModule.tsx, TeachersDirectoryModule.tsx, TimetableModule.tsx
│   │   ├── ScoresAiModule.tsx, SchoolScoresBackendHub.tsx, Gdpt2018ScorebookPanel.tsx, SchoolGradebookAppView.tsx
│   │   ├── TuitionSupportModule.tsx, ExamLibraryModule.tsx, OperationsHubModule.tsx
│   │   ├── CoursePackagesCrudManager.tsx, DynamicPricingConfigPanel.tsx, R2MediaVaultPanel.tsx
│   │   └── SocialNotificationCms.tsx, SystemConfigCms.tsx, CloudflareInfraControlPanel.tsx
│   ├── examStudio/                 # Phân hệ tạo/soạn/chấm đề thi độc lập (lazy-loaded)
│   ├── lib/                        # 60+ pure engines & API client
│   │   ├── api.ts                  # Typed fetch client, auto silent-refresh token, lazy article cache
│   │   ├── deterministicCore.ts    # Bộ máy Zero-LLM (tư vấn 24/7, parse CSV/điểm/TKB xác định)
│   │   ├── gdpt2018ScoreEngine.ts & gdptD1Repository.ts # Tính ĐTBm, học lực chuẩn Thông tư 22
│   │   ├── tuitionCalculator.ts & vietqr.ts # Tính học phí + tạo VietQR chuẩn chuyển khoản
│   │   ├── timetableEngine.ts & unifiedSyncEngine.ts # Xếp lịch, phát hiện trùng tiết Thể dục, xuất .ics
│   │   ├── masterArticlesCatalog.ts # Danh mục 60 bài viết chuyên sâu + mapping ảnh R2
│   │   ├── gradeLevelConfig.ts, dynamicTokensEngine.ts, upgradeWorkflowEngine.ts
│   │   ├── smartCodeAndQr.ts, firebase.ts, firestoreStore.ts, realtimeClient.ts
│   │   └── securityGuards.ts, identityPolicy.ts, workspaceIntegrity.ts
│   └── hooks/ & utils/             # Custom hooks & tiện ích dùng chung
├── scripts/
│   └── push-to-cloudflare.mjs      # Đồng bộ / xuất dữ liệu sang Cloudflare D1
├── docs/                           # Tài liệu thiết kế & hướng dẫn vận hành bổ sung
└── public/                         # Static assets, manifest, ảnh tĩnh
```

---

## 4. Mô hình Dữ liệu & Lưu trữ (Hybrid D1 Architecture)

Dự án áp dụng mô hình **Hybrid D1**:

1. **Bảng cấu hình tổng có Optimistic Locking (`nhantri_state`)**:
   - Lưu cấu hình trung tâm (`siteConfig`, `pricingRules`, `levelVisibility`, `promoBanners`, `heroSlides`, `courses`...) kèm cột `version` chống ghi đè xung đột (`409 Conflict`).
   - **Nguyên tắc bắt buộc:** Tuyệt đối KHÔNG ghi đè `nhantri_state` cho các tương tác công khai tần suất cao (như đăng ký tư vấn / học thử).
2. **Các bảng quan hệ D1 ghi trực tiếp (High-frequency & Relational Data)**:
   - **Phễu tuyển sinh (Phase 2):** `unified_leads` (index theo `(status, created_at DESC)`, `(phone_digits, created_at DESC)`, `(tracking_code)`). Hỗ trợ chống trùng trong 10 phút theo `phone_digits + grade`, cập nhật Bước 2 bằng `tracking_code + phoneLast4`, và chuyển đổi 1 chạm thành học sinh chính thức (`converted_student_id`).
   - **Điểm số & Học bạ Thông tư 22:** `score_subjects`, `student_enrollments`, `student_subject_scores`, `student_term_summaries`, `score_import_batches`, `school_scores`, `center_practice_scores`, `score_audit_logs`, `intervention_alerts`.
   - **Nội dung & Vận hành:** `courses`, `pricing_rules`, `articles`, `exam_library`, `lesson_preps`, `makeup_requests`, `classroom_posts`, `teachers`, `students`, `timetable_slots`, `attendance_records`, `tuition_records`, `feedback_tickets`, `media_assets`, `center_classes`.

---

## 5. Nhóm API Chính (`/api/*`)

### 5.1. Public & Edge-Cached Routes (Khách vãng lai — Zero-LLM)
- `GET /api/v1/bootstrap`: Payload khởi tạo trang chủ **siêu nhẹ (`< 45 KB` chưa nén)** — chỉ trả tóm tắt bài viết (không gồm HTML dài), bỏ email tác giả, không lộ dữ liệu nội bộ.
- `GET /api/articles?summary=1` & `GET /api/articles/:slug`: Danh sách tóm tắt và chi tiết bài viết có `Cache-Control`, `ETag` và Edge Cache.
- `POST /api/v1/public/register-unified`: Bước 1 phễu đăng ký 2 bước (rate-limit `8 req/phút/IP`, Turnstile nếu có, dedup 10 phút, ghi trực tiếp D1 `unified_leads`, broadcast realtime `NEW_LEAD`, không đổi `nhantri_state.version`).
- `PATCH /api/v1/public/register-unified/:trackingCode`: Bước 2 bổ sung trường học, khung giờ test đầu vào (`preferredTestSlot`), ghi chú trùng tiết Thể dục (`peConflictNote`); bắt buộc khớp 4 số cuối SĐT (`phoneLast4`).
- `POST /api/v1/public/advisor`: Trả lời tư vấn lịch học/học phí/bù Thể dục bằng `deterministicCore.ts` (Zero-LLM).
- `GET /media/*`: Proxy đọc ảnh từ R2 (`MEDIA_BUCKET`) cùng tên miền có kiểm tra Regex đường dẫn & Edge Cache.

### 5.2. Auth & Portal Routes
- `POST /api/v1/auth/firebase`, `POST /api/v1/auth/parent-phone`, `POST /api/v1/auth/student-login`, `POST /api/v1/auth/passcode`, `POST /api/v1/auth/logout`: Đăng nhập đa vai trò & cấp HMAC Bearer token.
- `GET /api/v1/workspace`: Tải dữ liệu làm việc theo phạm vi quyền (`SUPER_ADMIN`/`ADMIN`/`MANAGER`/`TEACHER`/`PARENT`/`STUDENT`); tự động hợp nhất `unified_leads` từ D1 với dữ liệu cũ.
- `POST /api/v1/makeup-requests` & `PATCH /api/v1/makeup-requests/:id`: Đăng ký & điều phối lịch học bù ca tối 17h30–19h00.

### 5.3. CMS & Management Routes (Yêu cầu RBAC phía server)
- `GET /api/v1/leads` & `PATCH /api/v1/leads/:id` (`MANAGER+`): Quản lý phễu Leads, cập nhật trạng thái (`NEW`, `CONTACTED`/`CALLED_ZALO`, `TEST_SCHEDULED`/`TEST_BOOKED`, `ENROLLED`, `ARCHIVED`), hỗ trợ `convertToStudent: true` để tạo học sinh chính thức.
- `POST /api/admin/scores/grid-save`, `POST /api/admin/scores/import-excel`, `POST /api/scores/entry`, `PATCH /api/admin/scores/:id/verify`, `GET /api/v1/gdpt-gradebook`: Hệ thống quản lý điểm & học bạ chuẩn Thông tư 22.
- `POST /api/v1/media/upload`, `GET /api/v1/media/list`, `DELETE /api/v1/media/:year/:month/:fileName`: Quản lý kho ảnh R2.
- CRUD đầy đủ cho `courses`, `teachers`, `students`, `timetable`, `attendance`, `tuition`, `exams`, `articles`, `promoBanners`, `siteConfig`, `pricingRules`, `levelVisibility`.

---

## 6. Phân quyền (RBAC) & Bảo mật

| Vai trò | Phạm vi truy cập |
| :--- | :--- |
| `SUPER_ADMIN` | Toàn quyền hệ thống, cấu hình Cloudflare/DB, phân quyền Gmail (`duyweb5@gmail.com`) |
| `ADMIN` | Toàn quyền vận hành học vụ, CMS, tài chính, tuyển sinh (`lethituman2021@gmail.com`) |
| `MANAGER` | Quản lý Leads, học sinh, lịch học, điểm danh, học bù |
| `TEACHER` | Cổng giáo viên, điểm danh, nhập điểm lớp phụ trách, học liệu |
| `PARENT` | Chỉ xem dữ liệu con em đã liên kết (SĐT / Mã HS), học bạ, học phí VietQR |
| `STUDENT` | Chỉ xem lịch học, điểm số, đề thi của chính mình |

**Nguyên tắc bảo mật cốt lõi:**
- Mọi khóa bí mật (`SESSION_SECRET`, `ADMIN_PASSCODE`, `BANK_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `GEMINI_API_KEY`) chỉ nằm ở biến môi trường server/Worker, **tuyệt đối không đưa xuống `VITE_*`**.
- Mọi câu lệnh D1 dùng `env.DB.prepare(sql).bind(...params)` (không nối chuỗi SQL).
- Không dùng `window.alert`, `window.confirm`, `window.open` trong UI (dùng modal nội tuyến và thẻ `<a target="_blank" rel="noopener noreferrer">`).

---

## 7. Tiến độ các Phase đã hoàn thành

- **Nền tảng Master CMS + 60 Bài viết + Kho ảnh R2 + CRUD 7 Gói khóa học (3 Văn hóa + 4 STEM):** Đã hoàn tất.
- **Nâng cấp Hệ thống Điểm & Học bạ Online chuẩn Thông tư 22 (GDPT 2018):** Đã hoàn tất (schema D1 `0004`, engine tính ĐTBm/học lực, lưới nhập điểm, import Excel 2 bước, xác minh minh chứng).
- **Phase 1 — Quick Wins, Bootstrap `< 45 KB` & Edge Performance:** Đã hoàn tất (tách tải chi tiết bài viết `/api/articles/:slug` có Edge Cache, lazy-load `firebase/auth` & các phân hệ cổng, chuẩn hóa nhãn phòng học, đồng bộ SEO/JSON-LD).
- **Phase 2 — Hợp nhất Phễu Đăng ký 2 Bước, Ghi D1 Trực tiếp & Tối ưu UX/CRO:** Đã hoàn tất (`0005_unified_leads_funnel.sql`, `UnifiedRegistrationSheet.tsx`, gộp 3 tab nội dung trang chủ, hiển thị 6 GV mặc định, thanh đáy di động tối ưu chuyển đổi cho khách mới, CMS Leads có nút chuyển thành HS chính thức).

---

## 8. Quy ước kỹ thuật bắt buộc cho AI / Developer đóng góp sau này

1. **Zero-LLM cho luồng cốt lõi:** Mọi luồng công khai, phễu tuyển sinh, tính học phí, tính điểm Thông tư 22, tra cứu và tư vấn mặc định chạy 100% logic TypeScript xác định; không tự ý thêm lời gọi LLM vào route công khai.
2. **Cloudflare D1 SQL thuần sạch 100%:**
   - **KHÔNG** viết comment `--` trong file `.sql` migration hoặc chuỗi SQL thực thi trên D1.
   - **KHÔNG** dùng CTE (`WITH ... AS (...)`); viết trực tiếp `SELECT / INSERT / UPDATE / DELETE`.
3. **Chống phình mã nguồn (Refactor Gate):** Không dồn tính năng mới vào các file lớn cũ (`FrontendPortal.tsx`, `worker/index.ts`, `server.ts`). Tách domain thành module riêng (`worker/lib/<domain>Repository.ts`, `worker/lib/<domain>Routes.ts`, `src/components/<Feature>.tsx`) rồi kết nối bằng số dòng tối thiểu.
4. **Giữ đồng bộ 2 runtime:** Khi thêm route backend mới trong `worker/lib/*` + `worker/index.ts`, luôn bổ sung route tương ứng trong `server.ts` để môi trường local `npm run dev` khớp hành vi với Cloudflare Workers.
5. **Cổng kiểm soát trước khi deploy (Pre-Deploy Gate):**
   - `npm run lint` (`tsc --noEmit`) sạch lỗi.
   - `npm run build` sạch lỗi.
   - `npx wrangler deploy --dry-run` đóng gói Worker thành công.
   - Chạy migration D1 mới (`npx wrangler d1 migrations apply nhantri-db --remote`) trước khi đẩy code lên production.

---

## 9. Chạy cục bộ & Deploy lên Cloudflare Workers

### Chạy cục bộ (Local Development)
```bash
npm install
npm run dev
```
Ứng dụng chạy tại `http://localhost:3000`.

### Các lệnh kiểm tra & đồng bộ
```bash
npm run lint                                         # Kiểm tra TypeScript (tsc --noEmit)
npm run build                                        # Build Vite production bundle vào ./dist
npx wrangler d1 migrations apply nhantri-db --remote # Áp dụng migration SQL lên D1 production
npx wrangler deploy --dry-run                        # Kiểm tra đóng gói Cloudflare Worker
npm run deploy                                       # Build + deploy lên Cloudflare Workers
```

### Biến môi trường & Secrets (Cloudflare Workers → Settings → Variables and Secrets)
- `SESSION_SECRET`: Chuỗi ngẫu nhiên >= 32 ký tự để ký HMAC session token.
- `ADMIN_PASSCODE` *(tùy chọn)*: Mã quản trị dự phòng cho CMS.
- `BANK_WEBHOOK_SECRET` *(tùy chọn)*: Khóa xác thực webhook chuyển khoản ngân hàng (SePay/Casso/VietQR).
- `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` *(tùy chọn)*: Bảo vệ chống spam cho form đăng ký công khai.
- `GEMINI_API_KEY` *(chỉ dùng cho tính năng OCR/Vision có kiểm soát trong CMS)*.

### Deploy tự động từ GitHub lên Cloudflare Workers (`trungtamdaythemnhantri`)
1. Đẩy mã nguồn lên GitHub.
2. Vào **Cloudflare Dashboard → Workers & Pages → `trungtamdaythemnhantri` → Settings → Build → Build configuration**:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
3. Thêm các Encrypted Secrets cần thiết ở mục **Variables and Secrets** và chạy `npx wrangler d1 migrations apply nhantri-db --remote` khi có file mới trong `migrations/`.
4. Gắn Custom Domain **`daythemnhantri.com`** và đảm bảo domain này có trong **Firebase Console → Authentication → Settings → Authorized domains**.
