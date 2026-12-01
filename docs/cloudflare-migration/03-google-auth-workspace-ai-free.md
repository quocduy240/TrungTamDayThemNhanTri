# Giai Đoạn 3: Cấu Hình Google Auth, Google Workspace Miễn Phí, Gemini Free Tier & Ngắt Firestore

**Mục tiêu giai đoạn này:**
1. Chỉ giữ lại **Google Sign-In (Firebase Authentication)** cho 3 tài khoản quản trị & người dùng Gmail trên `daythemnhantri.com`, đồng thời khóa bảo mật public API key theo tên miền.
2. Xác minh toàn bộ dịch vụ **Google Workspace miễn phí** (Google Drive readonly cho giáo viên, Google Calendar `.ics`, xuất Excel/Sheets).
3. Kiểm soát hạn mức **Gemini AI Free Tier** (0đ/tháng).
4. **Ngắt & khóa vĩnh viễn Cloud Firestore cũ** sau khi đã chắc chắn Cloudflare D1 hoạt động ổn định 100%.

> ⏱️ Thời gian dự kiến: 15 phút.

---

## Bước 3.1 — Cấp Phép Tên Miền Trong Firebase Authentication (Chỉ Giữ Google Auth)

1. Mở [Firebase Console](https://console.firebase.google.com/) → chọn dự án **`gen-lang-client-0440115237`**.
2. Vào **Build → Authentication → Sign-in method**:
   - Đảm bảo **Google** đang ở trạng thái **Enabled**.
   - Tắt toàn bộ các nhà cung cấp đăng nhập không dùng (Email/Password, Anonymous, Phone...) để giảm bề mặt tấn công.
3. Vào **Authentication → Settings → Authorized domains**:
   - Bấm **Add domain** và thêm:
     - `daythemnhantri.com`
     - `www.daythemnhantri.com`
   - *(Sau khi Go-Live hoàn toàn ổn định, có thể xóa các domain thử nghiệm cũ không còn sử dụng.)*

---

## Bước 3.2 — Khóa HTTP Referrer Cho Public Firebase Web API Key

Vì Firebase Web API Key (`firebase-applet-config.json`) là khóa công khai nằm trên trình duyệt, cần giới hạn tên miền được phép sử dụng để ngăn người lạ lạm dụng quota đăng nhập của dự án:

1. Mở [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) (đúng dự án **`gen-lang-client-0440115237`**).
2. Chọn khóa **Browser key (auto created by Firebase)**.
3. Tại mục **Application restrictions** → chọn **Websites (HTTP referrers)** và thêm:
   - `https://daythemnhantri.com/*`
   - `https://www.daythemnhantri.com/*`
   - `http://localhost:3000/*` *(tùy chọn, nếu vẫn cần test cục bộ)*
4. Tại mục **API restrictions** → chọn **Restrict key** và **CHỈ** giữ lại các API cần cho Google Sign-In:
   - `Identity Toolkit API`
   - `Token Service API`
5. Bấm **Save**.

---

## Bước 3.3 — Cấu Hình & Kiểm Thử Dịch Vụ Google Workspace Miễn Phí

Hệ thống sử dụng hoàn toàn các tiện ích **miễn phí 0đ** của Google Workspace mà không cần mua gói Google Workspace trả phí:

### 1. Google Drive Read-Only cho Giáo viên (Gửi đề thi & tài liệu)
- Ứng dụng chỉ yêu cầu quyền tối thiểu `https://www.googleapis.com/auth/drive.readonly`, **Access Token chỉ giữ trong RAM trình duyệt** (không lưu `localStorage`, tự xóa khi đăng xuất hoặc đóng tab).
- Mở [Google Cloud Console → Google Auth Platform / OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent):
  - Kiểm tra **Authorized domains** đã có `daythemnhantri.com`.
  - Nếu ứng dụng đang ở trạng thái **Testing**, hãy thêm danh sách Gmail của các giáo viên vào **Test users**, HOẶC chuyển sang **Publish App** để mọi giáo viên dùng Gmail cá nhân có thể kết nối mượt mà.
- **Thử nghiệm thực tế:** Đăng nhập bằng 1 tài khoản Giáo viên trên `https://daythemnhantri.com` → vào **Cổng Giáo viên → Kho Tài liệu** → bấm **Kết nối Google Drive** → chọn thử 1 tài liệu.

### 2. Google Calendar & Google Sheets / Excel (Miễn phí 100%)
- **Lịch Google Calendar (`.ics`)**: Phụ huynh và Giáo viên bấm tải file `.ics` hoặc đồng bộ lịch học từ Thời khóa biểu cá nhân, nhập trực tiếp vào Google Calendar trên điện thoại/máy tính.
- **Xuất Excel/CSV chuẩn Google Sheets**: Giáo viên tải TKB cá nhân (Excel/PDF/HTML Responsive) và Quản trị viên xuất danh sách học sinh/học phí mở trực tiếp trên Google Sheets hoàn toàn miễn phí.

---

## Bước 3.4 — Kiểm Soát Hạn Mức Google Gemini AI Free Tier (0đ/tháng)

Mã nguồn của Trung tâm đã cấu hình sẵn model tối ưu cho **Free Tier** (`gemini-4-hydrogen` / `gemini-3.1-flash-lite`), gọi hoàn toàn từ phía server Cloudflare Worker (`env.GEMINI_API_KEY` — **tuyệt đối không lộ key ra trình duyệt**).

1. Mở [Google AI Studio → API Keys & Billing](https://aistudio.google.com/apikey):
   - Đảm bảo Project chứa `GEMINI_API_KEY` đang ở gói **Free Tier** (chưa gắn thẻ tín dụng trả phí nếu bạn muốn giữ chi phí cố định 0đ).
   - Kiểm tra 3 tính năng AI trên `https://daythemnhantri.com`:
     1. Trợ lý AI Tư vấn khóa học / Học bạ.
     2. Chụp ảnh bài kiểm tra (nén trắng đen trên smartphone) → AI bóc tách điểm ra CSV & lưu ảnh lên R2.
     3. AI gợi ý sắp Thời khóa biểu tự động trong CMS.
2. Hệ thống đã tự động áp dụng **KV Rate Limit** (tối đa 30 yêu cầu AI / 5 phút / IP) để tránh cạn hạn mức Free Tier do spam.

---

## Bước 3.5 — Ngắt & Khóa Vĩnh Viễn Cloud Firestore Cũ (CHỈ LÀM SAU KHI GIAI ĐOẠN 2 ĐẠT 100%)

> ⚠️ **Cảnh báo:** Chỉ thực hiện bước này sau khi bạn đã kiểm tra kỹ ở Giai đoạn 2 rằng toàn bộ Học sinh, Giáo viên, TKB, Điểm số, Học phí và Tài khoản Gmail trên **`https://daythemnhantri.com`** (Cloudflare D1) đã đầy đủ 100% và đã có bản sao lưu SHA-256 trên R2 + Google Drive cá nhân.

Mã nguồn mới đã **ngắt 100% SDK `firebase/firestore`** (không còn bất kỳ kết nối nào từ trình duyệt tới Firestore). Để đảm bảo an toàn tuyệt đối, không ai có thể đọc/ghi trực tiếp vào cơ sở dữ liệu Firestore cũ qua REST API:

1. Mở [Firebase Console](https://console.firebase.google.com/) → Dự án **`gen-lang-client-0440115237`** → **Build → Firestore Database → Rules**.
2. Thay toàn bộ nội dung Security Rules thành luật **khóa hoàn toàn (Deny All)**:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /{document=**} {
         allow read, write: if false;
       }
     }
   }
   ```
3. Bấm **Publish**.
4. *(Tùy chọn sau 30 ngày vận hành ổn định trên Cloudflare D1)*: Bạn có thể xóa các collection cũ trong Firestore Database để không còn bản sao dữ liệu dư thừa nào ngoài Cloudflare D1/R2.

---

## 📋 Mẫu Báo Cáo Hoàn Thành Giai Đoạn 3 (Copy gửi lại để đối chiếu)

```text
[BÁO CÁO GIAI ĐOẠN 3 - GOOGLE AUTH, WORKSPACE, AI FREE & NGẮT FIRESTORE]
1. Firebase Authorized Domains (daythemnhantri.com & www): [Đã thêm / Chưa]
2. Khóa HTTP Referrer + API Restriction cho Firebase Web Key: [Đã khóa / Chưa]
3. Đăng nhập Gmail trên https://daythemnhantri.com (SuperAdmin / GV): [Thành công / Lỗi gì?]
4. Google Drive readonly của Giáo viên + Xuất TKB/Calendar: [Hoạt động tốt / Lỗi gì?]
5. Kiểm tra 1 tính năng Gemini AI (Free Tier): [Phản hồi bình thường / Lỗi gì?]
6. Khóa vĩnh viễn Firestore Rules (allow read, write: if false): [Đã khóa / Để sau khi test thêm]
```

👉 Sau khi đối chiếu Giai đoạn 3 xong, chuyển tiếp sang **[Giai đoạn 4: Gia cố Bảo mật Cloudflare WAF/SSL/DNS & Nghiệm thu Go-Live 12 điểm](./04-security-hardening-and-golive.md)**.
