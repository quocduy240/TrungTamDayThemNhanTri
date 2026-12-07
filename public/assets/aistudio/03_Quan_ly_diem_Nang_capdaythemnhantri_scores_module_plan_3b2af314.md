# ĐẶC TẢ TÍCH HỢP CHUYÊN SÂU: MODULE QUẢN LÝ ĐIỂM & HỌC BẠ ĐỒNG BỘ TRƯỜNG CHÍNH QUY — DAYTHEMNHANTRI.COM

Tài liệu này là bản đặc tả kỹ thuật chuyên sâu để nạp vào **Google AI Studio**, tích hợp liền mạch **Module Quản lý Điểm & Học bạ Online AI** giữa Frontend (`Cổng Học sinh`, `Cổng Phụ huynh ?mode=PARENT`, `Cổng Giáo viên`) và Backend (`https://daythemnhantri.com/admin?view=cms&tab=scores`) trên hạ tầng **Cloudflare D1 + KV + R2 + Gemini Vision**.

---

## HƯỚNG DẪN THỰC THI CHO AI STUDIO (MASTER PROMPT CONTEXT)

> **Vai trò:** Bạn là Senior Full-Stack & AI Engineer (React + Cloudflare Workers + D1/KV/R2 + Gemini Vision). Hãy tích hợp Module Quản lý Điểm chuẩn **Thông tư 22/2021/TT-BGDĐT** vào hệ thống `daythemnhantri.com` theo đúng 5 Bước tuần tự dưới đây.
>
> **Nguyên tắc tích hợp bắt buộc:**
> 1. **Đồng nhất 3 nguồn dữ liệu:** App điểm trường chính quy (`Môn học | ĐGTX | GK | CK | TBM`, 8 môn điểm số + 4 môn nhận xét `Đ/CĐ`), File sổ điểm Excel hiện hành (`Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027.xlsx`), và Hệ thống điểm nội bộ tại Nhân Trí.
> 2. **Ưu tiên điểm thật tại trường:** Khi học sinh/phụ huynh tải ảnh bảng điểm trường từ smartphone, hệ thống dùng **Gemini Vision** trích xuất JSON, tự động đối chiếu với điểm nhập tay trong **Cloudflare D1**. Nếu có sai lệch, **tự động ưu tiên điểm thật tại trường** làm giá trị chính thức, đồng thời lưu vết bản ghi cũ và bật cờ cảnh báo sai lệch tại `admin?view=cms&tab=scores`.
> 3. **Vòng lặp khép kín (Closed-Loop Intervention):** Điểm `< 5.0` hoặc tụt `>= 1.5` điểm phải tự động kích hoạt gợi ý kèm bù cho **Tổ Giáo viên Trả bài** và gắn ngay bài luyện từ **Thư viện Đề thi chuẩn / Bài soạn riêng (R2)** vào **Checklist Học sinh**.

---

## BƯỚC 1: CHUẨN HÓA SCHEMA CLOUDFLARE D1 & TỪ ĐIỂN ÁNH XẠ MÔN HỌC

### 1.1. Từ điển Chuẩn hóa Môn học (Mapping App Trường ↔ Excel ↔ D1)
Khởi tạo bảng ánh xạ cố định để không bao giờ tạo trùng hoặc sai tên môn khi OCR ảnh hoặc Import Excel:

| `subject_code` | Tên chuẩn hiển thị (App Trường) | Tên cột trong Excel Nhân Trí | `eval_type` |
| :--- | :--- | :--- | :--- |
| `TOAN` | Toán học | `MÔN TOÁN` | `NUMERIC` |
| `VAN` | Ngữ văn | `MÔN VĂN` | `NUMERIC` |
| `ANH` | Ngoại ngữ | `MÔN ANH` | `NUMERIC` |
| `KHTN` | Khoa học tự nhiên | `MÔN KHTN` | `NUMERIC` |
| `SU_DIA` | Lịch sử và Địa lí | `MÔN SỬ - ĐỊA` | `NUMERIC` |
| `TIN` | Tin học | `MÔN TIN HỌC` | `NUMERIC` |
| `CONG_NGHE` | Công nghệ | `MÔN CÔNG NGHỆ` | `NUMERIC` |
| `GDCD` | GDCD | `MÔN GDCD` | `NUMERIC` |
| `GDTC` | Giáo dục thể chất | *(Mới bổ sung)* | `QUALITATIVE` (`Đ` / `CĐ`) |
| `NGHE_THUAT` | Nghệ thuật | *(Mới bổ sung)* | `QUALITATIVE` (`Đ` / `CĐ`) |
| `DIA_PHUONG` | Nội dung giáo dục của địa phương | *(Mới bổ sung)* | `QUALITATIVE` (`Đ` / `CĐ`) |
| `TRAI_NGHIEM` | Hoạt động trải nghiệm, hướng nghiệp | *(Mới bổ sung)* | `QUALITATIVE` (`Đ` / `CĐ`) |

### 1.2. Các bảng D1 bổ sung (`migrations/0002_scores_module.sql`)
1. **`school_scores`** *(Bảng điểm chính quy tại trường — trục trung tâm)*:
   - `id`, `student_code`, `academic_year` (`2026-2027`), `semester` (`HK1` | `HK2`), `school_class` (`6A10`, `9A5`...), `subject_code`, `eval_type` (`NUMERIC` | `QUALITATIVE`)
   - `dgtx_json` (`TEXT` — mảng JSON điểm số hoặc mảng `["Đ", "Đ"]`, hỗ trợ tối đa 4–6 cột)
   - `gk_val` (`TEXT` — số thập phân hoặc `"Đ"`/`"CĐ"`), `ck_val` (`TEXT`), `tbm_val` (`TEXT`), `tbm_is_provisional` (`INTEGER` — `1` nếu chưa có `CK`, hiển thị nhãn *Tạm tính* hoặc để trống theo tùy chọn)
   - `source_priority` (`SCHOOL_OCR` | `TEACHER_MANUAL` | `EXCEL_IMPORT`)
   - `has_conflict` (`INTEGER DEFAULT 0`), `conflict_summary` (`TEXT`), `evidence_r2_key` (`TEXT`), `ocr_confidence` (`REAL`), `updated_at`
2. **`center_practice_scores`** *(Điểm luyện đề & trả bài tại Nhân Trí — lớp đối chiếu tiến bộ)*:
   - `id`, `student_code`, `subject_code`, `exam_library_id` (liên kết Kho Đề thi R2), `score` (`REAL`), `ai_mistake_tags_json`, `teacher_note`, `tested_at`
3. **`score_audit_logs`** *(Nhật ký đối soát — chống mất dữ liệu nhập tay cũ)*:
   - `id`, `school_score_id`, `student_code`, `subject_code`, `semester`, `old_source`, `old_payload_json`, `new_source`, `new_payload_json`, `diff_fields_json`, `resolved_by`, `resolved_at`, `created_at`
4. **`intervention_alerts`** *(Cảnh báo kèm bù tự động)*:
   - `id`, `student_code`, `subject_code`, `trigger_reason` (`BELOW_5` | `DROP_1_5`), `trigger_score` (`REAL`), `suggested_exam_id`, `suggested_prep_id`, `status` (`OPEN` | `ASSIGNED_TO_TRA_BAI` | `COMPLETED`), `assigned_teacher_id`, `created_at`

### 1.3. Chuẩn hóa Số thập phân & Công thức Thông tư 22
- Viết hàm `parseVnScore(raw)`: tự động chuyển dấu phẩy kiểu Excel (`"3,5"`, `"8,3"`, `"10,0"`) và dấu chấm App trường (`"4.5"`, `"9.8"`) thành số thực `0.0 – 10.0`.
- Công thức tính `TBM` chuẩn Thông tư 22/2021/TT-BGDĐT (khi có đủ `ĐGTX`, `GK`, `CK`):
  - `TBM = (sum(ĐGTX) + 2 * GK + 3 * CK) / (count(ĐGTX) + 5)`, làm tròn 1 chữ số thập phân.
  - Khi chưa có `CK`, giữ trống ô `TBM` (giống app trường) hoặc hiển thị tooltip *Điểm tạm tính* khi hover để phụ huynh theo dõi xu hướng sớm.

---

## BƯỚC 2: GIAO DIỆN FRONTEND "KQ HỌC TẬP" CHUẨN NHƯ APP TRƯỜNG

Áp dụng đồng bộ trong **Cổng Học sinh** và **Cổng Phụ huynh (`?mode=PARENT`)** với thiết kế **Mobile-First**:

1. **Header Định danh & Bộ lọc:**
   - Thẻ xanh dương bo tròn góc trên: Avatar học sinh + `Học sinh lớp {{school_class}} ({{academic_year}})` + **Họ và tên** + Huy hiệu cơ sở/nhóm lớp tại Nhân Trí (ví dụ: `Lớp 6A1 · LTK`).
   - 2 Dropdown chọn nhanh: **Lớp / Năm học** (`6A10 (2026-2027)`) và **Học kỳ** (`Học kỳ 1` / `Học kỳ 2` / `Cả năm`).
2. **Nút hành động chính (Sticky CTA cho Học sinh & Phụ huynh):**
   - Nút **`Chụp / Tải ảnh bảng điểm từ trường`** (hỗ trợ `<input type="file" accept="image/*" capture="environment">` mở thẳng camera smartphone hoặc chọn ảnh chụp màn hình từ thư viện).
   - Huy hiệu trạng thái bên cạnh: `Đã đồng bộ bảng điểm trường` (xanh lá) hoặc `Vừa cập nhật từ ảnh trường — Chờ GV đối soát` (vàng cam).
3. **Hiển thị 2 Bảng điểm chuẩn:**
   - **Bảng 1 — ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ (8 môn):** Cột `Môn học | ĐGTX | GK | CK | TBM`. Các cột `ĐGTX` hiển thị cách nhau bởi khoảng trắng (`8  6`, `10  10  10`). Mọi điểm `< 5.0` tự động tô **đỏ đậm**; ô vừa được cập nhật từ ảnh trường (có sai lệch so với điểm nhập tay trước đó) hiển thị chấm cam nhỏ kèm chú thích khi bấm vào.
   - **Bảng 2 — ĐÁNH GIÁ BẰNG NHẬN XÉT (4 môn):** Cột `Môn học | ĐGTX | GK | CK | TBM` hiển thị `Đ` / `CĐ`.
4. **Tab phụ ngay bên dưới — "Tiến bộ tại Nhân Trí":**
   - Hiển thị biểu đồ đường đối chiếu giữa **Điểm tại trường** và **Điểm luyện đề / Trả bài 1-1 tại Nhân Trí**, kèm các bài tập từ *Thư viện Đề thi* & *Bài soạn riêng* đang được giao riêng cho môn có điểm thấp.

---

## BƯỚC 3: LUỒNG UPLOAD ẢNH SMARTPHONE → GEMINI VISION → ĐỐI CHIẾU & ƯU TIÊN ĐIỂM TRƯỜNG

Xây dựng endpoint `POST /api/scores/upload-school-report` trên Cloudflare Worker:

1. **Lưu ảnh gốc lên R2:** Upload file ảnh vào `R2_MEDIA` tại `private/gradebooks/{student_code}/{academic_year}_{semester}_{timestamp}.jpg`.
2. **Gọi Gemini Vision (`GEMINI_API_KEY`) với Structured Output (`responseSchema`):**
   - Yêu cầu Gemini đọc ảnh chụp màn hình app kết quả học tập, trích xuất chính xác:
     - `detected_student_name`, `detected_class`, `detected_semester` (`HK1` | `HK2`)
     - `confidence_overall` (`0.0 – 1.0`)
     - `numeric_subjects`: mảng `{ subject_code, dgtx: number[], gk: number | null, ck: number | null, tbm: number | null, confidence: number }`
     - `qualitative_subjects`: mảng `{ subject_code, dgtx: string[], gk: string | null, ck: string | null, tbm: string | null }`
3. **Kiểm tra An toàn & Danh tính (Identity Guard):**
   - Dùng bộ chuẩn hóa tiếng Việt không dấu để so khớp `detected_student_name` và `detected_class` với học sinh đang đăng nhập. Nếu khác biệt lớn, trả về trạng thái `NAME_MISMATCH` để Frontend hỏi xác nhận trước khi lưu.
   - Nếu `confidence_overall < 0.85` hoặc ảnh mờ không đọc được chữ số, lưu vào hàng đợi `NEEDS_MANUAL_REVIEW` tại `tab=scores` và báo học sinh chụp lại rõ hơn (không ghi đè mù quáng).
4. **Thuật toán Đối chiếu Sai lệch & Ưu tiên Điểm thật tại Trường:**
   - Với từng môn học trong ảnh (`subject_code`), truy vấn bản ghi hiện tại trong `school_scores` (nếu có từ `TEACHER_MANUAL` hoặc `EXCEL_IMPORT`).
   - So sánh từng phần tử: `dgtx`, `gk`, `ck`.
   - **Trường hợp A — Trùng khớp:** Cập nhật `evidence_r2_key`, giữ `has_conflict = 0`.
   - **Trường hợp B — Có sai lệch hoặc có điểm mới hơn trên ảnh trường:**
     - **Ưu tiên điểm thật tại trường:** Ghi đè giá trị từ `SCHOOL_OCR` vào `school_scores`, set `source_priority = 'SCHOOL_OCR'`, tính lại `tbm_val`.
     - **Lưu vết & Bật cờ cảnh báo:** Ghi bản ghi đầy đủ vào `score_audit_logs` (`old_payload_json` vs `new_payload_json`, `diff_fields_json`), đồng thời set `has_conflict = 1` và `conflict_summary` (ví dụ: `"Toán GK: Nhập tay 7.0 → Ảnh trường 6.0"`) để báo ngay cho Giáo viên/Admin.
5. **Kích hoạt Tự động Vòng lặp Kèm bù (Closed-Loop Trigger):**
   - Quét các môn vừa cập nhật: nếu có bất kỳ con điểm `< 5.0` hoặc giảm `>= 1.5` điểm so với lần trước → tự động INSERT vào `intervention_alerts`, đồng thời gắn 1 đề luyện tập phù hợp từ `exam_library` và 1 bài soạn từ `lesson_preps` vào Checklist của học sinh đó.

---

## BƯỚC 4: NÂNG CẤP BACKEND QUẢN LÝ ĐIỂM (`https://daythemnhantri.com/admin?view=cms&tab=scores`)

Thiết kế lại toàn diện `tab=scores` để xử lý cả 3 tác vụ: **Đối soát sai lệch**, **Nhập điểm nhanh theo lớp**, và **Import từ Excel hiện hành**.

1. **Thanh Cảnh báo Sai lệch & Hàng đợi Kèm bù (Top Action Bar):**
   - Badge đỏ/cam: **`X Sai lệch điểm từ ảnh trường cần đối soát`** (bấm để lọc nhanh chỉ các dòng `has_conflict = 1`).
   - Badge tím: **`Y Học sinh có điểm dưới 5.0 cần xếp ca kèm bù`**.
2. **Modal Đối soát Sai lệch 3 Cột (Side-by-Side Reconciliation):**
   - **Cột trái:** Ảnh chụp bảng điểm thật load trực tiếp từ R2 (hỗ trợ phóng to/zoom).
   - **Cột giữa:** Bảng so sánh chi tiết từng môn (`Điểm nhập tay cũ` vs `Điểm trường AI đọc được` — tô sáng ô khác biệt).
   - **Cột phải:** 2 nút xử lý nhanh: **`Xác nhận đúng theo ảnh trường`** (tắt cờ `has_conflict = 0`, giữ nguyên điểm trường đã đồng bộ) hoặc **`Sửa lại thủ công`** (nếu ảnh mờ làm AI đọc nhầm 1 con số), kèm nút **`Giao bài kèm bù cho Tổ Trả bài`**.
3. **2 Chế độ Xem linh hoạt trên `tab=scores`:**
   - **Chế độ "Bảng lớp kiểu Excel":** Chọn lớp tại trung tâm (`6A1`, `6A2`, `7A1`, `8A1`, `9A1`) → hiển thị lưới nhập điểm nhanh theo từng môn và học kỳ (`ĐGTX 1..4 | GK | CK | ĐTB`), hỗ trợ phím Tab/Enter như Excel.
   - **Chế độ "Hồ sơ Học bạ 1 học sinh":** Bấm vào tên học sinh bất kỳ để xem giao diện 2 bảng giống hệt App trường kèm lịch sử thay đổi (`score_audit_logs`) và ảnh chứng từ R2.
4. **Công cụ Import Excel 1 chạm (`Theo doi diem cac Mon-*.xlsx`):**
   - Cho phép Ban Học vụ tải thẳng file `.xlsx` hiện tại lên `tab=scores`; hệ thống tự động đọc các sheet (`LỚP 6A1`, `LỚP 7A1`...), chuẩn hóa tên học sinh/trường (`LTK`, `NT`, `HV`), chuyển dấu phẩy thành dấu chấm, bỏ qua các tiêu đề lỗi copy-paste ở dòng 2 và nạp sạch vào bảng `school_scores` trên Cloudflare D1.

---

## BƯỚC 5: CHECKLIST NGHIỆM THU MODULE ĐIỂM

1. **Import Excel:** Import thành công file `Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027.xlsx` lên D1; Vũ Minh Hoàng (`6A10 - LTK`) và Nguyễn Mai Anh (`9A5 - NT`) hiển thị đủ thông tin và điểm số.
2. **Giao diện chuẩn App trường:** Trên màn hình smartphone, tài khoản học sinh và phụ huynh hiển thị đủ 2 bảng (8 môn điểm số + 4 môn `Đ/CĐ`), điểm `< 5.0` tô đỏ đậm.
3. **Upload ảnh & Sai lệch:** Tải ảnh bảng điểm có điểm khác với dữ liệu nhập tay → D1 tự động cập nhật theo điểm ảnh trường, `score_audit_logs` lưu lại số cũ, `https://daythemnhantri.com/admin?view=cms&tab=scores` hiện ngay cảnh báo sai lệch kèm ảnh gốc R2 để đối soát.
4. **Closed-Loop Kèm bù:** Khi cập nhật điểm Ngoại ngữ `4.5` (`< 5.0`), hệ thống tự động tạo `intervention_alert` cho Tổ Giáo viên Trả bài và gắn đề ôn tập Ngoại ngữ vào Checklist của học sinh.
