# Trung Tâm Dạy Thêm Học Thêm Nhân Trí — `daythemnhantri.com`

> **AI-Ready Architecture & Engineering Context Guide**  
> Tài liệu ngữ cảnh kỹ thuật toàn diện để AI Architect / Kỹ sư đọc nhanh là hiểu sâu kiến trúc, luồng dữ liệu, quy ước bất biến, toàn bộ 13 migration D1 và hướng nâng cấp an toàn cho dự án **Trung Tâm Dạy Thêm Học Thêm Nhân Trí** (*"Trao tri thức – Gửi yêu thương"* — Long Xuyên, An Giang).

---

## 1. Tổng quan sản phẩm & 4 Cổng người dùng

Hệ thống là một **Full-Stack Edge WebApp + Master CMS** vận hành trên **Cloudflare Workers + D1 + KV + R2 + Durable Objects** với **React 19 + Vite 8 + Tailwind CSS v4 + Firebase Auth (Gmail)**, phục vụ 4 nhóm người dùng trong cùng một mã nguồn:

1. **Khách hàng mới (`NEW_CUSTOMER`):**
   - Khám phá 3 cấp học Văn hóa (Thông tư 29 & GDPT 2018) + 4 khóa STEM Độc bản, dự toán học phí 30s (`tuitionCalculator.ts`), trắc nghiệm chẩn đoán nhanh (`diagnosticQuizBank.ts`).
   - **Phễu đăng ký 2 bước thống nhất (`UnifiedRegistrationSheet`)**: ghi trực tiếp bảng D1 `unified_leads`, cấp mã `DK-XXXXXX`, chống gửi trùng 10 phút, mở Zalo 1 chạm và bổ sung lịch kiểm tra đầu vào / trùng tiết Thể dục.
   - **Hệ sinh thái 60 bài viết SEO + Dynamic Article Embeds V2**: tải nội dung chi tiết lười theo slug, hỗ trợ 7 thẻ nhúng dữ liệu sống `[[embed:...]]`, Lite YouTube Facade và SSR/Edge SEO cho `/bai-viet/:slug`, `/khoa-hoc`, `/sitemap.xml`, `/robots.txt`.
   - **Kho Đề Thi & Thực hành**: đề thi chuẩn Quốc gia, **Kho Thực Hành & Bài Kiểm Thử cá nhân hóa Nhân Trí**, và **Kho Đề CBT `thuvientks`**.
2. **Phụ huynh (`PARENT`):**
   - Tra cứu điểm danh, thời khóa biểu, học bạ chuẩn Thông tư 22, học phí + VietQR tự đối soát, đăng ký học bù ca tối 17h30–19h00, xem **Weekly Parent Digest** (link bảo mật không cần mật khẩu), tự in **Nhãn tập A4 có QR**.
3. **Giáo viên & Học sinh (`TEACHER_STUDENT`):**
   - **Teacher Pocket Check-in**: điểm danh + ghi nhận trả bài + gắn chip điểm sáng 2 giây (`BRIGHT:*`) phục vụ Radar Học Tập.
   - **Học sinh**: TKB cá nhân, Đấu trường Tự Luyện (`StudentPracticeArena`), **Kho Thực Hành & Bài Kiểm Thử theo lớp (`NhanTriStudentExamHub`)**, phòng thi CBT (`TksCbtRoomModal`), bảng nháp thông minh (`ExamSmartWorkbench`), tự in nhãn tập & thẻ học sinh.
4. **Ban Quản trị & Học vụ (CMS — `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `TEACHER`):**
   - 13 phân hệ CMS (`overview`, `leads`, `operations`, `teacher-portal`, `system`, `social`, `timetable`, `teachers`, `students`, `scores`, `exams`, `tuition`, `support`).
   - **6 Phát minh nghiệp vụ độc bản Nhân Trí** đã triển khai đầy đủ:
     1. **Thước Đôi Nhân Trí (`LearningRadarDashboard`)**: chấm 4 trụ cột deterministic `35/30/20/15`, bản đồ 4 góc phần tư, SLA can thiệp 48h, 9 huy hiệu giấy khen A4 & kho học liệu bổ túc.
     2. **Nhắc nhở SLA 48h & Tự động hóa Chăm sóc** (Cron + Digest + Bank Webhook).
     3. **Soạn – Trả bài 2 lớp & Pocket Check-in**.
     4. **Zalo Progress Card Studio**: xuất ảnh PNG `1080x1350` Canvas 2D 4 theme kèm QR digest & lời nhắn Zalo 1 chạm.
     5. **Smart Notebook & Book Label Studio Pro**: in hàng loạt nhãn tập/sách A4 có mã QR học sinh, căn lề decal `±8mm`, 3 phông chữ & cổng phụ huynh tự in.
     6. **Bộ Hồ Sơ Nhập Học 1 Chạm (`StudentOnboardingKitModal`)**: ghép 4 phần A4 trong 1 (Thư chào mừng + VietQR, Thẻ HS QR CR80 + thẻ dán bàn, TKB cá nhân, trọn bộ nhãn tập).

---

## 2. Hạ tầng Dual-Runtime & Bindings (`wrangler.jsonc`)

Dự án bắt buộc vận hành **đồng bộ 1:1 giữa 2 runtime**:

| Lớp | Production (Cloudflare Edge) | Local Dev (AI Studio / Node) |
| :--- | :--- | :--- |
| **Entrypoint** | `worker/index.ts` (`trungtamdaythemnhantri`) | `server.ts` (`npm run dev`, cổng `3000`) |
| **Database** | **Cloudflare D1** (`DB` → `nhantri-db`) | JSON stores cục bộ trong `data/` (`server/db.ts` + các store riêng) |
| **Cache / KV** | **Cloudflare KV** (`NHANTRI_KV`) + `caches.default` | In-memory cache & header tương thích |
| **Media Storage** | **Cloudflare R2** (`MEDIA_BUCKET` → `nhantri-media`) | Local disk media fallback |
| **Realtime** | **Durable Object** (`REALTIME_HUB` → `NhanTriRealtimeHub`) | Event bus cục bộ |
| **Static + Edge SEO** | `ASSETS` (`./dist`) với `run_worker_first` cho `/api/*`, `/media/*`, `/sitemap.xml`, `/robots.txt`, `/bai-viet/*`, `/khoa-hoc*` | Express + `vite.middlewares` + `seoExpressRoutes.ts` |
| **Cron** | `*/10 * * * *` (`jobQueue.ts` + `processScheduledSocialPosts`) | Trigger thủ công qua API |
| **Frontend Bundle** | React 19 + Vite 8 + Tailwind v4 + PWA (`dist/sw.js`) | `index-*.js` giữ ổn định ~`345 kB` (`86 kB` gzip) nhờ `React.lazy` triệt để |

---

## 3. Kiến trúc thư mục chi tiết

```text
/
├── index.html                        # Meta SEO, JSON-LD đồng bộ thương hiệu
├── wrangler.jsonc                    # Bindings D1, KV, R2, DO, AI, ASSETS, Cron
├── vite.config.ts                    # Vite 8 code-splitting + vite-plugin-pwa
├── package.json                      # Scripts dev/build/lint/deploy + ETL scripts
├── server.ts                         # Express Dev Server (LEGACY LARGE — chỉ thêm wiring tối thiểu)
├── migrations/                       # 13 Cloudflare D1 SQL migrations (0 `--`, 0 `WITH`)
│   ├── 0001_master_cms_schema.sql
│   ├── 0002_scores_module.sql
│   ├── 0003_seed_60_articles.sql
│   ├── 0004_scores_gradebook_tt22.sql
│   ├── 0005_unified_leads_funnel.sql
│   ├── 0006_phase3_growth_and_retention.sql
│   ├── 0007_phase4_automation_and_practice.sql
│   ├── 0008_social_publishing_studio.sql
│   ├── 0009_notebook_label_presets.sql
│   ├── 0010_notebook_label_pro_options.sql
│   ├── 0011_progress_card_dispatches.sql
│   ├── 0012_learning_radar_rewards_remedial.sql
│   └── 0013_nhantri_personalized_exams.sql
├── worker/
│   ├── index.ts                      # Worker router chính (LEGACY LARGE — chỉ thêm wiring tối thiểu)
│   └── lib/                          # Modular domain routes & engines (<= 500 dòng/controller, <= 400 dòng/core)
│       ├── storage.ts, d1Repository.ts, security.ts, edgeCache.ts, r2Media.ts, realtimeHub.ts
│       ├── edgeRoutes.ts, seoEdgeRoutes.ts, turnstile.ts, emailService.ts, jobQueue.ts, pdfGenerator.ts
│       ├── unifiedLeadsRepository.ts, unifiedLeadsRoutes.ts, leadsAnalyticsRoutes.ts
│       ├── pocketCheckinRoutes.ts, parentDigestRoutes.ts, tuitionWebhookRoutes.ts, practiceArenaRoutes.ts
│       ├── socialPublisherCore.ts, socialPublisherRoutes.ts
│       ├── notebookLabelCore.ts, notebookLabelRoutes.ts
│       ├── progressCardRoutes.ts
│       ├── learningRadarStore.ts, learningRadarRoutes.ts
│       └── nhantriExamCore.ts, nhantriExamGrader.ts, nhantriExamStarters.ts, nhantriExamRoutes.ts
├── server/                           # Express 1:1 mirror cho mọi module mới của worker/lib/
│   ├── db.ts, auth.ts, seedData.ts, schemaSql.ts, unifiedLeadsStore.ts, seoExpressRoutes.ts
│   ├── phase3RetentionRoutes.ts, phase4Routes.ts, socialPublisherExpressRoutes.ts
│   ├── notebookLabelExpressRoutes.ts, progressCardExpressRoutes.ts, learningRadarExpressRoutes.ts
│   ├── nhantriExamExpressRoutes.ts
│   └── gemini.ts, schoolReportVision.ts (lazy-import @google/genai, chỉ dùng trong CMS có kiểm soát)
├── scripts/
│   ├── push-to-cloudflare.mjs        # Đồng bộ / dry-run SQL đẩy dữ liệu lên D1
│   ├── sync-thuvien-to-nhantri.mjs   # Chuẩn hóa export thuvientks -> nhantri.exams.v1 JSON
│   └── pull-tks-to-nhantri.mjs       # ETL thuvientks -> nhantri_exams_ready.json + seed_nhantri_exams.sql
└── src/
    ├── types.ts                      # Shared domain types cho Client + Worker + Server
    ├── services/                     # External & domain API clients
    │   ├── tksExamNormalizer.ts      # Chuẩn hóa đề thuvientks, R2 URL allowlist, BGD 2025 sections
    │   ├── tksLibraryClient.ts       # Client gọi API công khai thuvientks (cache 20p + stale fallback)
    │   └── nhantriExamApi.ts         # Client gọi /api/nhantri/* (Teacher Curator + Student Practice/Test)
    ├── lib/                          # 80 pure deterministic engines (Zero-LLM)
    │   ├── api.ts                    # Typed client + silent token refresh + lazy article cache
    │   ├── deterministicCore.ts      # Tư vấn 24/7, parse CSV/điểm/TKB xác định
    │   ├── gdpt2018ScoreEngine.ts, tuitionCalculator.ts, vietqr.ts, timetableEngine.ts
    │   ├── learningRadarEngine.ts, learningRadarCatalog.ts, certificatePrintBuilder.ts
    │   ├── notebookLabelEngine.ts, notebookLabelTemplatesCss.ts, onboardingKitBuilder.ts
    │   ├── progressCardRenderer.ts, progressCardFormatter.ts, socialCardRenderer.ts
    │   ├── articleEmbedParser.ts, nhantriInnovationsCatalog.ts, masterArticlesCatalog.ts
    │   └── smartCodeAndQr.ts, firebase.ts, realtimeClient.ts, securityGuards.ts
    ├── examStudio/                   # Trình soạn đề thi độc lập (KaTeX + Mafs + Three.js, lazy-loaded)
    └── components/
        ├── FrontendPortal.tsx        # SPA cổng công khai / PH / GV-HS (LEGACY LARGE — tách con khi mở rộng)
        ├── portal/                   # ClassroomPortalView, ClassroomTimetableAndExamPanels, PortalNotebookLabelModal
        ├── PublicLibraryPreviewSection.tsx, ExamLibraryModule.tsx
        ├── TksExamBankPanel.tsx, TksCbtRoomModal.tsx, TksAiSolutionsModal.tsx
        ├── NhanTriExamCuratorPanel.tsx, NhanTriExamCuratorCard.tsx
        ├── NhanTriStudentExamHub.tsx, NhanTriExamRunnerModal.tsx
        ├── LearningRadarDashboard.tsx, NotebookLabelStudioTab.tsx, ZaloProgressCardStudio.tsx
        ├── StudentOnboardingKitModal.tsx, ArticleDynamicEmbedRenderer.tsx, ArticleEmbedToolbar.tsx
        └── ... (các phân hệ CMS khác)
```

---

## 4. Mô hình dữ liệu Hybrid D1 & Danh mục 13 Migration

Hệ thống dùng mô hình **Hybrid D1**:
- **`nhantri_state` (JSON snapshot có cột `version` optimistic locking)**: chỉ dùng cho cấu hình tổng ít thay đổi (`siteConfig`, `pricingRules`, `levelVisibility`, `courses`, `promoBanners`, `heroSlides`). **Tuyệt đối không ghi đè `nhantri_state`** cho dữ liệu tương tác công khai hay dữ liệu phát sinh tần suất cao.
- **Các bảng quan hệ D1 ghi trực tiếp** (kèm `CREATE TABLE IF NOT EXISTS` auto-ensure trong từng Worker route mới để tránh crash nếu chưa chạy CLI migration):

| Migration | Phạm vi bảng / nâng cấp |
| :--- | :--- |
| `0001_master_cms_schema.sql` | Bảng cốt lõi CMS: `courses`, `pricing_rules`, `articles`, `exam_library`, `lesson_preps`, `teachers`, `students`, `timetable_slots`, `attendance_records`, `tuition_records`, `media_assets`... |
| `0002_scores_module.sql` | `school_scores`, `center_practice_scores`, `score_audit_logs`, `intervention_alerts` |
| `0003_seed_60_articles.sql` | Seed 60 bài viết chuyên sâu SEO |
| `0004_scores_gradebook_tt22.sql` | Học bạ & điểm số chuẩn Thông tư 22 (GDPT 2018): `score_subjects`, `student_enrollments`, `student_subject_scores`, `student_term_summaries`, `score_import_batches` |
| `0005_unified_leads_funnel.sql` | `unified_leads` + 3 index phục vụ phễu đăng ký 2 bước, dedup 10 phút & chuyển đổi thành học sinh |
| `0006_phase3_growth_and_retention.sql` | `daily_recitation_logs` (Pocket Check-in + `tags_json`), `parent_digest_tokens`, referral & retention |
| `0007_phase4_automation_and_practice.sql` | `bank_webhook_transactions` (đối soát VietQR/SePay/Casso), `practice_attempts` (Đấu trường Tự Luyện), care logs |
| `0008_social_publishing_studio.sql` | `social_posts`, `social_personas` (xuất bản Facebook/Zalo OA & Organic 1 chạm) |
| `0009_notebook_label_presets.sql` | `notebook_label_presets`, `notebook_label_settings` (Nhãn tập A4) |
| `0010_notebook_label_pro_options.sql` | Bổ sung `default_font_style`, `show_qr_badge`, `offset_x_mm`, `offset_y_mm` (căn lề decal ±8mm) |
| `0011_progress_card_dispatches.sql` | `progress_card_dispatches` (lịch sử gửi Thẻ Ảnh Zalo 1080×1350) |
| `0012_learning_radar_rewards_remedial.sql` | `learning_interventions`, `learning_awards`, `remedial_packs` (Thước Đôi Nhân Trí, SLA 48h, 9 Huy hiệu) |
| `0013_nhantri_personalized_exams.sql` | `nhantri_exams`, `nhantri_exam_attempts` (Kho Đề Cá Nhân Hóa tách biệt Thực hành `practice` & Kiểm thử `test`) |

---

## 5. Bản đồ API theo Domain (`/api/*`)

### 5.1. Công khai, Edge SEO & Bootstrap (Zero-LLM)
- `GET /api/v1/bootstrap`: Payload khởi tạo trang chủ `< 50 KB` chưa nén (bài viết trả dạng `summary`, không kèm HTML dài).
- `GET /api/articles?summary=1` & `GET /api/articles/:slug`: Tải bài viết chi tiết qua Edge Cache + `ETag`.
- `GET /bai-viet/:slug`, `GET /khoa-hoc`, `GET /sitemap.xml`, `GET /robots.txt`: Render HTML SEO trên Edge (`seoEdgeRoutes.ts`), tự giải mã thẻ `[[embed:...]]` thành semantic HTML.
- `GET /media/*` & `GET /api/v1/media/signed/*`: Proxy đọc ảnh R2 cùng tên miền có kiểm tra Regex đường dẫn & Edge Cache.
- `POST /api/v1/public/register-unified` & `PATCH /api/v1/public/register-unified/:trackingCode`: Phễu đăng ký 2 bước (rate-limit theo IP, Turnstile, khớp 4 số cuối SĐT).
- `POST /api/v1/public/advisor`: Tư vấn học phí/lịch học thuần `deterministicCore.ts`.

### 5.2. Vận hành, Chăm sóc & Tự động hóa (Phase 3–10)
- **Leads & Analytics**: `GET/PATCH /api/v1/leads`, `GET /api/v1/leads/analytics`.
- **Pocket Check-in & Digest**: `GET/POST /api/v1/pocket-checkin`, `POST /api/v1/digest/issue`, `GET /api/v1/public/digest/:token`.
- **Học phí & Webhook Ngân hàng**: `POST /api/v1/webhooks/bank-transfer`, `GET /api/v1/tuition/bank-transactions`.
- **Social Publisher**: `GET/POST/PATCH/DELETE /api/v1/social-publisher/*` (`posts`, `personas`, `status`).
- **Notebook Labels Pro**: `GET/POST/PATCH/DELETE /api/v1/notebook-labels/presets`, `PUT /api/v1/notebook-labels/settings`.
- **Zalo Progress Cards**: `GET /api/v1/progress-cards/summary`, `GET/POST /api/v1/progress-cards/dispatches`.
- **Learning Radar (Thước Đôi Nhân Trí)**: `GET /api/v1/learning-radar/overview`, `GET/POST/PATCH /api/v1/learning-radar/interventions`, `GET/POST /api/v1/learning-radar/awards`, `GET/POST/PATCH /api/v1/learning-radar/remedial-packs`, `GET /api/v1/learning-radar/summary-badges`.

### 5.3. Kho Đề Thi Cá Nhân Hóa & Tích hợp `thuvientks`
- **Nguồn ngoài `thuvientks`** (`https://thuvientks.quocduy240.workers.dev`):
  - Client `src/services/tksLibraryClient.ts` đọc trực tiếp `/api/health`, `/api/cf/library/stats`, `/api/cf/library/exams`, `/api/cf/ai-library/exam/:id`, `/api/cf/library/track-attempt` (cache `localStorage` 20 phút + stale fallback), nhúng phòng thi CBT qua `<iframe src="https://thuvientks.quocduy240.workers.dev/?exam=<accessCode>" allow="fullscreen; clipboard-write" />`.
  - Mọi ảnh tương đối `/api/files/*`, `/api/cf/media/*` được nối prefix tuyệt đối của `thuvientks` (không tải/lưu Base64).
- **Kho Đề Cá Nhân Hóa lưu tại D1 Nhân Trí (`/api/nhantri/*`)**:
  - `GET /api/nhantri/exams` (`TEACHER+`): Lọc đề theo `visibility` (`draft|published|archived`), `usage_mode` (`practice|test`), `grade`, `subject`, `q`.
  - `PATCH /api/nhantri/exams/:id` (`TEACHER+`): Cá nhân hóa `custom_title`, `usage_mode`, `visibility`, `assigned_classes_json`, `teacher_note`, `show_ai_solution`, `duration_minutes`.
  - `POST /api/nhantri/exams/sync-tks` (`TEACHER+`): Kéo đề mới từ `thuvientks` `/api/cf/library/export` hoặc nạp trực tiếp batch JSON (chống trùng theo `content_hash`).
  - `GET /api/nhantri/exams/:id/attempts` (`TEACHER+`): Xem lịch sử điểm & lượt nộp bài.
  - `GET /api/nhantri/student/practice-exams` & `GET /api/nhantri/student/test-exams?class_name=`: Trả đề đã xuất bản tương ứng cho học sinh (**luôn bóc đáp án & lời giải trước khi gửi**).
  - `POST /api/nhantri/exams/:id/submit`: Chấm tự động phía server theo chuẩn 3 phần BGD 2025 (MCQ + Đúng/Sai lũy tiến `0.1/0.25/0.5/1.0` + Trả lời ngắn), lưu `nhantri_exam_attempts`, chỉ trả `breakdown`/lời giải khi `show_ai_solution = 1`.

---

## 6. Lịch sử các Phase đã hoàn thành

- **Nền tảng Master CMS + Học bạ TT22 (`0001`–`0004`)**: 60 bài viết, kho ảnh R2, 7 khóa học, hệ thống điểm & học bạ GDPT 2018.
- **Phase 1 & 2 (`0005`)**: Tối ưu Bootstrap `< 45 KB`, Edge Cache bài viết, phễu đăng ký 2 bước ghi thẳng D1 `unified_leads`.
- **Phase 3 & 4 (`0006`–`0007`)**: Teacher Pocket Check-in, Weekly Parent Digest, Bank Webhook VietQR, Đấu trường Tự Luyện.
- **Phase 5 & 5.1 (`0008`)**: Social Publishing Studio (Facebook/Zalo OA + Organic 1 chạm + hướng dẫn cấu hình API trong CMS).
- **Phase 6, 6.1 & 6.2 (`0009`–`0010`)**: Smart Notebook & Book Label Studio Pro (in nhãn A4 có QR, căn lề decal ±8mm, 3 font, cổng phụ huynh tự in).
- **Phase 7 (`0011`)**: Zalo Progress Card Studio (xuất ảnh 1080×1350 PNG 4 theme + QR digest).
- **Phase 9 (Zero Migration)**: Student Onboarding Kit A4 4-trong-1 (`onboardingKitBuilder.ts`).
- **Phase 10 (`0012`)**: Learning Radar "Thước Đôi Nhân Trí", SLA 48h, Giấy khen 9 huy hiệu & Thư viện bổ túc.
- **Phase 11 (Zero Migration)**: Dynamic Article Embeds V2 (7 thẻ `[[embed:...]]`, Lite YouTube Facade, Edge SEO decoding).
- **Phase 12 — Kho Đề Thi CBT & Kho Đề Cá Nhân Hóa (`0013`)**: Tích hợp `thuvientks` + Kho Đề Cá Nhân Hóa tách biệt Thực hành & Kiểm thử theo lớp + ETL `pull-tks-to-nhantri.mjs`.

---

## 7. Quy ước kỹ thuật bất biến (Bắt buộc cho mọi AI nâng cấp dự án)

1. **Zero-LLM 100% cho Runtime cốt lõi**: Mọi luồng công khai, phễu tuyển sinh, chấm điểm BGD 2025, tính học phí, Radar Học Tập, xuất nhãn/thẻ/hồ sơ phải chạy thuật toán TypeScript xác định. Không cài/gọi LLM ở route công khai (`@google/genai` chỉ lazy-import trong `server/schoolReportVision.ts` cho OCR CMS có kiểm soát).
2. **Cloudflare D1 SQL sạch 100%**:
   - **TUYỆT ĐỐI KHÔNG** dùng comment `--` trong bất kỳ file `.sql` migration hay seed nào.
   - **TUYỆT ĐỐI KHÔNG** dùng CTE (`WITH ... AS (...)`).
   - Luôn dùng `env.DB.prepare(sql).bind(...params)` (không nội suy chuỗi SQL).
3. **Refactor Gate (Chống phình mã nguồn)**:
   - React Component `.tsx`: `<= 600 dòng`
   - Worker Route / Express Controller `.ts`: `<= 500 dòng`
   - Utility / Engine / Repository `.ts`: `<= 400 dòng`
   - Mọi module nặng chỉ dùng sau khi đăng nhập hoặc trong tab phụ **bắt buộc dùng `React.lazy`** để giữ `dist/assets/index-*.js` ở mức ~`345 kB`.
4. **Dual-Runtime 1:1**: Mọi API mới trong `worker/lib/<domain>Routes.ts` phải có bản mirror tương ứng trong `server/<domain>ExpressRoutes.ts` và nối tối thiểu 2–4 dòng vào `worker/index.ts` và `server.ts`.
5. **UI & Security Hygiene**:
   - Không dùng `window.alert`, `window.confirm`, `window.open`.
   - Không lộ secret (`SESSION_SECRET`, `ADMIN_PASSCODE`, `BANK_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `FB_PAGE_ACCESS_TOKEN`, `ZALO_OA_ACCESS_TOKEN`) xuống client / `VITE_*`.
   - Không để file `.md` tài liệu tạm trong `public/`.

---

## 8. Nợ kỹ thuật đã biết & Hướng nâng cấp đề xuất cho AI tiếp theo

1. **Tách dần các file di sản kích thước lớn (không viết thêm logic trực tiếp vào chúng)**:
   - `worker/index.ts` (~9.9k dòng), `server.ts` (~11.7k dòng), `src/components/FrontendPortal.tsx` (~2.4k dòng). Quy tắc hiện hành đã ngăn phình tiếp bằng module độc lập trong `worker/lib/`, `server/`, `src/components/`; các đợt refactor sau có thể tách dần các nhánh route cũ khỏi `worker/index.ts` và `server.ts`.
2. **Đồng bộ kết quả `nhantri_exam_attempts` sang Học bạ TT22 & Learning Radar**:
   - Hiện `nhantri_exam_attempts` lưu điểm tự động theo từng lần nộp đề Thực hành/Kiểm thử; bước nâng cấp giá trị cao tiếp theo là nút **"Chốt điểm kiểm thử vào Học bạ & Radar"** cho giáo viên để tự động cộng vào cột điểm luyện tập trung tâm (`center_practice_scores`) và kích hoạt cảnh báo SLA 48h nếu HS dưới 5.0.
3. **Liên thông Service Binding / CORS với `thuvientks`**:
   - Nếu `thuvientks` chạy cùng tài khoản Cloudflare, có thể nâng cấp từ `fetch()` công cộng sang **Cloudflare Workers Service Binding** (RPC) để đồng bộ 2.000+ đề nhanh, ổn định và không phụ thuộc CORS. Nếu vẫn gọi qua HTTPS công cộng, cần thêm `https://daythemnhantri.com` vào `ALLOWED_ORIGINS` của Worker `thuvientks`.
4. **Phân quyền chi tiết đề Kiểm thử theo thời gian mở/đóng (`open_at`, `close_at`, `max_attempts`)**:
   - Có thể mở rộng bảng `nhantri_exams` ở migration `0014` để hẹn giờ mở đề, giới hạn 1 lượt nộp cho bài kiểm thử chính thức và chống chuyển tab.

---

## 9. Lệnh phát triển, ETL, Migration & Deploy

```bash
# 1. Cài đặt & chạy local (Express + Vite trên port 3000)
npm install
npm run dev

# 2. Cổng kiểm soát bắt buộc trước khi deploy (Pre-Deploy Gate)
npm run lint                                         # tsc --noEmit (0 lỗi)
npm run build                                        # Vite production build -> ./dist
npx wrangler deploy --dry-run                        # Kiểm tra đóng gói Cloudflare Worker

# 3. Áp dụng Migration D1 lên Production
npx wrangler d1 migrations apply nhantri-db --remote
# Hoặc chạy riêng migration 0013:
npx wrangler d1 execute nhantri-db --remote --file=./migrations/0013_nhantri_personalized_exams.sql

# 4. Kéo & chuẩn hóa Kho Đề Thi từ thuvientks (ETL Zero-dependency)
npm run pull:tks-exams                               # Xuất ./data/nhantri-import/nhantri_exams_ready.json & seed_nhantri_exams.sql
npx wrangler d1 execute nhantri-db --remote --file=./data/nhantri-import/seed_nhantri_exams.sql

# 5. Deploy lên Cloudflare Workers
npm run deploy
```

### Biến môi trường & Secrets (Cloudflare Workers → Settings → Variables and Secrets)
Xem mẫu đầy đủ trong `.env.example`:
- `SESSION_SECRET` *(bắt buộc trên production, >= 32 ký tự)*
- `ALLOW_DEMO_LOGIN="false"` *(bắt buộc `false` trên production)*
- `ADMIN_PASSCODE`, `BANK_WEBHOOK_SECRET`, `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` *(tùy chọn)*
- `FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN`, `ZALO_OA_ACCESS_TOKEN` *(tùy chọn — chế độ Organic 1 chạm chạy không cần key)*
- `GEMINI_API_KEY` *(chỉ dùng cho OCR/Vision có kiểm soát trong CMS)*
