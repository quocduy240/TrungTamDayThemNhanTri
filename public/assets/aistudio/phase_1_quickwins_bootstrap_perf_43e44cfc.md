# PHASE 1 — Quick Wins, Chuẩn hóa Dữ liệu Live & Tối ưu Payload `/api/v1/bootstrap`

- **Dự án:** `TrungTamDayThemNhanTri` (`https://daythemnhantri.com/`)
- **Mục tiêu:** Sửa dứt điểm các lỗi hiển thị làm giảm độ tin cậy trên production, cắt giảm dung lượng `/api/v1/bootstrap` từ ~398 KB xuống `< 40 KB`, và tách tải lười (lazy-load) cho khách vãng lai.
- **Ràng buộc bắt buộc:** 100% mã thuần xác định (Zero-LLM — tuyệt đối không thêm `@google/genai`, OpenAI/Gemini API hay tiêu tốn token AI). Giữ nguyên tương thích ngược với CMS hiện tại.

## 1. Phạm vi thay đổi theo tệp

| Tệp mục tiêu | Vấn đề hiện tại | Thay đổi cần thực hiện |
| :--- | :--- | :--- |
| `src/components/FacultyDirectoryShowcase.tsx` | Hiển thị lặp chữ `Phòng Phòng 1` do `roomDefault` đã có tiền tố `Phòng` | Chuẩn hóa hàm `formatRoomDisplay(roomDefault)`: loại bỏ tiền tố `Phòng` lặp bằng Regex `/^phòng\s+/i` trước khi gắn nhãn hiển thị. |
| `src/components/FrontendPortal.tsx` | Thống kê đầu trang hiện `3+ Bộ đề` (con số nhỏ, kém thuyết phục); lỗi chính tả Footer `TT Nhan Trí 1`; import eager các module nặng của người đã đăng nhập | Đổi chỉ số thành `60+ Chuyên đề GDPT 2018` (lấy động từ `editorialArticlesCount` hoặc fallback `60+`); sửa `TT Nhân Trí 1`; chuyển `LiveSyncTimetableHub`, `SchoolGradebookAppView`, `UniversalCameraIntakeModal`, `QuickClassHub`, `ResultsAndAiReportPreview` sang `React.lazy` + `Suspense` khi người dùng không ở chế độ `GUEST`. |
| `src/App.tsx` | Import eager `firebase/auth` ngay khi khách vãng lai mở trang chủ | Chuyển import `firebase/auth` sang dynamic `import('firebase/auth')` chỉ kích hoạt khi tồn tại phiên đăng nhập hoặc khi người dùng bấm mở cổng Đăng nhập / Phụ huynh / Giáo viên. |
| `index.html` | JSON-LD Schema.org ghi `telephone: "+84-947-376-444"` và mô tả lệch với hotline thực tế `0383.88.45.75` | Đồng bộ `telephone` thành `+84-383-884-575`, cập nhật `address` đủ 2 cơ sở (`35 Lý Thường Kiệt` và `80B Lê Lợi, P. Long Xuyên, An Giang`), đồng bộ mô tả theo các cấp học đang mở. |
| `worker/index.ts` & `worker/lib/storage.ts` | `/api/v1/bootstrap` nhồi toàn văn 60 bài viết (`editorialArticles` ~350–516 KB), khiến lần tải đầu chậm trên 4G | Cắt gọn `editorialArticles` trong `/api/v1/bootstrap` thành dạng `ArticleSummary` (không gồm `body`, `contentHtml`, `blocks`), bổ sung trường `editorialArticlesTotal`, nâng khóa cache KV lên `nhantri:bootstrap:public:v2`, và bổ sung endpoint `GET /api/articles/:slug` có Edge Cache (`edgeCache.ts`). |
| `src/lib/api.ts` | Client đọc toàn văn bài viết trực tiếp từ `bootstrap.editorialArticles` | Bổ sung hàm `fetchArticleBySlug(slug: string)` có bộ nhớ đệm `Map<string, EditorialArticle>` phía client; chỉ gọi khi người dùng bấm "Đọc bài viết đầy đủ". |

## 2. Thiết kế kỹ thuật chi tiết

### 2.1. Cắt gọn `/api/v1/bootstrap` và thêm `GET /api/articles/:slug`

Trong `worker/lib/storage.ts`:
- Đổi hằng số `KV_BOOTSTRAP_CACHE_KEY` từ `'nhantri:bootstrap:public:v1'` sang `'nhantri:bootstrap:public:v2'` để làm mới cache ngay khi deploy.

Trong `worker/index.ts` tại nhánh `pathname === '/api/v1/bootstrap'`:
- Thay vì trả toàn bộ nội dung bài viết trong `editorialArticles`, chỉ map danh sách tóm tắt (giới hạn 12 bài mới nhất/nổi bật cho trang chủ, kèm `editorialArticlesTotal` tổng số bài đã xuất bản):

```ts
const publishedArticles = mergeWithMaster60Articles(db.editorialArticles)
  .filter((a) => a.status === 'PUBLISHED');

const editorialArticlesSummary = publishedArticles.slice(0, 12).map((a) => ({
  id: a.id,
  slug: a.slug,
  title: resolveDynamicTokens(a.title, tokens, false),
  excerpt: resolveDynamicTokens(a.excerpt, tokens, false),
  category: a.category,
  pillar: a.pillar,
  coverImageUrl: a.coverImageUrl,
  publishedAt: a.publishedAt,
  readTimeMinutes: a.readTimeMinutes || 5,
  featured: Boolean(a.featured),
  isSummaryOnly: true,
}));
```

- Bổ sung route công khai `GET /api/articles/:slug` (ngay sau nhánh `GET /api/articles`):
  1. Kiểm tra Edge Cache bằng `getEdgeCachedJson(request, env, ['news'])`.
  2. Nếu `MISS`, tải `db = await loadState(env)` và `tokens = await getDynamicTokensFromKv(env, db)`.
  3. Tìm bài viết khớp `slug` (đã `PUBLISHED`) trong `mergeWithMaster60Articles(db.editorialArticles)`.
  4. Resolve dynamic tokens trên `title`, `excerpt`, `contentHtml`/`body` bằng `resolveDynamicTokens(..., tokens, false)`.
  5. Loại bỏ trường nhạy cảm `authorEmail`, lưu cache qua `putEdgeCachedJson(request, env, ['news'], JSON.stringify({ article }), 300, ctx)`.

### 2.2. Chuẩn hóa hiển thị phòng học & dọn lỗi UX

Trong `src/components/FacultyDirectoryShowcase.tsx`:
```ts
function formatRoomDisplay(room?: string): string {
  const raw = String(room || '').trim();
  if (!raw) return 'Cơ sở Long Xuyên';
  const cleaned = raw.replace(/^phòng\s+/i, '').trim();
  return cleaned ? `Phòng ${cleaned}` : 'Cơ sở Long Xuyên';
}
```
Đảm bảo nơi gọi `formatRoomDisplay(t.roomDefault)` không ghép thêm chữ `Phòng ` ở JSX bên ngoài (tránh `Phòng ${roomLabel}`).

Trong `src/components/FrontendPortal.tsx`:
- Khi bấm mở bài viết (`activeArticle`): nếu `article.isSummaryOnly` hoặc chưa có `contentHtml`/`body`, gọi `fetchArticleBySlug(article.slug)` và hiển thị skeleton tải nội dung trong modal đọc bài.
- Kiểm tra mọi chuỗi `"Nhan Trí"` thiếu dấu (đặc biệt trong footer mặc định / fallback `campus`) và chuẩn hóa thành `"Nhân Trí"`.
- Đồng bộ thông điệp Marquee/Hero với `activeLevelVis` (nếu `CAP_1` đang ẩn trong `levelVisibility`, không tự động hiển thị câu "Tiểu học Lớp 3–5" ở các dòng chữ mặc định).

### 2.3. Tách tải lười (Lazy Load) cho khách vãng lai

Trong `src/components/FrontendPortal.tsx`:
- Chuyển các import sau sang `React.lazy`:
  - `LiveSyncTimetableHub`
  - `SchoolGradebookAppView`
  - `UniversalCameraIntakeModal`
  - `QuickClassHub`
  - `ResultsAndAiReportPreview`
- Bọc vị trí render bằng `<Suspense fallback={<div className="p-6 text-center text-xs text-slate-500">Đang tải phân hệ...</div>}>`.

Trong `src/App.tsx`:
- Thay `import { onAuthStateChanged } from 'firebase/auth'` tĩnh ở đầu file bằng helper `loadFirebaseAuth()` sử dụng `await import('firebase/auth')`.
- Chỉ gọi `loadFirebaseAuth()` khi: (a) người dùng mở modal Đăng nhập / chuyển sang chế độ `PARENT` hoặc `TEACHER_STUDENT`, hoặc (b) URL có query `?view=cms` hoặc cookie/session hint đã từng đăng nhập.

## 3. Master Prompt dán trực tiếp vào Google AI Studio (Phase 1)

```text
Bạn là Senior Fullstack Engineer phụ trách nâng cấp hệ thống Trung Tâm Nhân Trí (React 19 + Vite 8 + Tailwind v4 + Cloudflare Workers/D1/KV/R2).
Hãy thực hiện ĐÚNG VÀ ĐỦ PHASE 1 theo các yêu cầu dưới đây. Tuyệt đối KHÔNG dùng AI/LLM API mới (Zero-LLM), KHÔNG thay đổi giao diện CMS quản trị, KHÔNG xóa dữ liệu hiện có.

NHIỆM VỤ PHASE 1:
1. Tối ưu `/api/v1/bootstrap` trong `worker/index.ts` và `worker/lib/storage.ts`:
   - Nâng `KV_BOOTSTRAP_CACHE_KEY` lên `'nhantri:bootstrap:public:v2'`.
   - Trong `/api/v1/bootstrap`, chỉ trả `editorialArticles` tối đa 12 bài dạng tóm tắt (bỏ `body`, `contentHtml`, `blocks`, gắn cờ `isSummaryOnly: true`) kèm trường `editorialArticlesTotal`.
   - Bổ sung endpoint `GET /api/articles/:slug` trả chi tiết 1 bài viết đã resolve dynamic tokens, dùng `getEdgeCachedJson` / `putEdgeCachedJson` với tag `['news']` (TTL 300s).
2. Cập nhật client đọc bài viết trong `src/lib/api.ts` và `src/components/FrontendPortal.tsx`:
   - Thêm `fetchArticleBySlug(slug)` có cache `Map` trong RAM.
   - Khi mở bài viết có `isSummaryOnly`, tải chi tiết từ `/api/articles/:slug` với trạng thái loading gọn nhẹ.
3. Sửa lỗi dữ liệu & đồng bộ hiển thị:
   - Trong `src/components/FacultyDirectoryShowcase.tsx`: sửa `formatRoomDisplay` và JSX để không bao giờ lặp chữ `Phòng Phòng 1`.
   - Trong `src/components/FrontendPortal.tsx`: sửa chính tả `TT Nhan Trí 1` thành `TT Nhân Trí 1`; thay thẻ thống kê `3+ Bộ đề` bằng `editorialArticlesTotal` (`60+ Chuyên đề GDPT 2018`); ẩn chữ "Tiểu học" trong các banner mặc định nếu `levelVisibility` đang ẩn `CAP_1`.
   - Trong `index.html`: cập nhật JSON-LD `telephone` thành `+84-383-884-575` và địa chỉ đủ 2 cơ sở (`35 Lý Thường Kiệt` & `80B Lê Lợi, P. Long Xuyên, An Giang`).
4. Tối ưu tải trang ban đầu:
   - Chuyển `LiveSyncTimetableHub`, `SchoolGradebookAppView`, `UniversalCameraIntakeModal`, `QuickClassHub`, `ResultsAndAiReportPreview` trong `FrontendPortal.tsx` sang `React.lazy` + `Suspense`.
   - Chuyển `firebase/auth` trong `src/App.tsx` sang dynamic `import()` chỉ tải khi cần xác thực hoặc vào `?view=cms`.

TIÊU CHÍ NGHIỆM THU:
- `npm run lint` (`tsc --noEmit`) và `npm run build` thành công không lỗi.
- Kích thước JSON `/api/v1/bootstrap` giảm xuống dưới 45 KB (chưa nén).
- Mở bài viết trên trang chủ tải nội dung đầy đủ từ `/api/articles/:slug`.
- Không còn chữ `Phòng Phòng 1` và `TT Nhan Trí 1` trên toàn bộ giao diện.
```

## 4. Checklist kiểm thử sau khi hoàn tất Phase 1

- Chạy `npm run lint` và `npm run build` kiểm tra không có lỗi TypeScript hoặc Vite chunk.
- Kiểm tra `curl -s https://daythemnhantri.com/api/v1/bootstrap | wc -c` xác nhận dung lượng `< 45000` bytes.
- Kiểm tra `GET /api/articles/<slug>` trả `200 OK` và header `X-Edge-Cache: HIT` ở lần gọi thứ hai.
- Kiểm tra trên giao diện di động: thẻ giáo viên hiển thị đúng `Phòng 1`, Footer hiển thị `TT Nhân Trí 1`, bấm đọc bài viết hiển thị mượt mà.
