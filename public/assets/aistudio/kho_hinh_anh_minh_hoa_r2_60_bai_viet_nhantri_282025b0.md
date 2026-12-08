# KHO HÌNH ẢNH MINH HỌA ĐỘC BẢN & TÍCH HỢP CLOUDFLARE R2 CHO 60 BÀI VIẾT — DAYTHEMNHANTRI.COM

* **Hệ thống đích:** Trung Tâm Dạy Thêm Học Thêm Nhân Trí (`https://daythemnhantri.com/`, Since 2023)
* **Hạ tầng lưu trữ:** Cloudflare R2 (`R2_MEDIA` → bucket `trungtamnhantri-media`), phục vụ qua Worker endpoint `/api/media/brand-gallery/...` (hoặc `/media/brand-gallery/...`) kèm Edge Cache (`Cache-Control: public, max-age=31536000, immutable`).
* **Hệ nhận diện xuyên suốt:** Tông xanh navy chủ đạo (`#0F2942`), trắng sáng (`#FFFFFF`), gỗ sáng tự nhiên, ánh sáng ban ngày chuẩn sư phạm, đóng **logo chìm nhận dạng `NHÂN TRÍ · daythemnhantri.com`** và dải chân an toàn (`Safe Bottom Bar`).

---

## 1. Bộ 6 Ảnh Minh Họa Độc Bản Chủ Lực (6 Trụ Cột A – F)

Tải 6 ảnh độc bản vừa tạo xuống, đổi tên chuẩn `.webp` (hoặc `.png`) và tải lên phân vùng `public/brand-gallery/` của Cloudflare R2 theo bảng ánh xạ dưới đây:

| Bộ | Trụ cột Nội dung | Đường dẫn Cloudflare R2 (`r2_key`) | Phạm vi Phủ (Ảnh bìa & Chèn trong bài) | Vai trò Chuyển đổi (CRO) |
| :--- | :--- | :--- | :--- | :--- |
| **A** | **1. Triết lý & Cai màn hình** (Bài 01–10) | `public/brand-gallery/A/pillar-a-tap-trung-khong-man-hinh.webp` | Ảnh đại diện & minh họa không gian học sâu không smartphone, nhóm 6–7 HS, cô giáo kèm sát | Xóa nỗi lo con mất tập trung vì điện thoại, khẳng định mô hình sĩ số vàng |
| **B** | **2. Nền tảng Tiểu học & Bán trú** (Bài 11–20) | `public/brand-gallery/B/pillar-b-tieu-hoc-ren-nep-tu-hoc.webp` | Ảnh đại diện & minh họa rèn chữ, nếp tự học Tiểu học chuẩn Thông tư 29, chăm sóc ân cần | Tạo cảm giác an toàn, ấm áp, đúng chuẩn pháp lý cho phụ huynh có con Lớp 1–5 |
| **C** | **3. Bộ môn & Luyện thi** (Bài 21–30) | `public/brand-gallery/C/pillar-c-chuyen-de-hinh-hoc-luyen-thi.webp` | Ảnh đại diện & minh họa lớp Toán Hình học 9, ôn thi Lớp 10, Chuyên Thoại Ngọc Hầu, ĐGNL | Khẳng định năng lực chuyên môn sâu của đội ngũ giáo viên bộ môn |
| **D** | **4. Chuyển đổi số & AI** (Bài 31–40) | `public/brand-gallery/D/pillar-d-hoc-ba-online-ai.webp` | Ảnh đại diện & minh họa giáo viên quét bài kiểm tra giấy lên Học bạ Online AI | Chứng minh công nghệ là "trợ lý của thầy cô", minh bạch từng lỗ hổng kiến thức |
| **E** | **5. Văn hóa & Gia đình** (Bài 41–50) | `public/brand-gallery/E/pillar-e-gia-dinh-dong-hanh-tien-bo.webp` | Ảnh đại diện & minh họa thầy cô – phụ huynh – học sinh cùng xem biểu đồ kết quả tiến bộ | Chạm cảm xúc tự hào của gia đình, thúc đẩy đăng ký học thử & giữ chỗ |
| **F** | **6. Học liệu & Công nghệ Độc bản** (Bài 51–60) | `public/brand-gallery/F/pillar-f-stem-arduino-robotics.webp` | Ảnh đại diện & minh họa phòng Lab Arduino – Robotics, Lập trình, Video & Lộ trình Kép | Tạo điểm khác biệt độc bản tại Long Xuyên so với lớp dạy thêm truyền thống |

### Lệnh Upload nhanh lên Cloudflare R2 (`wrangler`)

```bash
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/A/pillar-a-tap-trung-khong-man-hinh.webp --file=./pillar-a.webp --content-type=image/webp
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/B/pillar-b-tieu-hoc-ren-nep-tu-hoc.webp --file=./pillar-b.webp --content-type=image/webp
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/C/pillar-c-chuyen-de-hinh-hoc-luyen-thi.webp --file=./pillar-c.webp --content-type=image/webp
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/D/pillar-d-hoc-ba-online-ai.webp --file=./pillar-d.webp --content-type=image/webp
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/E/pillar-e-gia-dinh-dong-hanh-tien-bo.webp --file=./pillar-e.webp --content-type=image/webp
wrangler r2 object put trungtamnhantri-media/public/brand-gallery/F/pillar-f-stem-arduino-robotics.webp --file=./pillar-f.webp --content-type=image/webp
```

---

## 2. Chiến lược Chèn Ảnh Xuyên suốt 60 Bài viết (Tối ưu Tỷ lệ Chuyển đổi)

Để 60 bài viết không bị thành "bức tường chữ" và tăng tối đa độ tin cậy khi phụ huynh đọc trên điện thoại, mỗi bài viết trên `daythemnhantri.com` áp dụng bố cục hình ảnh **2 lớp đồng bộ**:

1. **Lớp 1 — Ảnh đại diện đầu bài (`cover_r2_key`):**
   * Hiển thị ngay trên thẻ bài viết ngoài trang chủ và đầu trang chi tiết bài viết (tỷ lệ `16:9`, bo góc chuẩn, đóng **Watermark chìm Logo Nhân Trí** ở góc trên trái + **Dải nhận diện xanh navy `#0F2942`** ở chân ảnh).
   * Dùng ảnh chủ lực của đúng Trụ cột (`A` → `F`) làm ảnh mặc định ngay lập tức, đồng thời hỗ trợ Admin thay ảnh riêng từng bài (`A-01.webp` ... `F-60.webp`) trong CMS tab `content` bất cứ lúc nào.
2. **Lớp 2 — Ảnh minh họa chèn chéo trong thân bài (giữa Mục 2 và Mục 3):**
   * Chèn ảnh minh họa chéo theo ngữ cảnh nội dung kèm **Chú thích tăng uy tín (Caption)** và **Micro-CTA**:
     * **Bài Trụ cột 1 (01–10):** Chèn ảnh Bộ **A** (không gian học sâu) và chèn chéo Bộ **E** (gắn kết gia đình) hoặc Bộ **F** (bài 10 — làm chủ công nghệ).
     * **Bài Trụ cột 2 (11–20):** Chèn ảnh Bộ **B** (Tiểu học rèn nền tảng) và chèn chéo Bộ **A** (bài 16–20 — chuyển cấp Lớp 6).
     * **Bài Trụ cột 3 (21–30):** Chèn ảnh Bộ **C** (lớp chuyên đề Hình học/Luyện thi) và chèn chéo Bộ **D** (bài 25, 28, 30 — phân tích lỗi sai bằng Học bạ AI).
     * **Bài Trụ cột 4 (31–40):** Chèn ảnh Bộ **D** (Học bạ Online AI) và chèn chéo Bộ **E** (bài 33, 39 — báo cáo gia đình & chuẩn mực sư phạm).
     * **Bài Trụ cột 5 (41–50):** Chèn ảnh Bộ **E** (phụ huynh & thầy cô đồng hành) và chèn chéo Bộ **A/C** (bài 41, 45 — ca trả bài & ôn thi khoa học).
     * **Bài Trụ cột 6 (51–60):** Chèn ảnh Bộ **F** (phòng Lab STEM/Robotics) và chèn chéo Bộ **D** (bài 51, 52, 57 — vòng lặp khép kín Kho đề + AI + Trả bài).

---

## 3. Cơ chế Đóng Logo Chìm Nhận Dạng Tự Động (Brand Watermark + Safe Bottom Bar)

Để đảm bảo **mọi ảnh** (cả 6 ảnh độc bản chủ lực lẫn ảnh chụp thực tế tại Cơ sở 1 & Cơ sở 2 do giáo viên tải lên sau này) đều có **logo chìm nhận dạng Trung Tâm Nhân Trí** sắc nét, đồng bộ và không thể bị copy cắt ghép mất thương hiệu:

1. **Thành phần Frontend `<BrandedArticleImage />`:**
   * Hiển thị ảnh từ Cloudflare R2 (`/api/media/...`) với khung `aspect-video` (`16:9`), `loading="lazy"`, tự động fallback về ảnh chủ lực của Trụ cột (`pillar-a` ... `pillar-f`) nếu bài viết chưa tải ảnh riêng.
   * Phủ lớp **Watermark chìm bán trong suốt (`opacity-35`, `pointer-events-none`, `select-none`)** lặp nhẹ hoặc đặt góc trên trái: huy hiệu `NHÂN TRÍ · SINCE 2023` + badge tên Trụ cột.
   * Phủ **Safe Bottom Bar (`#0F2942/90`)** tinh gọn ở mép dưới khi cần chế độ chia sẻ/thẻ bài viết: `daythemnhantri.com · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên · Zalo Cô Mẫn: 0383.88.45.75`.
2. **Tiện ích Đóng Logo Chìm trực tiếp vào File ảnh (Canvas Client-side) trong CMS Tab `content`:**
   * Khi Admin upload ảnh mới lên R2 từ `?view=cms&tab=content`, trình duyệt tự động vẽ (bake) **logo chìm bán trong suốt `NHÂN TRÍ · daythemnhantri.com`** lên ảnh bằng HTML5 Canvas API, chuyển sang định dạng **WebP (`quality: 0.85`, max-width `1600px`)** rồi mới gửi lên `R2_MEDIA`. Nhờ vậy ảnh lưu trên Cloudflare R2 vừa siêu nhẹ, tải nhanh trên 4G, vừa có sẵn logo chìm vĩnh viễn kể cả khi người dùng tải ảnh về máy hoặc chia sẻ lên Facebook/Zalo.

---

## 4. Master Prompt Nạp Vào Google AI Studio Để Tích Hợp Trọn Bộ

Đính kèm file `.md` này (cùng 6 ảnh chủ lực Bộ A–F vừa tạo) vào ứng dụng AI Studio (`https://aistudio.google.com/apps/5e64b26c-7496-48b1-bd94-e7058796e0ef?showAssistant=true&showCode=true`) và dán prompt sau:

```text
Hãy đọc file `kho-hinh-anh-minh-hoa-r2-60-bai-viet-nhantri.md` đính kèm và triển khai trọn bộ hệ thống Kho Hình Ảnh Minh Họa Độc Bản trên hạ tầng Cloudflare R2 cho 60 bài viết của `daythemnhantri.com`:

1. **Route phục vụ ảnh Cloudflare R2 (`R2_MEDIA`) với Fallback thông minh theo Trụ cột:**
   - Tạo/nâng cấp endpoint `GET /api/media/*` (và `/media/*`) trên Cloudflare Worker đọc từ `env.R2_MEDIA`.
   - Khi một bài viết yêu cầu `public/brand-gallery/{A..F}/{A-01..F-60}.webp`: ưu tiên trả đúng ảnh riêng của bài đó nếu đã tồn tại trên R2; nếu chưa có ảnh riêng, tự động fallback về ảnh chủ lực của đúng Trụ cột (`public/brand-gallery/A/pillar-a-tap-trung-khong-man-hinh.webp` ... `F/pillar-f-stem-arduino-robotics.webp`) kèm header `Cache-Control: public, max-age=86400`.

2. **Tạo Component `<BrandedArticleImage />` (Logo chìm nhận dạng & Tăng chuyển đổi):**
   - Dùng thống nhất cho cả **Ảnh đại diện bài viết** (Card danh sách + Hero đầu bài) và **Ảnh minh họa chèn giữa nội dung bài viết**.
   - Tự động hiển thị lớp nhận diện tinh tế: badge góc trên trái `NHÂN TRÍ · SINCE 2023` (kèm tên Trụ cột), watermark chìm bán trong suốt `daythemnhantri.com` không thể bôi đen/kéo thả, và caption chữ nghiêng giàu giá trị sư phạm + liên kết nhanh tới Dự toán 30s / Zalo Cô Mẫn (`0383.88.45.75`).

3. **Tự động chèn ảnh minh họa vào đúng vị trí chuyển đổi trong thân 60 bài viết:**
   - Trong trình render bài viết chi tiết (`ArticleDetail`), ngoài ảnh đại diện đầu bài (`cover_r2_key`), tự động chèn 1 khối `<BrandedArticleImage />` minh họa chéo theo ngữ cảnh vào giữa Mục 2 và Mục 3 của nội dung bài viết (kèm chú thích chuyên môn đúng chủ đề trụ cột) để tạo nhịp đọc thoáng mắt trên mobile và tăng uy tín thương hiệu.

4. **Tích hợp Công cụ Upload R2 Tự động Đóng Logo Chìm & Nén WebP trong CMS (`?view=cms&tab=content`):**
   - Khi Admin chọn ảnh tải lên cho bất kỳ bài viết nào trong 60 bài (hoặc cập nhật 6 ảnh chủ lực Bộ A–F), dùng HTML5 Canvas API trên trình duyệt để tự động:
     (a) Resize về tỷ lệ `16:9` (tối đa `1600×900px`),
     (b) Đóng logo chìm bán trong suốt `NHÂN TRÍ · daythemnhantri.com` (góc dưới phải + watermark trung tâm siêu mờ `opacity: 0.12` tùy chọn bật/tắt),
     (c) Nén thành định dạng `image/webp` chất lượng 85% rồi upload trực tiếp lên `R2_MEDIA` qua `POST /api/admin/media/upload`.

5. **Kiểm tra build & TypeScript (`npm run build`) đảm bảo 0 lỗi, giao diện tông xanh navy `#0F2942` – trắng đồng nhất trên cả Desktop và Mobile.**
```
