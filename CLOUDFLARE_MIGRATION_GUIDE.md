# Lộ Trình Chuyển Dịch Toàn Diện Lên Hạ Tầng Cloudflare — Trung Tâm Nhân Trí (`daythemnhantri.com`)

Tài liệu này là **Cẩm nang điều phối tổng (Master Playbook)** giúp chuyển toàn bộ dữ liệu và vận hành trang web Trung Tâm Dạy Thêm Học Thêm Nhân Trí lên **Cloudflare (Workers + D1 + KV + R2)** với cấu hình bảo mật tối ưu, **ngắt hoàn toàn Cloud Firestore**, chỉ giữ lại **Google Sign-In**, **Google Workspace miễn phí** (Google Drive, Calendar, Sheets) và **Gemini AI Free Tier**.

---

## 1. Kiến trúc Đích & Chi phí Vận hành 0đ/tháng

| Thành phần | Dịch vụ sử dụng | Định danh thực tế trong dự án | Gói & Chi phí |
| :--- | :--- | :--- | :--- |
| **Frontend + Edge API + Cron** | Cloudflare Workers + Static Assets | Worker `trungtamdaythemnhantri` (`worker/index.ts`) | Free (100.000 req/ngày) — **0đ** |
| **Cơ sở dữ liệu chính** | Cloudflare D1 (SQLite Edge) | `nhantri-db` (`7e2a837a-de4b-41d2-8b36-c54dd7772159`) | Free (5 GB lưu trữ, 5 triệu dòng đọc/ngày) — **0đ** |
| **Cache tốc độ cao & Rate Limit** | Cloudflare KV | `NHANTRI_KV` (`15512e8c44d7495d8b6fa4e71637288b`) | Free (100.000 đọc/ngày) — **0đ** |
| **Kho ảnh bài kiểm tra & Backup 30 ngày** | Cloudflare R2 | Bucket `nhantri-media` | Free (10 GB/tháng, 0đ phí băng thông egress) — **0đ** |
| **Tên miền & Tường lửa WAF/SSL** | Cloudflare DNS + Proxy | `daythemnhantri.com` & `www.daythemnhantri.com` | Free SSL/TLS + DDoS + 5 WAF rules — **0đ** |
| **Xác thực Gmail & Google Drive** | Firebase Authentication (chỉ dùng Auth) + Google Drive API readonly | Project `gen-lang-client-0440115237` (đã ngắt 100% Firestore) | Free (50.000 MAU Google Sign-In) — **0đ** |
| **AI Nhập điểm, TKB & Tư vấn** | Google Gemini API (Free Tier) | Model `gemini-4-hydrogen` / `gemini-3.1-flash-lite` qua Worker Secret | Free Tier — **0đ** |

> **Các nâng cấp mã nguồn Cloudflare-First đã được tích hợp sẵn trong dự án:**
> - Ngắt hoàn toàn SDK `firebase/firestore` ở client (`src/lib/firebase.ts`, `src/lib/firestoreStore.ts`, `src/App.tsx`, `src/components/SystemConfigCms.tsx`).
> - Danh bạ phân quyền Gmail (`roleInvites`, `registeredUsers`) và toàn bộ 3 kênh đăng nhập chính thức (**Google Gmail**, **SĐT + PIN Phụ huynh**, **Mã Học sinh**) lưu trực tiếp trên **Cloudflare D1**.
> - Tự động chụp bản sao lưu an toàn lên R2 (`backups/pre-restore-*.json`) trước khi khôi phục dữ liệu, cùng Cron chạy mỗi 10 phút nhắc lịch học và sao lưu tự động hằng đêm (xoay vòng 30 ngày).
> - Gia cố bảo mật Edge ngay trong `worker/index.ts`: `Content-Security-Policy`, `Strict-Transport-Security`, kiểm tra `Origin` chống CSRF, giới hạn tần suất phân tán bằng Cloudflare KV trên các route đăng nhập và AI.

---

## 2. Lộ Trình 4 Giai Đoạn Thực Hiện (Làm Từng Bước — Báo Cáo Từng Giai Đoạn)

Hãy thực hiện lần lượt từng giai đoạn theo đúng thứ tự dưới đây. **Không nhảy bước** (đặc biệt chỉ khóa vĩnh viễn Firestore cũ ở cuối Giai đoạn 3 sau khi Giai đoạn 2 đã xác nhận dữ liệu trên Cloudflare D1 đầy đủ 100%).

- [ ] **Giai đoạn 1 — Khởi tạo Schema D1, Nạp Secrets & Deploy lên `daythemnhantri.com`**
  - Tài liệu chi tiết: [`docs/cloudflare-migration/01-cloudflare-resources-and-secrets.md`](./docs/cloudflare-migration/01-cloudflare-resources-and-secrets.md)
  - Mục tiêu: Xác minh 3 tài nguyên D1/KV/R2, chạy `schema.sql` lên D1 remote, nạp 4 Secrets (`SESSION_SECRET`, `GEMINI_API_KEY`, `ADMIN_PASSCODE`, `BANK_WEBHOOK_SECRET`), gắn domain `daythemnhantri.com` và `npm run deploy`.

- [ ] **Giai đoạn 2 — Di chuyển Toàn Bộ Dữ Liệu (SHA-256) sang D1 + KV & Ảnh sang R2**
  - Tài liệu chi tiết: [`docs/cloudflare-migration/02-data-and-media-migration.md`](./docs/cloudflare-migration/02-data-and-media-migration.md)
  - Mục tiêu: Xuất bản chụp Snapshot SHA-256 từ hệ thống hiện tại, kiểm thử Dry-Run, nạp chính thức lên Cloudflare D1 + KV, đồng bộ ảnh lên R2 `nhantri-media` và kiểm tra toàn vẹn dữ liệu.

- [ ] **Giai đoạn 3 — Cấu hình Google Auth, Google Workspace Miễn Phí, Gemini Free Tier & Ngắt Firestore**
  - Tài liệu chi tiết: [`docs/cloudflare-migration/03-google-auth-workspace-ai-free.md`](./docs/cloudflare-migration/03-google-auth-workspace-ai-free.md)
  - Mục tiêu: Thêm `daythemnhantri.com` vào Firebase Authorized Domains, khóa HTTP Referrer cho public API Key, kiểm tra Google Drive/Calendar/Sheets miễn phí, đối soát hạn mức Gemini Free Tier, và khóa vĩnh viễn Cloud Firestore cũ.

- [ ] **Giai đoạn 4 — Gia cố Bảo mật Cloudflare WAF/SSL/DNS & Nghiệm thu Go-Live 12 điểm**
  - Tài liệu chi tiết: [`docs/cloudflare-migration/04-security-hardening-and-golive.md`](./docs/cloudflare-migration/04-security-hardening-and-golive.md)
  - Mục tiêu: Thiết lập SSL `Full (Strict)`, HSTS, WAF Custom Rules, Rate Limiting, DNSSEC/SPF/DMARC trên Cloudflare Dashboard và chạy danh sách nghiệm thu 12 điểm trước khi công bố chính thức.

---

## 3. Quy Trình Phối Hợp Từng Bước (An Toàn Tuyệt Đối)

Để quá trình chuyển dịch diễn ra suôn sẻ và an toàn nhất:

1. **Bước A**: Mở file `.md` của giai đoạn hiện tại và làm theo từng đầu mục.
2. **Bước B**: Khi hoàn thành hoặc gặp bất kỳ thông báo lỗi nào, sao chép **Mẫu báo cáo** ở cuối file `.md` đó và gửi lại trong khung chat (⚠️ **Tuyệt đối không dán giá trị thật của `SESSION_SECRET`, `GEMINI_API_KEY`, `ADMIN_PASSCODE` hay `BANK_WEBHOOK_SECRET`** — chỉ báo `Đã nạp` / `Chưa nạp` và dán log lỗi nếu có).
3. **Bước C**: Sau khi kiểm tra đối chiếu đạt chuẩn, chuyển sang giai đoạn tiếp theo.

---

## 4. Danh Sách Tài Khoản Quản Trị Chính Thức

- **SuperAdmin (Toàn quyền hệ thống, khôi phục Snapshot, cấu hình bảo mật)**: `duyweb5@gmail.com`
- **Admin Vận hành 1**: `lethituman2021@gmail.com`
- **Admin Vận hành 2**: `trungtamnhantri2026@gmail.com`
- **Các kênh đăng nhập chính thức giữ lại**:
  1. **Google Gmail** (SuperAdmin, Admin, Manager, Giáo viên, Phụ huynh, Học sinh theo chính sách lớp).
  2. **SĐT + Mã PIN** (Phụ huynh & Học sinh).
  3. **Mã Học sinh** (VD: `NT-6A1-01`).
  4. **Mật khẩu quản trị nội bộ (`ADMIN_PASSCODE`)** làm kênh dự phòng khẩn cấp cho Admin.

👉 **Bắt đầu ngay với Giai đoạn 1**: Mở [`docs/cloudflare-migration/01-cloudflare-resources-and-secrets.md`](./docs/cloudflare-migration/01-cloudflare-resources-and-secrets.md).
