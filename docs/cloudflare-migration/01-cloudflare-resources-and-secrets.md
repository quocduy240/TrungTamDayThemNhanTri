# Giai Đoạn 1: Khởi Tạo Schema D1, Nạp Secrets & Deploy Lên `daythemnhantri.com`

**Mục tiêu giai đoạn này:** Đưa phiên bản mã nguồn Cloudflare-First chạy trực tiếp trên Cloudflare Workers (`trungtamdaythemnhantri`), kết nối đầy đủ **D1 + KV + R2**, nạp toàn bộ bí mật bảo mật ở phía server và gắn tên miền chính thức **`https://daythemnhantri.com`**.

> ⏱️ Thời gian dự kiến: 15–20 phút.
> 🔒 **An toàn:** Giai đoạn này **chưa xóa** bất kỳ dữ liệu nào trên hệ thống cũ.

---

## Bước 1.1 — Kiểm tra máy cục bộ & Đăng nhập Cloudflare Wrangler

Mở Terminal tại thư mục gốc của mã nguồn dự án và chạy:

```bash
node -v
npm install
npx wrangler login
npx wrangler whoami
```

**Kết quả kỳ vọng:**
- Node.js `>= 18.x` (khuyến nghị `20.x` hoặc `22.x`).
- `wrangler whoami` hiển thị đúng tài khoản Cloudflare đang sở hữu tên miền `daythemnhantri.com`.

---

## Bước 1.2 — Xác minh 3 tài nguyên D1, KV, R2 khớp với `wrangler.jsonc`

File `wrangler.jsonc` của dự án hiện đã khai báo sẵn 3 tài nguyên của bạn:
- **D1 (`DB`)**: `nhantri-db` (`database_id: 7e2a837a-de4b-41d2-8b36-c54dd7772159`)
- **KV (`NHANTRI_KV`)**: `id: 15512e8c44d7495d8b6fa4e71637288b`
- **R2 (`MEDIA_BUCKET`)**: `bucket_name: nhantri-media`

Chạy 3 lệnh kiểm tra nhanh để xác nhận các tài nguyên tồn tại đúng trong tài khoản hiện tại:

```bash
npx wrangler d1 list
npx wrangler kv namespace list
npx wrangler r2 bucket list
```

**Nếu thấy thiếu hoặc ID khác:** báo lại ngay tên + ID thực tế để cập nhật `wrangler.jsonc` trước khi deploy.

---

## Bước 1.3 — Khởi tạo bảng trên Cloudflare D1 Remote

Chạy lệnh sau để tạo bảng `nhantri_state`, `subject_summaries`, và `exam_archives_meta` trên cơ sở dữ liệu D1 thật (lưu ý cờ `--remote`):

```bash
npx wrangler d1 execute nhantri-db --remote --file=./schema.sql
```

Kiểm tra danh sách bảng đã tạo thành công:

```bash
npx wrangler d1 execute nhantri-db --remote --command="SELECT name FROM sqlite_master WHERE type='table';"
```

**Kết quả kỳ vọng:** Xuất hiện tối thiểu 3 bảng `nhantri_state`, `subject_summaries`, `exam_archives_meta`.

---

## Bước 1.4 — Tạo và nạp 4 Secrets Bảo Mật lên Cloudflare Worker

> ⚠️ **TUYỆT ĐỐI KHÔNG** ghi các chuỗi bí mật này vào `wrangler.jsonc`, `.env` hay đẩy lên Git. Chỉ nạp trực tiếp vào vùng mã hóa Cloudflare Secrets qua lệnh `wrangler secret put`.

### 1. Sinh chuỗi `SESSION_SECRET` ngẫu nhiên chuẩn mã hóa (64 ký tự hex):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Sao chép chuỗi vừa sinh và lưu vào trình quản lý mật khẩu cá nhân (Bitwarden/1Password/Keepass), sau đó nạp:
```bash
npx wrangler secret put SESSION_SECRET
```

### 2. Nạp `GEMINI_API_KEY` (Google AI Studio Free Tier):
Lấy key tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (tài khoản Google của bạn), sau đó nạp:
```bash
npx wrangler secret put GEMINI_API_KEY
```

### 3. Nạp `ADMIN_PASSCODE` (Mật khẩu dự phòng cho Quản trị viên):
Chọn mật khẩu mạnh tối thiểu **12 ký tự** (gồm chữ hoa, chữ thường, số, ký tự đặc biệt), sau đó nạp:
```bash
npx wrangler secret put ADMIN_PASSCODE
```

### 4. Nạp `BANK_WEBHOOK_SECRET` (Khóa xác thực đối soát học phí VietQR/Casso/SePay):
Sinh chuỗi ngẫu nhiên 32 ký tự:
```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```
Sau đó nạp:
```bash
npx wrangler secret put BANK_WEBHOOK_SECRET
```

### Kiểm tra danh sách Secrets đã gắn (chỉ hiện tên, không lộ giá trị):
```bash
npx wrangler secret list
```
**Kết quả kỳ vọng:** Có đủ 4 tên: `SESSION_SECRET`, `GEMINI_API_KEY`, `ADMIN_PASSCODE`, `BANK_WEBHOOK_SECRET`.

---

## Bước 1.5 — Build Production & Deploy lần đầu lên Cloudflare

Chạy lệnh build frontend và deploy Worker:

```bash
npm run deploy
```
*(Lệnh này tương đương `npm run build && wrangler deploy` theo `package.json`.)*

---

## Bước 1.6 — Gắn Tên Miền Chính Thức `daythemnhantri.com`

1. Mở **Cloudflare Dashboard** → **Workers & Pages** → chọn Worker **`trungtamdaythemnhantri`**.
2. Vào tab **Settings** → **Domains & Routes** → bấm **+ Add** → chọn **Custom Domain**:
   - Thêm **`daythemnhantri.com`**
   - Thêm tiếp **`www.daythemnhantri.com`**
3. Cloudflare sẽ tự động cấp bản ghi DNS dạng Proxied (đám mây cam) và chứng chỉ SSL trong 1–3 phút.
4. *(Khuyến nghị)* Vào **Rules → Redirect Rules** của tên miền `daythemnhantri.com` để chuyển hướng `https://www.daythemnhantri.com/*` → `https://daythemnhantri.com/$1` (HTTP 301) giúp SEO và phiên đăng nhập đồng nhất trên 1 domain duy nhất.

---

## Bước 1.7 — Kiểm tra Sức Khỏe Sau Deploy Giai Đoạn 1

Chạy lệnh kiểm tra nhanh từ Terminal:

```bash
curl -sI https://daythemnhantri.com | grep -iE "http/|content-security-policy|strict-transport-security|x-frame-options"
curl -s https://daythemnhantri.com/api/v1/bootstrap | head -c 350
```

**Kết quả kỳ vọng:**
- Header trả về `HTTP/2 200`, có đầy đủ `content-security-policy`, `strict-transport-security`, `x-frame-options: SAMEORIGIN`.
- `/api/v1/bootstrap` trả về JSON hợp lệ với `"productionMode":true`.
- Truy cập `https://daythemnhantri.com` trên trình duyệt hiển thị trang chủ Trung Tâm Nhân Trí (chế độ Khách hàng mới).

---

## 📋 Mẫu Báo Cáo Hoàn Thành Giai Đoạn 1 (Copy gửi lại để đối chiếu)

```text
[BÁO CÁO GIAI ĐOẠN 1 - CLOUDFLARE]
1. Wrangler whoami & 3 tài nguyên (D1/KV/R2): [Đạt / Có lỗi gì?]
2. Khởi tạo schema.sql lên D1 remote: [Đạt / Có lỗi gì?]
3. 4 Secrets (SESSION_SECRET, GEMINI_API_KEY, ADMIN_PASSCODE, BANK_WEBHOOK_SECRET): [Đủ 4 / Thiếu tên nào?]
4. npm run deploy: [Thành công / Dán lỗi nếu có]
5. Truy cập https://daythemnhantri.com và /api/v1/bootstrap: [OK / Lỗi gì?]
```

👉 Sau khi đối chiếu Giai đoạn 1 xong, chuyển tiếp sang **[Giai đoạn 2: Di chuyển Dữ liệu SHA-256 & Ảnh R2](./02-data-and-media-migration.md)**.
