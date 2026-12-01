# Giai Đoạn 2: Di Chuyển Toàn Bộ Dữ Liệu (SHA-256) Sang Cloudflare D1 + KV & Ảnh Sang R2

**Mục tiêu giai đoạn này:** Chuyển toàn bộ dữ liệu chính thức (Học sinh, Giáo viên, TKB, Điểm số, Học phí, Chi phí, Trường học, Cơ sở, Phòng học, Khóa học, Kho đề, Cấu hình Website, Danh bạ phân quyền Gmail và Nhật ký Audit) sang **Cloudflare D1 + KV** với cơ chế xác thực toàn vẹn **SHA-256**, đồng thời đưa toàn bộ ảnh tải lên sang **Cloudflare R2 (`nhantri-media`)**.

> ⏱️ Thời gian dự kiến: 15 phút.
> 🛡️ **Cơ chế an toàn kép:** Trước khi ghi đè D1 + KV, Worker tự động chụp 1 bản dự phòng `backups/pre-restore-<timestamp>.json` lưu vào R2 để có thể quay lui (Rollback) trong 1 phút.

---

## Bước 2.1 — Xuất Bản Sao Lưu Chuẩn SHA-256 Từ Hệ Thống Nguồn

1. Đăng nhập hệ thống nguồn (môi trường cũ đang chứa dữ liệu thực tế mới nhất) bằng tài khoản **SuperAdmin** (`duyweb5@gmail.com`) hoặc **Admin**.
2. Vào **CMS Quản trị** → **Cấu hình Website & Hệ thống** → chọn tab **Hệ thống & Tên miền** (hoặc tab **Phân quyền & Hệ thống** → Mục **Sao lưu Snapshot (SHA-256)**).
3. Bấm nút **Xuất Snapshot SHA-256 (D1)** (hoặc **Tải bản sao lưu JSON (SHA-256)**).
4. Lưu file về máy tính (VD: `nhantri-backup-2026-xx-xx.json`) và **lưu thêm 1 bản sao dự phòng** lên Google Drive cá nhân của SuperAdmin.

### Kiểm tra nhanh số liệu bên trong file vừa tải (trên máy cục bộ):
```bash
node -e '
const fs = require("fs");
const f = process.argv[1];
const pkg = JSON.parse(fs.readFileSync(f, "utf8"));
const d = pkg.data || {};
console.log({
  schemaVersion: pkg.schemaVersion,
  exportedAt: pkg.exportedAt,
  checksumPrefix: String(pkg.checksumSha256 || "").slice(0, 16),
  students: (d.students || []).length,
  teachers: (d.teachers || []).length,
  rooms: (d.rooms || []).length,
  timetable: (d.timetable || []).length,
  scores: (d.scores || []).length,
  tuition: (d.tuition || []).length,
  exams: (d.exams || []).length,
  roleInvites: (d.roleInvites || []).length,
  registeredUsers: (d.registeredUsers || []).length,
});
' ./nhantri-backup-2026-xx-xx.json
```
*(Ghi lại các con số này để đối chiếu 1-1 sau khi nạp lên Cloudflare D1!)*

---

## Bước 2.2 — Nạp Dữ Liệu Lên Cloudflare D1 + KV Qua Chế Độ Dry-Run → Khôi Phục Chính Thức

> 💡 **Lưu ý quan trọng:** Nếu Google Sign-In trên `daythemnhantri.com` báo chưa thêm Authorized Domain, hãy mở trước **Bước 3.1** trong [Giai đoạn 3](./03-google-auth-workspace-ai-free.md) để thêm `daythemnhantri.com` vào Firebase Authentication, rồi quay lại bước này để đăng nhập bằng `duyweb5@gmail.com`.

1. Truy cập **`https://daythemnhantri.com/admin`** và đăng nhập bằng **SuperAdmin Gmail (`duyweb5@gmail.com`)**.
2. Vào **Cấu hình Website & Hệ thống** → tab **Phân quyền & Hệ thống** → kéo xuống mục **Sao lưu Snapshot (SHA-256) & Khôi phục Hồ sơ Lưu trữ**.
3. Chọn tệp `nhantri-backup-2026-xx-xx.json` vừa xuất ở Bước 2.1.
4. Hệ thống sẽ chạy **Dry-Run (Kiểm tra trước, chưa ghi đè)** và hiển thị bảng so sánh:
   - Kiểm tra dòng **SHA-256: Hợp lệ** (màu xanh).
   - Đối chiếu số lượng Học sinh, Giáo viên, Phòng, Ca TKB, Điểm số, Học phí khớp 100% với bảng ở Bước 2.1.
5. Nhập chính xác cụm xác nhận:
   ```text
   KHOI PHUC NHAN TRI
   ```
6. Bấm **Xác nhận Khôi phục**.
7. Chờ thông báo hoàn tất → F5 tải lại trang.

---

## Bước 2.3 — Kiểm Tra Trạng Thái D1 + KV + R2 Ngay Trên CMS

Vẫn tại tab **Phân quyền & Hệ thống**, kéo lên mục **Chẩn đoán Hạ tầng Lưu trữ (D1 / R2 / Khóa phiên bản State)** → bấm **Tải thông số hạ tầng**.

**Kết quả kỳ vọng phải đạt toàn bộ các chỉ số sau:**
- **Môi trường chạy**: `Cloudflare Workers`
- **Cloudflare D1 / GDPT**: `D1 Bật`
- **Kho ảnh bài thi (R2/Local)**: `Cloudflare R2 Sẵn sàng`
- **Cloudflare KV**: `Đã gắn`
- **Ngắt Firestore**: `100% D1-First`
- **Chế độ Chính thức**: `Đang bật`
- **SESSION_SECRET / GEMINI_API_KEY / ADMIN_PASSCODE**: Đều hiện màu xanh (`Đã cấu hình` / `Sẵn sàng`).
- Các con số `HS / GV / Phòng / Ca TKB / Bản ghi điểm / Học phí` khớp 100% với Bước 2.1.

Sau đó, bấm nút **Chụp Sao lưu ngay** ở mục **Kho Sao lưu Tự động Hằng đêm (R2 · Xoay vòng 30 ngày)** để tạo mốc sao lưu gốc ngày đầu tiên trên Cloudflare R2.

---

## Bước 2.4 — Đồng Bộ Toàn Bộ Ảnh Tải Lên (`data/uploads/`) Sang Cloudflare R2 (`nhantri-media`)

> Nếu trước đây giáo viên/học sinh đã tải ảnh bài kiểm tra, ảnh góc lớp học hoặc banner lên thư mục cục bộ `data/uploads/` (khi chạy bản Express), cần đẩy các tệp ảnh đó lên R2 bucket `nhantri-media` để đường dẫn `/api/v1/media/<tên-file>` hiển thị bình thường trên `daythemnhantri.com`.

### Kiểm tra xem có tệp ảnh nào cần chuyển không:
```bash
ls -la data/uploads 2>/dev/null || echo "Khong co thu muc data/uploads"
```

### Nếu có ảnh bên trong `data/uploads/`, chạy script đồng bộ hàng loạt lên R2 Remote:
```bash
for file in data/uploads/*; do
  [ -f "$file" ] || continue
  filename=$(basename "$file")
  echo "Uploading $filename -> R2 nhantri-media/uploads/$filename"
  npx wrangler r2 object put "nhantri-media/uploads/$filename" --file="$file" --remote
done
```

### Kiểm tra lại danh sách ảnh đã lên R2:
Mở **Cloudflare Dashboard → R2 Object Storage → nhantri-media** và xác nhận:
- Thư mục `backups/` có file `nhantri-YYYY-MM-DD.json` và/hoặc `pre-restore-*.json`.
- Thư mục `uploads/` có đủ các tệp ảnh bài kiểm tra/nội dung (nếu có).

---

## Bước 2.5 — Quy Trình Quay Lui Khẩn Cấp (Rollback Trong 1 Phút)

Nếu bất kỳ lúc nào sau khi nạp dữ liệu mà phát hiện thiếu sót hoặc sai phiên bản:
1. Vào **CMS → Cấu hình Website & Hệ thống → Phân quyền & Hệ thống → Kho Sao lưu Tự động Hằng đêm (R2)**.
2. Bấm **Tải danh sách** → chọn tệp `pre-restore-...json` hoặc `nhantri-YYYY-MM-DD.json` gần nhất.
3. Bấm **Xem trước & Khôi phục** → nhập `KHOI PHUC NHAN TRI` → xác nhận. Dữ liệu D1 và KV sẽ lập tức quay về trạng thái nguyên vẹn trước đó.

---

## 📋 Mẫu Báo Cáo Hoàn Thành Giai Đoạn 2 (Copy gửi lại để đối chiếu)

```text
[BÁO CÁO GIAI ĐOẠN 2 - DI CHUYỂN DỮ LIỆU & MEDIA]
1. Xuất Snapshot SHA-256 nguồn: [Đã xuất & lưu dự phòng / Số lượng HS, GV, TKB, Điểm?]
2. Khôi phục lên Cloudflare D1 + KV (Dry-Run & Xác nhận): [Thành công / Lỗi gì?]
3. Mục Chẩn đoán Hạ tầng trên daythemnhantri.com:
   - Runtime = Cloudflare Workers: [Đạt/Chưa]
   - D1 / KV / R2 / Ngắt Firestore: [Đạt/Chưa]
   - 3 cờ Secrets (SESSION_SECRET, GEMINI_API_KEY, ADMIN_PASSCODE): [Đều xanh / Cờ nào chưa?]
4. Chụp Sao lưu R2 gốc đầu tiên: [Đã chụp / Chưa]
5. Đồng bộ ảnh data/uploads -> R2 nhantri-media: [Đã đồng bộ X ảnh / Không có ảnh cũ]
```

👉 Sau khi đối chiếu Giai đoạn 2 xong, chuyển tiếp sang **[Giai đoạn 3: Google Auth, Google Workspace Miễn Phí, Gemini Free Tier & Ngắt Firestore](./03-google-auth-workspace-ai-free.md)**.
