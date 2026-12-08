# ĐẶC TẢ NÂNG CẤP HỆ THỐNG QUẢN LÝ ĐIỂM & HỌC BẠ ONLINE CHUẨN THÔNG TƯ 22 — DAYTHEMNHANTRI.COM

* **Trang Quản trị đích:** `https://daythemnhantri.com/admin?view=cms&tab=scores`
* **Tài liệu chuẩn đối chiếu:**
  1. Sổ theo dõi điểm chuẩn của trung tâm: `Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027 (1).xlsx` (5 nhóm lớp `LỚP 6A1`, `LỚP 6A2`, `LỚP 7A1`, `LỚP 8A1`, `LỚP 9A1` — 117 cột gồm 8 môn tính điểm, HK1/HK2/Cả năm, Xếp loại và Thời gian bắt đầu học tại Nhân Trí).
  2. Giao diện App Kết quả học tập trường chính quy (`IMG_9690.JPG`): Bố cục Mobile chuẩn Thông tư 22/2021/TT-BGDĐT gồm Student Card, 2 Dropdown chọn Lớp/Năm học & Học kỳ, Bảng điểm 5 cột (`Môn học | ĐGTX | GK | CK | TBM`) và bảng Môn đánh giá bằng nhận xét.
* **Hạ tầng đồng bộ:** Cloudflare Workers + Cloudflare D1 (`DB`) + Cloudflare KV (`KV_CACHE`) + Cloudflare R2 (`R2_MEDIA`) + Gemini Vision API (`GEMINI_API_KEY`).

---

## 1. Chuẩn hóa Công thức Tính Điểm & Xếp Loại (Thông tư 22/2021/TT-BGDĐT — 100% Deterministic)

Toàn bộ công thức tính điểm được đặt trong một module thuần TypeScript dùng chung (`src/utils/gradeCalculator.ts`) chạy đồng nhất trên cả Backend Worker và Frontend React (không dùng LLM để tính toán):

### 1.1. Quy tắc Chuẩn hóa Đầu điểm
* Chấp nhận cả dấu phẩy kiểu Việt Nam (`8,5`, `9,8` như trong file Excel) và dấu chấm (`8.5`, `9.8` như trong App trường); tự động chuyển về số thực hợp lệ trong đoạn `[0.0, 10.0]`.
* Cột **ĐGTX (Đánh giá thường xuyên)** hỗ trợ linh hoạt **từ 1 đến 4 đầu điểm** lưu dưới dạng mảng JSON (ví dụ `[10, 8.5]`). Khi hiển thị trên bảng điểm Mobile, hiển thị gọn bằng khoảng trắng (`10  8.5`) đúng như mẫu App trường chính quy.

### 1.2. Công thức Tính Điểm Trung Bình Môn
1. **Điểm trung bình môn học kỳ ($ĐTB_{mhk}$):**
   $$ĐTB_{mhk} = \frac{\sum \text{ĐGTX} + 2 \times \text{GK} + 3 \times \text{CK}}{\text{Số đầu điểm ĐGTX} + 5}$$
   * **Làm tròn:** Làm tròn đến 1 chữ số thập phân (quy tắc chuẩn: `Math.round(val * 10 + Number.EPSILON) / 10`).
   * **Trường hợp chưa đủ điểm Cuối kỳ (`CK = null`):**
     * Cột `TBM` chính thức giữ trạng thái trống (`—`) giống hệt giao diện App trường chính quy (`IMG_9690.JPG`).
     * Hệ thống tính thêm trường `tbm_provisional` (TBM tạm tính để giáo viên/phụ huynh theo dõi xu hướng) nhưng **không ghi đè** `tbm_official`.
2. **Điểm trung bình môn cả năm ($ĐTB_{mcn}$):**
   $$ĐTB_{mcn} = \frac{ĐTB_{mhk1} + 2 \times ĐTB_{mhk2}}{3}$$
   * Chỉ tính khi có đủ $ĐTB_{mhk1}$ và $ĐTB_{mhk2}$, làm tròn 1 chữ số thập phân.
3. **Điểm trung bình chung các môn (`ĐTB HK1`, `ĐTB HK2`, `ĐTB Cả năm`):**
   * Trung bình cộng của tất cả các môn tính điểm đã có `TBM` chính thức trong kỳ đó (làm tròn 1 chữ số thập phân).

### 1.3. Xếp loại Kết quả Học tập Chuẩn Thông tư 22 (`Tốt` · `Khá` · `Đạt` · `Chưa đạt`)
* **Tốt:** 100% môn đánh giá bằng nhận xét đạt mức `Đ` (Đạt); 100% môn tính điểm có $ĐTB \ge 6.5$, trong đó có **ít nhất 6 môn** đạt $ĐTB \ge 8.0$.
* **Khá:** 100% môn đánh giá bằng nhận xét đạt mức `Đ`; 100% môn tính điểm có $ĐTB \ge 5.0$, trong đó có **ít nhất 6 môn** đạt $ĐTB \ge 6.5$.
* **Đạt:** Có tối đa 1 môn nhận xét mức `CĐ`; có **ít nhất 6 môn** tính điểm đạt $ĐTB \ge 5.0$ và **không có môn nào dưới 3.5**.
* **Chưa đạt:** Các trường hợp còn lại (tự động gắn cờ cảnh báo để Tổ Giáo viên Trả kiểm bài lập kế hoạch kèm bù).

---

## 2. Thiết kế Cơ sở Dữ liệu Cloudflare D1 (`migrations/0002_scores_gradebook.sql`)

Thiết kế chuẩn hóa quan hệ thay cho bảng ngang 117 cột của Excel, giúp truy vấn cực nhanh theo Lớp Nhân Trí, Học sinh, Môn học, Học kỳ và lưu vết nguồn nhập điểm (Nhập tay / Bảng danh sách / Excel đồng loạt / AI OCR ảnh chụp App trường).

> Lưu ý chuẩn Cloudflare D1: Không dùng comment `--` và không dùng `WITH ... AS` CTE.

```sql
CREATE TABLE IF NOT EXISTS score_subjects (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  eval_type TEXT NOT NULL DEFAULT 'SCORE',
  grade_levels_json TEXT NOT NULL DEFAULT '[6,7,8,9]',
  default_tx_slots INTEGER NOT NULL DEFAULT 4,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO score_subjects (code, name, short_name, eval_type, grade_levels_json, default_tx_slots, display_order) VALUES
('toan', 'Toán học', 'Toán', 'SCORE', '[6,7,8,9,10,11,12]', 4, 1),
('ngu_van', 'Ngữ văn', 'Văn', 'SCORE', '[6,7,8,9,10,11,12]', 4, 2),
('lich_su_dia_li', 'Lịch sử và Địa lí', 'Sử - Địa', 'SCORE', '[6,7,8,9]', 4, 3),
('khtn', 'Khoa học tự nhiên', 'KHTN', 'SCORE', '[6,7,8,9]', 4, 4),
('tin_hoc', 'Tin học', 'Tin học', 'SCORE', '[6,7,8,9,10,11,12]', 3, 5),
('ngoai_ngu', 'Ngoại ngữ', 'Anh', 'SCORE', '[6,7,8,9,10,11,12]', 4, 6),
('gdcd', 'GDCD', 'GDCD', 'SCORE', '[6,7,8,9]', 2, 7),
('cong_nghe', 'Công nghệ', 'Công nghệ', 'SCORE', '[6,7,8,9,10,11,12]', 2, 8),
('vat_li', 'Vật lí', 'Lý', 'SCORE', '[10,11,12]', 4, 9),
('hoa_hoc', 'Hóa học', 'Hóa', 'SCORE', '[10,11,12]', 4, 10),
('sinh_hoc', 'Sinh học', 'Sinh', 'SCORE', '[10,11,12]', 4, 11),
('gdtc', 'Giáo dục thể chất', 'GDTC', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 21),
('nghe_thuat', 'Nghệ thuật', 'Nghệ thuật', 'COMMENT', '[6,7,8,9]', 0, 22),
('hdtn', 'Hoạt động trải nghiệm, hướng nghiệp', 'HĐTN-HN', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 23),
('gddp', 'Giáo dục địa phương', 'GDĐP', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 24);

CREATE TABLE IF NOT EXISTS student_enrollments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  center_class TEXT NOT NULL,
  grade_level INTEGER NOT NULL DEFAULT 6,
  school_class TEXT NOT NULL DEFAULT '',
  school_code TEXT NOT NULL DEFAULT 'LTK',
  enrollment_timing TEXT NOT NULL DEFAULT 'Đầu năm',
  parent_phone TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_subject_scores (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  semester INTEGER NOT NULL,
  subject_code TEXT NOT NULL,
  tx_scores_json TEXT NOT NULL DEFAULT '[]',
  gk_score REAL,
  ck_score REAL,
  tbm_score REAL,
  comment_rating TEXT,
  teacher_note TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'TEACHER_MANUAL',
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED',
  evidence_r2_key TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrollment_id, school_year, semester, subject_code)
);

CREATE TABLE IF NOT EXISTS student_term_summaries (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  term_code TEXT NOT NULL,
  gpa_score REAL,
  academic_rank TEXT NOT NULL DEFAULT '',
  counted_subjects INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrollment_id, school_year, term_code)
);

CREATE TABLE IF NOT EXISTS score_import_batches (
  id TEXT PRIMARY KEY,
  import_type TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  semester INTEGER,
  center_class TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  r2_source_key TEXT NOT NULL DEFAULT '',
  total_rows INTEGER NOT NULL DEFAULT 0,
  imported_rows INTEGER NOT NULL DEFAULT 0,
  actor_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_enroll_class_year ON student_enrollments(school_year, center_class);
CREATE INDEX IF NOT EXISTS idx_enroll_student ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_scores_enroll_sem ON student_subject_scores(enrollment_id, school_year, semester);
CREATE INDEX IF NOT EXISTS idx_scores_status ON student_subject_scores(verification_status);
```

---

## 3. Thiết kế Backend CMS Tab Điểm (`?view=cms&tab=scores`) — 4 Chế độ Nhập điểm Linh hoạt

Tại `https://daythemnhantri.com/admin?view=cms&tab=scores`, xây dựng không gian quản lý điểm chuyên nghiệp, đồng bộ tông xanh navy (`#0F2942`) – trắng của Nhân Trí với **4 Sub-tabs thao tác**:

### Sub-tab 1: `📋 Nhập theo Danh sách Lớp (Spreadsheet Grid)`
* **Bộ lọc trên cùng:** Năm học (`2026-2027`) · Lớp Nhân Trí (`LỚP 6A1`, `LỚP 6A2`, `LỚP 7A1`, `LỚP 8A1`, `LỚP 9A1`...) · Học kỳ (`HK1` / `HK2` / `Cả năm`) · Môn học (`Toán học`, `Ngữ văn`, `Khoa học tự nhiên`, `Ngoại ngữ`, `Lịch sử và Địa lí`, `Tin học`, `GDCD`, `Công nghệ`...).
* **Giao diện lưới giống Excel:** Hiển thị danh sách học sinh kèm `Lớp trường (9A8)`, `Trường (LTK / NT / HV)`, `Thời gian học (Đầu năm / Đầu HK2)`, 4 ô `ĐGTX 1..4`, ô `GK`, ô `CK` và cột `TBM` tự động tính ngay khi rời ô (hỗ trợ gõ `8,5` hoặc `8.5`, điều hướng nhanh bằng phím `Tab` / `Enter`).
* **Nút `💾 Lưu toàn bộ lớp` & `📥 Xuất Excel đúng mẫu Nhân Trí`:** Lưu một lần bằng batch SQL vào `student_subject_scores` và tự động tính lại `student_term_summaries`.

### Sub-tab 2: `✏️ Nhập tay Từng Học sinh / Từng Môn`
* Chọn nhanh 1 học sinh theo Tên hoặc Mã HS → hiển thị đầy đủ 8 môn tính điểm + 4 môn nhận xét trong cùng một màn hình (giống hệt bố cục bảng điểm trường) để Giáo viên hoặc Học sinh tự nhập điểm mới nhận, ghi chú điểm yếu cần kèm bù và bấm lưu ngay.
* **Cơ chế phân quyền & duyệt thông minh:**
  * Giáo viên / Admin nhập → `verification_status = 'VERIFIED'`.
  * Học sinh / Phụ huynh tự nhập từ Cổng Học sinh → `verification_status = 'PENDING_VERIFY'` (hiển thị huy hiệu *"Chờ thầy cô đối chiếu"*, GV bấm `✓ Duyệt 1 chạm` trong tab `scores`).

### Sub-tab 3: `📊 Nhập Đồng loạt từ File Excel (.xlsx / .csv)`
* Hỗ trợ tải trực tiếp file mẫu `Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027.xlsx` (đọc đồng thời nhiều sheet `LỚP 6A1` → `LỚP 9A1` ngay trên trình duyệt bằng `xlsx` hoặc parser CSV chuẩn hóa).
* **Quy trình 2 bước an toàn:**
  1. **Bước 1 — Xem trước (Preview):** Tự động ánh xạ 117 cột về 8 môn chuẩn (`MÔN TOÁN` → `toan`, `MÔN VĂN` → `ngu_van`, `MÔN ANH` → `ngoai_ngu`, `MÔN KHTN` → `khtn`, `MÔN CÔNG NGHỆ` → `cong_nghe`, `MÔN TIN HỌC` → `tin_hoc`, `MÔN SỬ - ĐỊA` → `lich_su_dia_li`, `MÔN GDCD` → `gdcd`), chuyển dấu phẩy `,` thành `.`, báo rõ số học sinh tạo mới / cập nhật và cảnh báo lỗi định dạng (nếu có).
  2. **Bước 2 — Xác nhận Ghi D1 (Commit):** Upsert đồng loạt toàn bộ điểm và tính lại Xếp loại Thông tư 22 cho tất cả học sinh.

### Sub-tab 4: `📸 Nhập điểm Qua Chụp Ảnh App Học bạ Trường (Gemini Vision AI OCR)`
* Cho phép **Giáo viên, Học sinh hoặc Phụ huynh** tải lên ảnh chụp màn hình bảng điểm từ App trường chính quy (đúng mẫu `IMG_9690.JPG` — vnEdu / SMAS / CSDL Ngành).
* **Luồng xử lý 3 bước:**
  1. Lưu ảnh gốc vào Cloudflare R2 (`private/gradebooks/{student_code}/{timestamp}.webp`).
  2. Gửi ảnh lên Endpoint `POST /api/scores/ocr-parse` (Cloudflare Worker gọi **Gemini Vision API** với `responseMimeType: "application/json"` và schema cứng):
     * Trích xuất chính xác: `student_name`, `school_class` (ví dụ `9A8`), `school_year` (`2026-2027`), `semester` (`1` hoặc `2`), và mảng `subjects` (`subject_code`, `tx_scores: number[]` tách chuỗi `"10 8.5"` thành `[10, 8.5]`, `gk_score`, `ck_score`, `comment_rating`).
  3. **Màn hình Đối chiếu 2 Cột (Ảnh gốc bên trái ↔ Bảng điểm trích xuất bên phải):** Người dùng kiểm tra, sửa nhanh nếu cần rồi bấm **`✅ Xác nhận Lưu Bảng điểm`**. Hệ thống tự động lưu vào D1 và tính ngay TBM & Xếp loại.

---

## 4. Thiết kế Giao diện Hiển thị "Danh Bạ Điểm / Kết Quả Học Tập" (Đồng bộ Mẫu App Trường & Thương hiệu Nhân Trí)

Trên **Cổng Phụ huynh (`?mode=PARENT`)** và **Cổng Học sinh**, nâng cấp module **Học bạ Online / Kết quả học tập** theo bố cục Mobile-first cực kỳ quen thuộc của `IMG_9690.JPG`, đồng bộ 100% bảng màu Xanh Navy Nhân Trí (`#0F2942` → `#164370`):

1. **Header & Thẻ Học sinh (Student Identity Banner):**
   * Thanh tiêu đề Xanh Navy Nhân Trí: `Kết quả học tập · Nhân Trí` + nút nhanh `📸 Nhập bằng ảnh` (mở luồng OCR).
   * Thẻ Học sinh nổi bật nền xanh dương đậm/navy với Avatar tròn, dòng phụ `Học sinh lớp 9A8 (2026-2027) · THCS Lý Thường Kiệt`, Tên học sinh in đậm lớn (`Đặng Ngọc Ái Vân`), cùng 2 badge nhỏ: `Nhóm Nhân Trí: LỚP 9A1` và `Vào học: Đầu năm`.
2. **2 Thanh Chọn Dropdown Gọn gàng:**
   * Dropdown 1: Lớp & Năm học (`9A8 (2026-2027)`).
   * Dropdown 2: Kỳ học (`Học kỳ 1` · `Học kỳ 2` · `Cả năm`).
3. **Khối BẢNG ĐIỂM 1 — ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ:**
   * Tiêu đề có icon sổ điểm + chữ in đậm `BẢNG ĐIỂM`.
   * Bảng 5 cột sắc nét, dễ đọc trên mọi màn hình điện thoại (không vỡ cột):
     * **Chế độ HK1 / HK2:** `Môn học` | `ĐGTX` | `GK` | `CK` | `TBM`
     * **Chế độ Cả năm:** `Môn học` | `HK1` | `HK2` | `Cả năm` | `Xu hướng`
   * Điểm `GK` và `TBM` in đậm; tự động tô màu nhận diện trực quan (Xanh lá $\ge 8.0$, Xanh navy `6.5–7.9`, Cam `5.0–6.4`, Đỏ `< 5.0` kèm nút `"Nhờ GV Trả bài kèm bù"`).
4. **Khối BẢNG ĐIỂM 2 — ĐÁNH GIÁ BẰNG NHẬN XÉT:**
   * Liệt kê gọn 4 môn nhận xét (`Giáo dục thể chất`, `Nghệ thuật`, `Hoạt động trải nghiệm, hướng nghiệp`, `Giáo dục địa phương`) với huy hiệu `Đ` (Đạt) / `CĐ` (Chưa đạt).
5. **Khối TỔNG KẾT THÔNG TƯ 22 & CHẨN ĐOÁN NHÂN TRÍ:**
   * Hiển thị 3 thẻ KPI nhỏ gọn: **ĐTB các môn**, **Xếp loại Học tập (`Tốt` / `Khá` / `Đạt` / `Chưa đạt`)** và **Điểm cần tập trung tuần này** (tự động chỉ ra 1–2 môn thấp điểm nhất hoặc chưa có đầu điểm).
   * Nút mở nhanh **Chụp ảnh bài kiểm tra / bảng điểm mới** và **Nhắn Zalo Cô Mẫn (`0383.88.45.75`)** để trao đổi lộ trình.

---

## 5. Master Prompt Copy-Paste Trực tiếp Cho Google AI Studio

Đính kèm file `.md` này (cùng ảnh mẫu `IMG_9690.JPG` nếu muốn AI nhìn trực quan layout) vào ứng dụng AI Studio (`https://aistudio.google.com/apps/5e64b26c-7496-48b1-bd94-e7058796e0ef?showAssistant=true&showCode=true`) và dán prompt sau:

```text
Hãy đọc kỹ file đặc tả `nang-cap-he-thong-quan-ly-diem-va-hoc-ba-daythemnhantri-aistudio.md` đính kèm và triển khai trọn bộ phân hệ Quản lý Điểm & Học bạ Online Chuẩn Thông tư 22/2021/TT-BGDĐT đồng bộ với thiết kế xanh navy (#0F2942) – trắng hiện tại của `daythemnhantri.com`:

1. **Database D1 & Engine Tính điểm Thuần TypeScript:**
   - Tạo migration `migrations/0002_scores_gradebook.sql` (không dùng comment `--`, không dùng CTE) gồm các bảng: `score_subjects` (8 môn tính điểm THCS + mở rộng Lý/Hóa/Sinh THPT + 4 môn nhận xét), `student_enrollments` (có `center_class`, `school_class`, `school_code` LTK/NT/HV/BK/THSP, `enrollment_timing` Đầu năm/Đầu HK2...), `student_subject_scores`, `student_term_summaries`, `score_import_batches`.
   - Tạo `src/utils/gradeCalculator.ts` (100% Deterministic, hỗ trợ parse cả dấu phẩy `8,5` và chấm `8.5`):
     * Công thức ĐTB Môn HK chuẩn Thông tư 22: `(sum(tx_scores) + 2*gk + 3*ck) / (tx_scores.length + 5)` làm tròn 1 chữ số thập phân (giữ trống `tbm_score` chính thức nếu chưa có `ck`, chỉ tính `tbm_provisional` phụ).
     * Công thức ĐTB Cả năm: `(tbm_hk1 + 2*tbm_hk2) / 3`.
     * Hàm xếp loại Học tập Thông tư 22 (`Tốt` / `Khá` / `Đạt` / `Chưa đạt`).

2. **Hệ thống API Backend trên Cloudflare Worker:**
   - `GET /api/admin/scores/grid?school_year=&center_class=&semester=&subject_code=` & `POST /api/admin/scores/grid-save` (lưu đồng loạt lưới điểm cả lớp).
   - `GET /api/scores/student/:studentId?school_year=&semester=` & `POST /api/scores/entry` (nhập tay từng môn; tự động gắn `VERIFIED` nếu GV/Admin nhập, `PENDING_VERIFY` nếu Học sinh/PH tự nhập) & `PATCH /api/admin/scores/:id/verify` (GV duyệt 1 chạm).
   - `POST /api/admin/scores/import-excel` (nhận dữ liệu parse từ file `.xlsx`/`.csv` mẫu `Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027.xlsx` hỗ trợ 2 chế độ `preview` và `commit`).
   - `POST /api/scores/ocr-parse` (lưu ảnh chụp màn hình App bảng điểm trường lên R2 `private/gradebooks/`, gọi Gemini Vision API bằng `GEMINI_API_KEY` trích xuất JSON chuẩn gồm `student_name`, `school_class`, `school_year`, `semester`, `subjects[]` tách đúng nhiều điểm ĐGTX như `"10 8.5"` -> `[10, 8.5]`, `gk_score`, `ck_score`, để người dùng đối chiếu trước khi lưu).

3. **Nâng cấp Trang Quản trị Điểm (`?view=cms&tab=scores`):**
   - Triển khai 4 Sub-tabs rõ ràng:
     (1) **Nhập theo Danh sách Lớp (Spreadsheet Grid)** hỗ trợ phím Tab/Enter, tự tính TBM tức thì & xuất Excel chuẩn Nhân Trí;
     (2) **Nhập tay Từng Học sinh / Duyệt điểm HS tự gửi** (kèm danh sách chờ duyệt `PENDING_VERIFY`);
     (3) **Nhập Đồng loạt Excel/CSV** (2 bước Preview -> Commit);
     (4) **Nhập điểm Qua Ảnh Chụp Bảng Điểm Trường (AI OCR)** hiển thị 2 cột đối chiếu Ảnh gốc <-> Bảng điểm trước khi bấm Lưu.

4. **Nâng cấp Giao diện Xem Bảng Điểm / Danh bạ Điểm (Cổng Phụ huynh `?mode=PARENT` & Cổng Học sinh):**
   - Thiết kế chuẩn Mobile-first lấy cảm hứng từ App Kết quả học tập trường chính quy (nhưng đồng bộ 100% tông Xanh Navy `#0F2942` – Trắng của Nhân Trí):
     * Student Hero Card (Avatar, Lớp trường & Trường, Nhóm Nhân Trí, Thời gian vào học) + 2 Dropdown chọn Lớp/Năm học & Học kỳ (`Học kỳ 1`, `Học kỳ 2`, `Cả năm`).
     * **BẢNG ĐIỂM 1 — ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ:** 5 cột `Môn học | ĐGTX | GK | CK | TBM` (khi chọn Cả năm chuyển thành `Môn học | HK1 | HK2 | Cả năm | Xu hướng`), tô màu cảnh báo môn `< 5.0`.
     * **BẢNG ĐIỂM 2 — ĐÁNH GIÁ BẰNG NHẬN XÉT:** 4 môn nhận xét (`Đ` / `CĐ`).
     * Khối **Tổng kết Xếp loại Thông tư 22** + Nút `✏️ Tự nhập điểm mới` và `📸 Chụp ảnh bảng điểm trường (AI OCR)` ngay cho Học sinh và Phụ huynh.

5. **Kiểm tra `npm run build` / TypeScript đảm bảo 0 lỗi và không dùng `window.alert` / `window.confirm`.**
```
