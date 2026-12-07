# ĐẶC TẢ KỸ THUẬT TỔNG THỂ (MASTER PLAN) — DAYTHEMNHANTRI.COM

Tài liệu này là bản đặc tả hoàn chỉnh để nạp trực tiếp vào **Google AI Studio**, triển khai tuần tự theo **6 Phase** cho hệ thống Webapp & CMS **Trung Tâm Dạy Thêm Học Thêm Nhân Trí** (`https://daythemnhantri.com/` và `https://daythemnhantri.com/?view=cms&tab=overview`).

## HƯỚNG DẪN THỰC THI CHO AI STUDIO (MASTER PROMPT CONTEXT)

> **Vai trò:** Bạn là Principal Full-Stack Architect (React + Cloudflare Workers + D1/KV/R2 + Gemini AI). Hãy đọc toàn bộ đặc tả này và thực hiện **tuần tự từng Phase (Phase 1 → Phase 6)**.
>
> **Nguyên tắc cốt lõi:**
> 1. **Hạ tầng chuẩn hóa Cloudflare:** Giữ nguyên **Firebase Auth (Gmail)** (`duyweb5@gmail.com` — SuperAdmin, `lethituman2021@gmail.com` — Admin) + `SESSION_SECRET` + `GEMINI_API_KEY` trên Cloudflare Workers (`wrangler.jsonc`), đồng thời chuẩn hóa toàn bộ dữ liệu nghiệp vụ, số liệu động và học liệu lên **Cloudflare D1 + KV + R2**.
> 2. **Single Source of Truth & Số liệu động:** Mọi giá khóa học, ưu đãi, số lượng giáo viên, số lượng đề thi/bài soạn trong 60 bài viết, *Dự toán 30s* và *Cố vấn AI 24/7* đều phải đọc qua biến động `{{token}}` từ D1/KV, **tuyệt đối không hardcode con số tĩnh** trong nội dung bài viết.
> 3. **Tuân thủ pháp lý & Bản sắc:** Mọi nội dung phải bám sát tinh thần **Thông tư 29/2024/TT-BGDĐT** (tự nguyện, minh bạch, không ép buộc; Tiểu học tập trung bồi dưỡng kỹ năng sống, rèn nếp tự học, bán trú và STEM/nghệ thuật; THCS & THPT bồi dưỡng năng lực GDPT 2018 & luyện thi tự nguyện). Giữ tông xanh navy – trắng và thông tin thật: Cơ sở 1 (`35 Lý Thường Kiệt, P. Long Xuyên, An Giang`), Cơ sở 2 (`80B Lê Lợi, P. Long Xuyên, An Giang`), Hotline/Zalo (`0383.88.45.75 - Cô Mẫn`), Email (`trungtamnhantri.lxag@gmail.com`).
> 4. **Thực thi tuần tự:** Hoàn thành và kiểm tra không lỗi build/runtime sau mỗi Phase rồi mới chuyển sang Phase tiếp theo.

---

## PHASE 1: HẠ TẦNG CLOUDFLARE (D1 · KV · R2) & ĐỒNG BỘ SỐ LIỆU ĐỘNG

**Mục tiêu:** Thiết lập tầng dữ liệu tập trung trên Cloudflare để mọi thay đổi trong CMS cập nhật tức thì và đồng loạt ra Frontend, 60 bài viết, Dự toán 30s và Chatbot 24/7.

### 1.1. Cấu hình `wrangler.jsonc`
Khai báo đủ 3 binding chuẩn Cloudflare Workers bên cạnh các secrets hiện có:
- `DB` (**D1 Database**): `trungtamnhantri-db`
- `KV_CACHE` (**KV Namespace**): lưu `config:dynamic_tokens` và cache bootstrap công khai
- `R2_MEDIA` (**R2 Bucket**): `trungtamnhantri-media`

### 1.2. Schema Cloudflare D1 (`migrations/0001_init.sql`)
Thiết kế các bảng chuẩn hóa quan hệ:

1. **`courses`**: `id` (`TEXT PRIMARY KEY`: `primary_skills`, `thcs_full`, `thpt_subject`, `software_coding`, `arduino_robotics`, `video_creator`, `advanced_it`), `category` (`VAN_HOA` | `STEM_DOC_BAN`), `title`, `grade_range`, `price_monthly` (`INTEGER`), `unit_label` (`TEXT`), `max_group_size` (`INTEGER DEFAULT 7`), `description`, `is_active` (`INTEGER DEFAULT 1`), `updated_at`.
2. **`pricing_rules`**: `rule_key` (`TEXT PRIMARY KEY`: `boarding_fee`, `shuttle_fee`, `annual_discount_pct`, `sibling_2_pct`, `sibling_3_pct`, `sibling_4_pct`), `value_num` (`INTEGER`), `label`, `updated_at`.
3. **`teachers`**: `id` (`TEXT PRIMARY KEY`), `full_name`, `role` (`GV_BO_MON` | `GV_TRA_BAI`), `subjects_json` (`TEXT`), `experience_years` (`INTEGER`), `degree`, `campus` (`CS1` | `CS2`), `room_code` (`TEXT` — chỉ lưu mã ngắn `"1"`, `"2"`, `"3"`, cấm lưu chữ `"Phòng"`), `bio`, `avatar_r2_key`, `is_active`.
4. **`articles`**: `id`, `slug`, `pillar` (`INTEGER 1..6`), `order_num` (`INTEGER 1..60`), `title`, `summary`, `content_md` (`TEXT` — hỗ trợ nhúng `{{token}}`), `cover_r2_key`, `linked_course_id`, `linked_module`, `status` (`DRAFT` | `PUBLISHED`), `published_at`.
5. **`exam_library`**: `id`, `title`, `school_tag` (`Lý Thường Kiệt`, `Nguyễn Trãi`, `Bình Khánh`, `THSP`, `Thoại Ngọc Hầu`, `Chung`), `grade`, `subject`, `exam_type` (`15_PHUT` | `GIUA_KY` | `TUYEN_SINH_10` | `DGNL`), `r2_file_key`, `ai_answer_key_json`, `is_published`.
6. **`lesson_preps`**: `id`, `title`, `grade`, `subject`, `week_number`, `summary`, `r2_file_key`, `is_published`.
7. **`students`**, **`schedules`**, **`makeup_requests`**, **`attendance_logs`**, **`gradebook_records`** (lưu `exam_image_r2_key` và `ai_analysis_json`), **`leads`** (lưu thông tin đặt lịch học thử + JSON cấu hình Dự toán 30s), **`classroom_posts`** (Góc Lớp Học Nhân Trí).

### 1.3. Cơ chế Đồng bộ Tức thì D1 → KV → Frontend & AI 24/7
- Xây dựng hàm `rebuildDynamicTokensKV(env)` chạy mỗi khi Admin lưu thay đổi ở CMS (`courses`, `pricing_rules`, `teachers`, `exam_library`, `lesson_preps`, `students`).
- Hàm truy vấn D1 và ghi đè ngay vào `KV_CACHE.put("config:dynamic_tokens", JSON.stringify(payload))` gồm:
  - Giá & thông số tất cả khóa học (`{{courses.<id>.price}}`, `{{courses.<id>.unit}}`, `{{courses.<id>.max_group}}`)
  - Phụ thu & ưu đãi (`{{addons.boarding.price}}`, `{{addons.shuttle.price}}`, `{{discounts.annual_pct}}`, `{{discounts.sibling_2_pct}}`...)
  - Thống kê sống (`{{stats.teachers_count}}`, `{{stats.active_students}}`, `{{stats.exam_sets_count}}`, `{{stats.lesson_preps_count}}`, `{{stats.group_size_max}}`)
- Xây dựng hàm `resolveDynamicTokens(text, tokens)` chạy ở API `/api/articles` và `/api/bootstrap`, đồng thời truyền thẳng JSON `config:dynamic_tokens` vào System Prompt của Gemini ở API `/api/advisor-chat`.

### 1.4. Phân vùng Lưu trữ Cloudflare R2 (`R2_MEDIA`)
- `public/brand-gallery/{A..F}/...`: 60 ảnh bìa bài viết gắn Logo Nhân Trí (`Since 2023`) + Safe Bottom Bar, phục vụ qua CDN cache.
- `public/stem-showcase/...`: Video/ảnh dự án Arduino, Robotics, Lập trình, Video của học viên.
- `protected/exams/...` & `protected/lesson-preps/...`: PDF Đề thi chuẩn và Bài soạn riêng; Worker kiểm tra phiên đăng nhập trước khi stream.
- `private/gradebooks/{student_code}/...`: Ảnh bài kiểm tra giấy của Học bạ Online AI; chỉ chính chủ Phụ huynh/Học sinh và Giáo viên phụ trách được truy cập.

---

## PHASE 2: VÁ LỖI DỮ LIỆU, UI & ĐỒNG NHẤT THƯƠNG HIỆU (FRONTEND)

**Mục tiêu:** Xử lý triệt để các lỗi hiển thị đang làm giảm uy tín trên trang chủ `https://daythemnhantri.com/`.

1. **Sửa lỗi dữ liệu Đội ngũ Giáo viên:**
   - Giao diện hiển thị phòng học bằng công thức: `room_code.startsWith("Phòng") ? room_code : "Phòng " + room_code` để triệt tiêu hoàn toàn lỗi `"Phòng Phòng 1"`.
   - Rà soát dữ liệu seed ban đầu trong D1 cho toàn bộ 19 giáo viên để mỗi thầy cô hiển thị đúng chuyên môn thật (Cô Nhung/Cô Thu dạy Văn, Cô Lan/Cô Trang dạy Anh, Thầy Đặng/Cô Thoa dạy Lý, Cô Yên/Thầy Nam dạy Hóa, Cô Mẫn/Cô Minh Tâm dạy Toán...), không bị lặp `"Toán · 3 năm kinh nghiệm"`.
   - Đồng bộ tên giáo viên từ bảng `teachers` sang mô tả các *Gói khóa học*.
2. **Đồng nhất 3 Cấp học & Tích hợp Khối Công nghệ Độc bản:**
   - Cập nhật khối thống kê Hero thành **`3 Cấp học`** (`Tiểu học 1–5 · THCS 6–9 · THPT 10–12`) + **`Khối STEM Độc bản`** (`Lập trình · Arduino/Robotics · Video · Tin học`).
   - Bổ sung thẻ gói **Tiểu học (Lớp 1–5)** đúng tinh thần Thông tư 29 (bồi dưỡng kỹ năng sống, rèn nếp tự học, bán trú, đưa rước) và nhóm thẻ **Khóa Công nghệ Độc bản** (Lập trình phần mềm, Arduino/Robotics, Sáng tạo Video, Tin học nâng cao).
3. **Sửa lỗi UI & Dọn nhiễu:**
   - Chỉ hiển thị thanh cảnh báo `"Đang mất kết nối mạng"` khi thực sự lỗi request ghi/đọc hoặc `navigator.onLine === false` quá 3 giây; thu gọn thành badge nhỏ có nút đóng (`X`), không che nút CTA ở Hero và footer.
   - Sửa lỗi chính tả footer `"TT Nhan Trí 1"` → `"TT Nhân Trí 1"`.
   - Gỡ bỏ bộ chọn giao diện 4 mùa (`Xuân Hạ Thu Đông`) và nút `Chia sẻ` trên vùng Hero.

---

## PHASE 3: TÁI CẤU TRÚC TRANG CHỦ `KHÁCH`, PHỄU CHUYỂN ĐỔI & THƯ VIỆN HỌC LIỆU

**Mục tiêu:** Đưa phụ huynh mới đi từ tìm hiểu đến đặt lịch học thử trong 60 giây, đồng thời làm nổi bật hệ sinh thái học liệu độc quyền.

1. **Thu gọn trang chủ chế độ `Khách`:**
   - Đưa các khối vận hành nội bộ (*Góc Lớp Học Nhân Trí*, *Vào lớp nhanh*, *Tra cứu điểm chi tiết*) vào bên trong cổng `Phụ huynh` và `Giáo viên & Học sinh`.
   - Sắp xếp luồng trang chủ `Khách`: Hero 1 thông điệp sắc nét → Gói khóa học (Văn hóa 3 cấp + Công nghệ Độc bản) → **Dự toán 30s tích hợp Đặt lịch Học thử** → Quy trình 4 bước → Bộ lọc Đội ngũ Giáo viên → Demo Học bạ Online AI & Case Study tiến bộ → **Giới thiệu Thư viện Đề thi chuẩn & Bài soạn riêng** → Tin tức (60 bài viết theo 6 trụ cột) & Thư viện đa kênh.
2. **Nâng cấp "Dự toán 30s" thành Phễu Đặt lịch 1 chạm:**
   - Bổ sung tab **Tiểu học (1–5)** và **Công nghệ Độc bản (Lập trình / Robotics / Video / Tin học)** vào công cụ Dự toán 30s (đọc giá động từ `KV`).
   - Nâng cấp nút `Đăng ký giữ chỗ ngay` thành form ngắn 3 trường (**Họ tên PH/HS**, **Số Zalo**, **Trường đang học tại Long Xuyên**), tự động đính kèm JSON cấu hình gói học vừa tính gửi về bảng `leads` trong D1 và mở nhanh Zalo Cô Mẫn (`0383.88.45.75`) kèm mã hồ sơ.
3. **Bộ lọc Giáo viên theo Trường/Môn & Chỉ báo Sĩ số:**
   - Cho phép lọc theo Khối lớp và Môn học; hiển thị huy hiệu sĩ số nhóm nhỏ thực tế (ví dụ `Nhóm 6–7 HS · Còn 2 chỗ`).
4. **Module Thư viện Đề thi chuẩn & Bài soạn riêng (Public Preview + Protected Full Access):**
   - Khách mới xem được danh mục và số lượng bộ đề/bài soạn sống (`{{stats.exam_sets_count}}`, `{{stats.lesson_preps_count}}`) phân theo Trường tại Long Xuyên; học sinh đăng nhập sẽ tải được PDF từ R2, làm bài luyện tập và đẩy kết quả lỗi sai về Học bạ Online AI.

---

## PHASE 4: CỔNG TRẢI NGHIỆM CHUYÊN BIỆT THEO VAI TRÒ (`?mode=PARENT`, HỌC SINH & GIÁO VIÊN)

1. **Cổng Phụ huynh (`?mode=PARENT`) — "An tâm trong 10 giây":**
   - Đăng nhập nhanh bằng **Số điện thoại phụ huynh** hoặc **Mã học sinh** (ngoài Gmail).
   - **Dashboard 3 thẻ "Hôm nay con thế nào?":** Chuyên cần (giờ vào lớp, cơ sở, phòng) · Ca Trả bài & Soạn bài 1-1 · Điểm kiểm tra & nhận xét AI mới nhất.
   - **Báo nghỉ & Tự động xếp ca bù Thể dục 1 chạm:** Chọn buổi trùng lịch Thể dục tại trường → bấm `Đăng ký học bù ca tối 17h30–19h00`, ghi thẳng vào `makeup_requests` trên D1.
   - **Công nợ & Lịch sử học phí:** Hiển thị gói đang học, ưu đãi đang áp dụng và kỳ đóng tiếp theo từ D1.
2. **Cổng Học sinh — "Vào lớp nhanh, học chủ động":**
   - Đăng nhập siêu tốc bằng **Mã HS + 4 số cuối SĐT phụ huynh** (không cần Gmail cá nhân).
   - **Checklist Soạn bài & Trả bài hằng ngày:** Gắn trực tiếp link mở nhanh tài liệu từ **Thư viện Bài soạn riêng** và bài luyện từ **Thư viện Đề thi chuẩn**.
   - **Digital Portfolio:** Lưu trữ dự án Lập trình, Arduino/Robotics, Video sáng tạo và huy hiệu tuyên dương tuần.
   - **Góc Lớp Học Nhân Trí:** Feed tương tác 2 chiều giữa Thầy – Trò – Phụ huynh (có bộ lọc chuẩn mực sư phạm).
3. **Cổng Giáo viên (GV Bộ môn & GV Trả bài) — "Giảm 80% việc nhập liệu":**
   - **Điểm danh & Chấm trả bài 1 chạm theo nhóm 6–7 em:** Chọn trạng thái (`Thuộc bài` / `Cần kèm thêm` / `Vắng`) + nhận xét mẫu nhanh → tự động tổng hợp gửi báo cáo cuối buổi cho phụ huynh.
   - **Chụp bài kiểm tra → Phân tích Gemini AI → Đẩy Học bạ:** Tải ảnh lên R2 (`private/gradebooks/`), Gemini trích xuất lỗi sai, GV rà soát và bấm gửi.
   - **Xem lịch ca bù trong ngày:** Danh sách học sinh chuyển ca tối `17h30–19h00`.

---

## PHASE 5: HỆ THỐNG BACKEND CMS 6+1 TAB (`?view=cms&tab=overview`)

1. **Auth Guard chuyên biệt cho CMS:**
   - Khi truy cập `?view=cms&tab=...` lúc chưa đăng nhập hoặc thiếu quyền `ADMIN`/`TEACHER`, **không redirect im lặng về trang `Khách`**.
   - Hiển thị màn hình **Đăng nhập CMS** kèm thông báo rõ ràng, lưu `intendedUrl` để sau khi đăng nhập thành công (Gmail hoặc Quản trị dự phòng) tự động mở đúng tab đang yêu cầu.
   - Phân quyền RBAC: `ADMIN` (toàn quyền 7 tab) và `TEACHER` (chỉ thao tác lớp phụ trách, học liệu và điểm danh/trả bài).
2. **Kiến trúc 7 Tab Vận hành (`6 + 1` Tab):**

| Mã Tab (`?view=cms&tab=...`) | Tên Tab | Chức năng cốt lõi & Đồng bộ D1/KV/R2 |
| :--- | :--- | :--- |
| `overview` | **Tổng quan vận hành** | 4 KPI sống từ D1 (HS đang học, Chuyên cần hôm nay, Lead mới, Ca bù trong ngày) + Danh sách xử lý nhanh (Lead chưa gọi, Nhóm sắp đầy `6/7` hoặc `7/7`, Ca bù Thể dục, Bài Góc Lớp Học chờ duyệt). |
| `leads` | **Tuyển sinh & Học thử** | Quản lý Lead từ *Dự toán 30s* & *Chatbot 24/7* kèm gói học dự kiến; đổi trạng thái (`Mới` → `Đã gọi` → `Đã hẹn test` → `Đã nhập học`); nút mở Zalo nhanh. |
| `academics` | **Lớp học & Lịch bù** | Quản lý nhóm 6–7 HS theo Cơ sở 1 & 2, xếp nhóm theo trường Long Xuyên, điều phối ca bù `17h30–19h00`, đồng bộ Google Calendar. |
| `teachers` | **Đội ngũ Giáo viên** | CRUD bảng `teachers` với ràng buộc schema (`room_code` chỉ nhập số, `subjects` chọn từ danh mục chuẩn); tự động rebuild `KV_CACHE`. |
| `tuition` | **Học phí & Cố vấn AI** | Cấu hình giá 3 cấp Văn hóa + 4 khóa Công nghệ Độc bản, phụ thu, % ưu đãi; bấm Lưu tự động chạy `rebuildDynamicTokensKV(env)` cập nhật tức thì toàn site & AI 24/7. |
| `library` | **Kho Đề thi & Bài soạn** | Upload PDF Đề thi chuẩn & Bài soạn riêng lên R2 (`protected/`), gắn thẻ Trường/Khối/Môn, nhập đáp án AI; tự động cập nhật `{{stats.exam_sets_count}}` và `{{stats.lesson_preps_count}}`. |
| `content` | **Nội dung & Cộng đồng** | Quản lý 60 bài viết (có nút **Chèn biến số động `{{token}}`**), upload ảnh lên R2 (`public/brand-gallery/`), quản lý Thư viện đa kênh & kiểm duyệt *Góc Lớp Học*. |

---

## PHASE 6: HỆ SINH THÁI 60 BÀI VIẾT CHUYÊN SÂU & THƯ VIỆN 60 ẢNH THƯƠNG HIỆU

### 6.1. Quy chuẩn Ảnh bìa & Nhận diện Thương hiệu (Lưu trên R2 `public/brand-gallery/`)
- **Khung chuẩn trên mọi ảnh (6 Bộ A–F × 10 ảnh = 60 ảnh):**
  - Góc trên trái: Logo **Trung Tâm Nhân Trí (`Since 2023`)** + Badge tên Trụ cột.
  - Dải chân ảnh màu xanh navy (`#0F2942`): `daythemnhantri.com · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên · Zalo Cô Mẫn: 0383.88.45.75`.
  - **6 Bộ chủ điểm:** **A** (Không gian tập trung không màn hình), **B** (Bán trú & Rèn nền tảng), **C** (Chuyên đề & Luyện đề Long Xuyên), **D** (AI & Học bạ số), **E** (Văn hóa lớp học & Gia đình), **F** (Phòng Lab Arduino/Robotics, Code, Studio Video & Kho Đề/Bài soạn).

### 6.2. Danh mục 60 Bài viết Chuẩn SEO & Gắn kết Hệ thống (6 Trụ cột × 10 Bài)

| STT | Trụ cột | Tiêu đề bài viết (hỗ trợ nhúng `{{token}}` động) | Module / Khóa học gắn kết | Mã ảnh R2 |
| :--- | :--- | :--- | :--- | :--- |
| 01 | **1. Triết lý & Cai màn hình** | Khi chiếc điện thoại đánh cắp sự tập trung: Nỗi lo thầm lặng của phụ huynh thời đại số | Tổ GV Trả bài 1-1 · Học thử | `A-01` |
| 02 | 1. Triết lý & Cai màn hình | Dạy thêm đúng tinh thần Thông tư 29: Minh bạch, tự nguyện và vì sự tiến bộ thực chất | Bảng học phí công khai · GV | `A-02` |
| 03 | 1. Triết lý & Cai màn hình | "Trao tri thức – Gửi yêu thương": Vì sao trẻ cần người thầy đồng hành hơn kho video? | Quy trình 4 bước · Góc Lớp Học | `A-03` |
| 04 | 1. Triết lý & Cai màn hình | Sĩ số vàng `{{stats.group_size_max}}` học sinh: Bài học từ Phần Lan và Singapore | Bộ lọc GV theo Trường & Môn | `A-04` |
| 05 | 1. Triết lý & Cai màn hình | Từ học vẹt sang tư duy bản chất: Triết lý cốt lõi của Chương trình GDPT 2018 | Gói THCS & THPT | `A-05` |
| 06 | 1. Triết lý & Cai màn hình | Chứng "sợ học" và trì hoãn ở tuổi thiếu niên: Gỡ nút thắt tâm lý trước khi nhồi kiến thức | Đánh giá đầu vào miễn phí | `A-06` |
| 07 | 1. Triết lý & Cai màn hình | Quy tắc "3 Không" với smartphone trong giờ học văn hóa tại Trung tâm Nhân Trí | Nội quy · Cổng Phụ huynh | `A-07` |
| 08 | 1. Triết lý & Cai màn hình | Bổ trợ hay Thay thế? Cách Nhân Trí kết nối nhịp nhàng với bài giảng trên trường chính | Thời khóa biểu cá nhân hóa | `A-08` |
| 09 | 1. Triết lý & Cai màn hình | Nghệ thuật khen ngợi đúng cách (Growth Mindset): Nuôi dưỡng nội lực bền bỉ cho con | Góc Lớp Học · Tuyên dương | `A-09` |
| 10 | 1. Triết lý & Cai màn hình | Giáo dục kỷ nguyên số: Dạy con làm chủ công nghệ thay vì làm nô lệ cho thuật toán | Dự toán 30s · Zalo Cô Mẫn | `A-10` |
| 11 | **2. Nền tảng & Bán trú** | Tiểu học theo Thông tư 29: Bồi dưỡng kỹ năng sống, rèn nếp tự học và giữ tuổi thơ cho con | Gói Tiểu học (`{{courses.primary_skills.price}}`) | `B-11` |
| 12 | 2. Nền tảng & Bán trú | Nỗi ám ảnh "tối về đánh vật với bài tập của con": Giải pháp để cả nhà thảnh thơi sum họp | Ca Trả bài & Bán trú | `B-12` |
| 13 | 2. Nền tảng & Bán trú | Một ngày bán trú chuẩn khoa học tại Nhân Trí: Ăn sạch, ngủ ngon, học vui | Bán trú (`+{{addons.boarding.price}}`) | `B-13` |
| 14 | 2. Nền tảng & Bán trú | Rèn chữ, rèn tính cẩn thận: Nền móng của tư duy logic ở học sinh Lớp 1–5 | Khối Tiểu học · Rèn nền tảng | `B-14` |
| 15 | 2. Nền tảng & Bán trú | Kỹ năng đọc hiểu và tóm tắt ý: Chìa khóa giúp trẻ không "ngợp" trước đề thi mở | Cẩm nang · Ngữ Văn nền tảng | `B-15` |
| 16 | 2. Nền tảng & Bán trú | Cú sốc chuyển cấp Lớp 5 lên Lớp 6: 5 thay đổi lớn phụ huynh cần chuẩn bị từ hè | Gói Cấp 2 (`{{courses.thcs_full.price}}`) | `B-16` |
| 17 | 2. Nền tảng & Bán trú | Thói quen "Soạn bài trước khi đến lớp" cùng Kho `{{stats.lesson_preps_count}}+` Bài soạn riêng | Thư viện Bài soạn riêng | `B-17` |
| 18 | 2. Nền tảng & Bán trú | Dạy con quản lý thời gian bằng Time-blocking đơn giản từ năm Lớp 6 | TKB · Google Calendar | `B-18` |
| 19 | 2. Nền tảng & Bán trú | Đưa rước an toàn (`+{{addons.shuttle.price}}`) & Điểm danh tức thì cho phụ huynh Long Xuyên | Dịch vụ Đưa rước · Cổng PH | `B-19` |
| 20 | 2. Nền tảng & Bán trú | Vì sao nền tảng vững ở Lớp 6–7 quyết định 70% sự nhàn nhã ở năm thi Lớp 9? | Ưu đãi 12 tháng (`-{{discounts.annual_pct}}%`) | `B-20` |
| 21 | **3. Bộ môn & Luyện thi** | Xóa nỗi sợ Hình học THCS: Phân tích ngược kết hợp luyện `{{stats.exam_sets_count}}+` đề chuẩn | Thư viện Đề thi · Lớp Toán | `C-21` |
| 22 | 3. Bộ môn & Luyện thi | Môn Khoa học Tự nhiên (Lý – Hóa – Sinh) GDPT 2018: Cách chống học lệch cho học sinh THCS | Gói Cấp 2 Trọn gói | `C-22` |
| 23 | 3. Bộ môn & Luyện thi | Chinh phục Ngữ Văn chương trình mới: Khi đề thi không còn dùng văn mẫu SGK | Lớp Ngữ Văn (Cô Nhung/Cô Thu) | `C-23` |
| 24 | 3. Bộ môn & Luyện thi | Tiếng Anh THCS & THPT: Thoát bẫy "học vẹt ngữ pháp" để tăng phản xạ đọc hiểu | Lớp Anh · Video TikTok 30s | `C-24` |
| 25 | 3. Bộ môn & Luyện thi | "Thời điểm vàng" Lớp 8–9: Lộ trình 3 giai đoạn ôn thi vào Lớp 10 công lập tại An Giang | Gói Luyện thi Lớp 10 | `C-25` |
| 26 | 3. Bộ môn & Luyện thi | Chiến lược chinh phục THPT Chuyên Thoại Ngọc Hầu: Từ nền tảng đến tư duy nâng cao | Kho đề chuyên · GV chuyên môn | `C-26` |
| 27 | 3. Bộ môn & Luyện thi | Lớp 10 chọn tổ hợp môn sao cho đúng? Tư vấn định hướng ngay từ đầu cấp THPT | Gói Cấp 3 (`{{courses.thpt_subject.price}}`) | `C-27` |
| 28 | 3. Bộ môn & Luyện thi | Giải mã các kỳ thi ĐGNL (V-ACT, V-SAT, Bộ Công an, HCMUE): Xu hướng tuyển sinh mới | Lớp luyện thi ĐGNL Cấp 3 | `C-28` |
| 29 | 3. Bộ môn & Luyện thi | Ca tối linh hoạt 17h30–19h00 & 19h00–20h30: Thiết kế lịch học thông minh cho THPT | Dự toán 30s (Thanh trượt môn) | `C-29` |
| 30 | 3. Bộ môn & Luyện thi | Vượt qua "khủng hoảng điểm số" giữa kỳ: Quy trình vá lỗ hổng kiến thức trong 14 ngày | Học bạ Online AI · Học thử | `C-30` |
| 31 | **4. Chuyển đổi số & AI** | AI trong giáo dục: Là "trợ lý của thầy cô", không phải công cụ làm bài hộ học sinh | Học bạ Online AI | `D-31` |
| 32 | 4. Chuyển đổi số & AI | Giải mã "Học bạ Online AI": Chụp 1 trang giấy, thấu hiểu 10 lỗ hổng kiến thức | Demo Học bạ AI · Cổng PH | `D-32` |
| 33 | 4. Chuyển đổi số & AI | Báo cáo Zalo & Thẻ "Hôm nay con thế nào?": Nắm bắt tiến bộ của con trong 10 giây | Cổng Phụ huynh (`?mode=PARENT`) | `D-33` |
| 34 | 4. Chuyển đổi số & AI | Bài toán trùng tiết Thể dục: Cách TKB tự động xếp ca bù tối 17h30–19h00 | Nút Báo nghỉ & Xếp bù 1 chạm | `D-34` |
| 35 | 4. Chuyển đổi số & AI | Checklist Trả bài số hóa kết hợp Bài soạn riêng: Rèn tính tự giác mỗi ngày | Cổng Học sinh · Kho Bài soạn | `D-35` |
| 36 | 4. Chuyển đổi số & AI | Cố vấn Tư vấn 24/7 đồng bộ dữ liệu sống: Hỏi nhanh học phí, lịch học ngay trong đêm | Chatbot Cố vấn 24/7 | `D-36` |
| 37 | 4. Chuyển đổi số & AI | Minh bạch tài chính với "Dự toán 30 giây": Tự động tính ưu đãi theo thời gian thực | Công cụ Dự toán 30s | `D-37` |
| 38 | 4. Chuyển đổi số & AI | Cách Nhân Trí dùng hạ tầng số để giảm 80% giấy tờ, tăng thời gian thầy kèm trò | CMS vận hành (`?view=cms`) | `D-38` |
| 39 | 4. Chuyển đổi số & AI | An toàn dữ liệu và chuẩn mực sư phạm trên không gian mạng nội bộ | Góc Lớp Học Nhân Trí | `D-39` |
| 40 | 4. Chuyển đổi số & AI | Lớp học kết hợp tại Long Xuyên: Tiếp cận kho đề chuẩn quốc gia ngay tại địa phương | Kho Đề thi · Thư viện đa kênh | `D-40` |
| 41 | **5. Văn hóa & Gia đình** | Phía sau một buổi trả bài: Chuyện nghề thầm lặng của Tổ Giáo viên Trả kiểm bài | Đội ngũ `{{stats.teachers_count}}` GV | `E-41` |
| 42 | 5. Văn hóa & Gia đình | Góc Lớp Học Nhân Trí: Khi lời khen của thầy và cái gật đầu của cha mẹ tiếp lửa cho con | Góc Lớp Học Nhân Trí | `E-42` |
| 43 | 5. Văn hóa & Gia đình | Tuyên dương học sinh tiến bộ vượt bậc: Tôn vinh cả bước tiến từ 5 điểm lên 7 điểm | Case Study tiến bộ | `E-43` |
| 44 | 5. Văn hóa & Gia đình | Đồng hành cùng con tuổi dậy thì (Lớp 7–9): Nghệ thuật lắng nghe khi con ít nói | Cẩm nang · Zalo Cô Mẫn | `E-44` |
| 45 | 5. Văn hóa & Gia đình | Giữ sức khỏe mùa thi: Ngủ đủ, ăn đúng và chiến lược ôn tập không kiệt sức | Lịch ôn thi khoa học | `E-45` |
| 46 | 5. Văn hóa & Gia đình | Phong trào "Tuần lễ Vở sạch – Bài đủ": Cách Nhân Trí rèn kỷ luật tự thân | Phong trào Góc Lớp Học | `E-46` |
| 47 | 5. Văn hóa & Gia đình | Chính sách "Gia đình đồng hành": Cộng dồn ưu đãi nhiều con (`-{{discounts.sibling_2_pct}}%`+) & đóng năm | Dự toán 30s · Zalo OA | `E-47` |
| 48 | 5. Văn hóa & Gia đình | Kết nối đa kênh (Facebook – YouTube – TikTok – Zalo OA): Học mọi lúc, tập trung đúng lúc | Thư viện truyền thông đa kênh | `E-48` |
| 49 | 5. Văn hóa & Gia đình | Từ 35 Lý Thường Kiệt & 80B Lê Lợi đến những ước mơ lớn của học trò Long Xuyên | Giới thiệu Trung tâm (Since 2023) | `E-49` |
| 50 | 5. Văn hóa & Gia đình | Thư ngỏ năm học mới: Mời phụ huynh trải nghiệm 1 tuần học thử & đánh giá đầu vào | Form Học thử 1 chạm | `E-50` |
| 51 | **6. Học liệu & Công nghệ Độc bản** | Thư viện Đề thi chuẩn (`{{stats.exam_sets_count}}+` bộ): Luyện tư duy mọi lúc rảnh, không học tủ | Module Kho Đề thi (R2) | `F-51` |
| 52 | 6. Học liệu & Công nghệ Độc bản | Thư viện Bài soạn riêng (`{{stats.lesson_preps_count}}+` bài): Soạn bài 15 phút trúng trọng tâm | Module Kho Bài soạn (R2) | `F-52` |
| 53 | 6. Học liệu & Công nghệ Độc bản | Từ "nghiện game" sang "tư duy lập trình phần mềm": Khi con tự viết ra trò chơi của mình | Khóa Lập trình (`{{courses.software_coding.price}}`) | `F-53` |
| 54 | 6. Học liệu & Công nghệ Độc bản | Lập trình Phần cứng & Tự động hóa Arduino – Robotics: Học bằng tay, bớt lệ thuộc màn hình | Khóa Robotics (`{{courses.arduino_robotics.price}}`) | `F-54` |
| 55 | 6. Học liệu & Công nghệ Độc bản | Sáng tạo Nội dung & Làm Video số: Dạy con làm chủ ống kính thay vì lướt TikTok vô định | Khóa Video (`{{courses.video_creator.price}}`) | `F-55` |
| 56 | 6. Học liệu & Công nghệ Độc bản | Tin học Nâng cao & Độc bản tại Nhân Trí: Hành trang số cho công dân toàn cầu | Khóa Tin học (`{{courses.advanced_it.price}}`) | `F-56` |
| 57 | 6. Học liệu & Công nghệ Độc bản | Vòng lặp khép kín: Làm đề Thư viện → AI gom lỗi → GV Trả bài kèm bù ngay buổi tối | Học bạ AI · Cổng GV & PH | `F-57` |
| 58 | 6. Học liệu & Công nghệ Độc bản | Xây dựng Hồ sơ Năng lực Số (Digital Portfolio) từ cấp THCS – THPT | Cổng Học sinh · STEM Showcase | `F-58` |
| 59 | 6. Học liệu & Công nghệ Độc bản | Cuộc thi Sáng tạo STEM & Giải đề Tư duy nội bộ: Sân chơi gắn kết toàn trung tâm | Sự kiện · Thư viện đa kênh | `F-59` |
| 60 | 6. Học liệu & Công nghệ Độc bản | Lộ trình "Kép" Độc bản Nhân Trí: Vững điểm trường chính + Bứt phá kỹ năng thế kỷ 21 | Dự toán 30s (Văn hóa + STEM) | `F-60` |

---

## CHECKLIST NGHIỆM THU CUỐI CÙNG

1. **Hạ tầng Cloudflare:** `wrangler.jsonc` có đủ binding `DB`, `KV_CACHE`, `R2_MEDIA`; sửa 1 đơn giá ở CMS tab `tuition` → kiểm tra ngay `KV_CACHE` cập nhật và toàn bộ bài viết, Dự toán 30s, Chatbot 24/7 hiển thị giá mới tức thì.
2. **Dữ liệu & UI Frontend:** Hết lỗi `"Phòng Phòng 1"`, hết `"TT Nhan Trí 1"`, đội ngũ 19 GV hiển thị đúng môn thật, thống nhất **3 Cấp học + Khối STEM Độc bản**, toast mất mạng không che nút CTA.
3. **Trải nghiệm 3 vai trò:** Phụ huynh xem được 3 thẻ trạng thái trong ngày & bấm xin ca bù 1 chạm; Học sinh mở được PDF đề thi/bài soạn từ R2; Giáo viên chấm trả bài & đẩy ảnh bài kiểm tra lên R2 + Gemini AI.
4. **Bảo mật CMS:** Truy cập thẳng `?view=cms&tab=overview` khi chưa đăng nhập sẽ hiện màn hình CMS Login riêng; đăng nhập xong mở thẳng đúng tab yêu cầu.