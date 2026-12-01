# Giai Đoạn 4: Gia Cố Bảo Mật Tối Ưu Trên Cloudflare & Nghiệm Thu Go-Live 12 Điểm

**Mục tiêu giai đoạn này:** Bật tối đa các lớp phòng thủ miễn phí của Cloudflare (SSL/TLS, HSTS, WAF Custom Rules, Rate Limiting, Bot Fight Mode, DNSSEC, Email DNS) bảo vệ `daythemnhantri.com`, và thực hiện nghiệm thu đầy đủ 12 điểm trước khi thông báo chính thức đến Giáo viên, Phụ huynh và Học sinh.

> ⏱️ Thời gian dự kiến: 20 phút.

---

## Bước 4.1 — Cấu Hình SSL/TLS & Mã Hóa Đường Truyền

Mở **Cloudflare Dashboard** → chọn tên miền **`daythemnhantri.com`**:

1. **SSL/TLS → Overview**:
   - Chọn chế độ mã hóa **`Full (strict)`**.
2. **SSL/TLS → Edge Certificates**:
   - **Always Use HTTPS**: `ON`
   - **HTTP Strict Transport Security (HSTS)**: Bấm Enable → `Max-Age: 6 months (15552000s)` hoặc `12 months`, bật `Include subdomains`, bật `No-Sniff Header`.
   - **Minimum TLS Version**: **`TLS 1.2`** (chặn các chuẩn TLS 1.0/1.1 cũ kém an toàn).
   - **TLS 1.3**: `ON`
   - **Automatic HTTPS Rewrites**: `ON`

---

## Bước 4.2 — Thiết Lập Tường Lửa WAF Custom Rules (Miễn Phí 5 Luật)

Vào **Security → WAF → Custom rules → Create rule** và tạo 3 luật bảo mật trọng yếu sau (vẫn còn dư 2 luật dự phòng trên gói Free):

### Luật 1 — Bảo vệ các cổng đăng nhập khỏi dò mật khẩu / bot nước ngoài (Managed Challenge)
- **Rule name**: `Challenge Non-VN Auth Endpoints`
- **Expression (bấm Edit expression và dán):**
  ```text
  (http.request.uri.path in {"/api/v1/auth/admin-login" "/api/v1/auth/admin-claim" "/api/v1/auth/parent-phone-login" "/api/v1/auth/student-login"}) and (ip.geoip.country ne "VN")
  ```
- **Action**: `Managed Challenge` *(người dùng Việt Nam vào tức thì không gặp captcha; truy cập đáng ngờ từ nước ngoài phải vượt xác minh Cloudflare)*.

### Luật 2 — Bảo vệ endpoint khôi phục & chẩn đoán hệ thống
- **Rule name**: `Guard System Admin Endpoints`
- **Expression:**
  ```text
  (starts_with(http.request.uri.path, "/api/v1/system/") or starts_with(http.request.uri.path, "/api/v1/rbac/")) and (not any(http.request.headers["authorization"][*] contains "Bearer "))
  ```
- **Action**: `Block` *(chặn ngay ở tầng Edge mọi request quét dò không có Bearer Token trước khi chạm tới Worker)*.

### Luật 3 — Chặn bot cào dữ liệu & kiểm tra lỗ hổng phổ biến
- **Rule name**: `Block Malicious Scanners`
- **Expression:**
  ```text
  (http.request.uri.path contains ".env") or (http.request.uri.path contains "wp-login") or (http.request.uri.path contains "wp-admin") or (http.request.uri.path contains "phpmyadmin") or (http.request.uri.path contains ".git")
  ```
- **Action**: `Block`

---

## Bước 4.3 — Cấu Hình Rate Limiting Rule & Bot Protection (Gói Free)

1. Vào **Security → WAF → Rate limiting rules → Create rule** (Gói Free cho phép 1 luật rất mạnh):
   - **Rule name**: `Rate Limit Auth & AI API`
   - **Expression:**
     ```text
     (starts_with(http.request.uri.path, "/api/v1/auth/")) or (starts_with(http.request.uri.path, "/api/v1/ai/"))
     ```
   - **When rate exceeds**: `20 requests` per `10 seconds` (tính theo IP)
   - **Action**: `Block` trong `10 seconds` *(kết hợp với KV Rate Limiter bên trong Worker tạo phòng thủ 2 lớp)*.
2. Vào **Security → Bots**:
   - Bật **Bot Fight Mode**: `ON`.
   - Bật **Block AI Scrapers and Crawlers** (nếu muốn chống bot AI cào nội dung đề thi của trung tâm).

---

## Bước 4.4 — Bảo Vệ DNS & Uy Tín Tên Miền (`daythemnhantri.com`)

1. Vào **DNS → Settings**:
   - Bật **DNSSEC** (sau đó dán bản ghi `DS` sang nhà đăng ký tên miền nơi bạn mua `daythemnhantri.com`).
2. Vào **DNS → Records** (nếu tên miền không dùng để gửi email trực tiếp, thêm 2 bản ghi TXT chống giả mạo email lừa đảo mạo danh `daythemnhantri.com`):
   - Type `TXT`, Name `@`, Content: `v=spf1 -all` *(chỉ áp dụng nếu trung tâm chỉ dùng Gmail `@gmail.com` để gửi thư)*.
   - Type `TXT`, Name `_dmarc`, Content: `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;`
3. Vào **Caching → Configuration**:
   - **Browser Cache TTL**: `Respect Existing Headers` *(Worker đã tự gán `Cache-Control: public, max-age=31536000, immutable` cho `/assets/*` và `no-store` cho API nhạy cảm)*.

---

## Bước 4.5 — Danh Sách Nghiệm Thu Go-Live 12 Điểm Trên `https://daythemnhantri.com`

Hãy kiểm tra lần lượt từng mục trên trình duyệt (cả máy tính và điện thoại):

| STT | Hạng mục kiểm thử | Kết quả đạt chuẩn | Trạng thái |
| :---: | :--- | :--- | :---: |
| 1 | Trang chủ khách vãng lai (`https://daythemnhantri.com`) | Mở nhanh, mặc định chế độ Khách hàng mới, không lộ TKB/SĐT nội bộ, không còn nút Demo/Mockdata | [ ] |
| 2 | Header bảo mật Edge | Có `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff` | [ ] |
| 3 | Đăng nhập **SuperAdmin Gmail** (`duyweb5@gmail.com`) | Vào thẳng CMS, thấy đủ mục Hệ thống, Tài chính, RBAC D1, Chẩn đoán hạ tầng | [ ] |
| 4 | Đăng nhập **Admin Gmail** (`lethituman2021@gmail.com` / `trungtamnhantri2026@gmail.com`) | Vào CMS, sửa được Học sinh/GV/TKB/Nội dung; bị khóa mục SuperAdmin-only | [ ] |
| 5 | Đăng nhập **Giáo viên Gmail** | Vào Cổng Giáo viên, xem đúng TKB cá nhân, cập nhật lịch rảnh/bận, kết nối Google Drive readonly, **không thấy** tab Tài chính & Quản trị hệ thống | [ ] |
| 6 | Đăng nhập **Phụ huynh bằng SĐT + PIN** | Xem đúng học bạ, chuyên cần, học phí VietQR của con mình; không xem được học sinh khác | [ ] |
| 7 | Đăng nhập **Học sinh bằng Mã HS** | Vào lớp học, xem TKB, thử **Nhập điểm bằng ảnh chụp smartphone** (nén trắng đen → AI bóc tách CSV → lưu ảnh R2) | [ ] |
| 8 | Phân quyền Gmail trên **Cloudflare D1** | Thử thêm 1 lời mời Gmail trong CMS → F5 tải lại vẫn còn; kiểm tra DevTools Network **0 request** gọi tới `firestore.googleapis.com` | [ ] |
| 9 | Thao tác sửa dữ liệu & Lưu bền vững | Thử sửa 1 ghi chú hoặc thông báo banner → F5 tải lại & mở bằng thiết bị khác thấy cập nhật ngay lập tức | [ ] |
| 10 | Kho ảnh R2 (`/api/v1/media/*`) | Ảnh bài kiểm tra / ảnh tải lên mới hiển thị sắc nét, tải nhanh qua Cloudflare Edge | [ ] |
| 11 | Sao lưu Tự động R2 & Khôi phục | Bấm **Chụp Sao lưu ngay** tạo file JSON SHA-256 trên R2 `nhantri-media/backups/` | [ ] |
| 12 | Cron Trigger mỗi 10 phút | Kiểm tra **Cloudflare Dashboard → Workers → trungtamdaythemnhantri → Logs / Triggers** thấy Cron `*/10 * * * *` chạy `Success` | [ ] |

---

## Bước 4.6 — Lịch Vận Hành & Bảo Trì Định Kỳ (Nhẹ Nhàng — 5 Phút/Tuần)

- **Hằng đêm (Tự động 100%)**: Cron Cloudflare Worker tự động chụp Snapshot SHA-256 lưu vào R2 `nhantri-media/backups/nhantri-YYYY-MM-DD.json` và tự động giữ vòng quay 30 ngày gần nhất.
- **Mỗi cuối tháng (5 phút)**:
  1. SuperAdmin tải 1 file Snapshot SHA-256 từ CMS về lưu trữ nguội (Offline / Google Drive cá nhân).
  2. Bấm **Kiểm tra ngay** tại mục **Kiểm toán & Chuẩn hóa Toàn vẹn Dữ liệu (Data Health Audit)** để bảo đảm điểm toàn vẹn luôn `100/100`.
  3. Kiểm tra nhanh **Cloudflare Analytics & Security Events** xem có IP bất thường cần chặn hay không.
- **Mỗi 6 tháng**: Xoay vòng (rotate) `ADMIN_PASSCODE` và `SESSION_SECRET` bằng `npx wrangler secret put`.

---

## 📋 Mẫu Báo Cáo Nghiệm Thu Go-Live (Giai Đoạn 4)

```text
[BÁO CÁO GIAI ĐOẠN 4 - BẢO MẬT & GO-LIVE]
1. SSL Full (Strict) + HSTS + Min TLS 1.2: [Đã bật / Chưa]
2. 3 WAF Custom Rules + 1 Rate Limiting Rule + Bot Fight Mode: [Đã bật / Chưa]
3. DNSSEC + SPF/DMARC: [Đã cấu hình / Đang xử lý]
4. Kết quả Nghiệm thu 12 điểm: [Đạt X/12 điểm — Ghi chú các điểm chưa đạt nếu có]
5. DevTools Network kiểm tra 0 request Firestore: [Xác nhận 0 request / Còn sót?]
```

🎉 **Chúc mừng Trung Tâm Dạy Thêm Học Thêm Nhân Trí chính thức vận hành 100% trên hạ tầng Cloudflare (`https://daythemnhantri.com`) với chi phí 0đ/tháng và bảo mật chuẩn doanh nghiệp!**
