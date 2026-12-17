import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type { SocialPublisherStatusPayload } from '../lib/socialPostFormatter';

export interface SocialApiSetupGuideDrawerProps {
  open: boolean;
  onClose: () => void;
  statusInfo: SocialPublisherStatusPayload | null;
  refreshingStatus?: boolean;
  onRefreshStatus: () => Promise<void> | void;
}

type GuideTab = 'FACEBOOK' | 'ZALO' | 'SECRETS';

const FB_REQUIRED_PERMISSIONS = [
  { key: 'pages_show_list', note: 'Liệt kê Fanpage bạn quản trị' },
  { key: 'pages_read_engagement', note: 'Đọc tương tác & xác thực Page' },
  { key: 'pages_manage_posts', note: 'Đăng bài & ảnh thương hiệu tự động' },
  { key: 'pages_manage_engagement', note: 'Tự động bình luận link UTM đầu tiên (/comments)' },
] as const;

const FB_ACCOUNTS_QUERY = 'me/accounts?fields=id,name,access_token';

const WRANGLER_SECRET_COMMANDS = [
  'npx wrangler secret put FB_PAGE_ID',
  'npx wrangler secret put FB_PAGE_ACCESS_TOKEN',
  'npx wrangler secret put ZALO_OA_ACCESS_TOKEN',
].join('\n');

const SECRET_KEYS = [
  {
    name: 'FB_PAGE_ID',
    channel: 'Facebook Fanpage',
    desc: 'Mã định danh (id) của Fanpage Nhân Trí lấy từ truy vấn me/accounts.',
  },
  {
    name: 'FB_PAGE_ACCESS_TOKEN',
    channel: 'Facebook Fanpage',
    desc: 'Page Access Token không hết hạn (Expires: Never) dùng gọi Graph API v21.0.',
  },
  {
    name: 'ZALO_OA_ACCESS_TOKEN',
    channel: 'Zalo Official Account',
    desc: 'OA Access Token (OAuth v4) dùng gọi endpoint /v2.0/article/create.',
  },
] as const;

export const SocialApiSetupGuideDrawer: React.FC<SocialApiSetupGuideDrawerProps> = ({
  open,
  onClose,
  statusInfo,
  refreshingStatus = false,
  onRefreshStatus,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('FACEBOOK');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleCopy(id: string, text: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    });
  }

  const fbReady = Boolean(statusInfo?.fbFanpageConfigured);
  const zaloReady = Boolean(statusInfo?.zaloOaConfigured);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-api-setup-guide-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-950 text-white px-4 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Cấu hình Cloudflare Workers Secrets · Bảo mật máy chủ</span>
            </p>
            <h3 id="social-api-setup-guide-title" className="text-base sm:text-lg font-extrabold leading-snug">
              Hướng dẫn cài Token Facebook Fanpage &amp; Zalo OA
            </h3>
            <p className="text-xs text-slate-300">
              Khóa bí mật chỉ được lưu trên Cloudflare Workers Secrets — không nhập hoặc lưu trên trình duyệt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn cài Token"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-900 text-white px-4 sm:px-6 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 ${
                fbReady
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                FB Fanpage: {fbReady ? `Đã kết nối (${statusInfo?.pageIdMasked || 'OK'})` : 'Chưa gắn Secret'}
              </span>
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 ${
                zaloReady
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Zalo OA: {zaloReady ? 'Đã kết nối' : 'Chưa gắn Secret'}</span>
            </span>
          </div>
          <button
            type="button"
            disabled={refreshingStatus}
            onClick={() => void onRefreshStatus()}
            className="min-h-[34px] px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-100 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
            <span>{refreshingStatus ? 'Đang kiểm tra...' : 'Kiểm tra lại'}</span>
          </button>
        </div>

        <div className="px-4 sm:px-6 pt-3 bg-slate-50 border-b border-slate-200 flex gap-2 overflow-x-auto shrink-0">
          {(
            [
              { id: 'FACEBOOK', label: '1. Facebook Fanpage' },
              { id: 'ZALO', label: '2. Zalo OA' },
              { id: 'SECRETS', label: '3. Cloudflare Secrets' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-3.5 rounded-t-xl text-xs font-extrabold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-blue-900 border-blue-900'
                  : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 text-xs text-slate-700 leading-relaxed">
          {activeTab === 'FACEBOOK' && (
            <>
              <div
                className={`rounded-xl p-3.5 border flex items-start gap-2.5 ${
                  fbReady
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-blue-50 border-blue-200 text-blue-950'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    {fbReady
                      ? `Facebook Fanpage API đã sẵn sàng (${statusInfo?.pageIdMasked || 'Đã cấu hình'}).`
                      : 'Facebook Fanpage chưa gắn Secret — hiện đang chạy chế độ Hữu cơ 1-chạm.'}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Thực hiện đủ 4 bước dưới đây để lấy <strong>FB_PAGE_ID</strong> và{' '}
                    <strong>FB_PAGE_ACCESS_TOKEN</strong> không hết hạn (<em>Expires: Never</em>) cho Graph API v21.0.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Bước 1 · Tạo Meta App (chế độ Development)
                  </h4>
                  <a
                    href="https://developers.facebook.com/apps/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Meta Developers</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p>
                  Chọn <strong>Create App → Other → Business</strong> (đặt tên ví dụ{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px]">
                    NhanTri Auto Publisher
                  </code>
                  ).
                </p>
                <p className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-600">
                  <strong>Lưu ý quan trọng:</strong> Vì ứng dụng chỉ đăng lên Fanpage do chính bạn làm Quản trị viên nên
                  giữ ở chế độ <strong>Development</strong> và <strong>không cần gửi App Review</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Bước 2 · Lấy User Token ngắn hạn đủ 4 quyền
                  </h4>
                  <a
                    href="https://developers.facebook.com/tools/explorer/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Graph API Explorer</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p>
                  Trong <strong>Graph API Explorer</strong>, chọn đúng Meta App vừa tạo ở mục <em>Meta App</em>, chọn{' '}
                  <strong>User Token</strong> và thêm đủ 4 quyền khớp với hệ thống:
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {FB_REQUIRED_PERMISSIONS.map((perm) => (
                    <div
                      key={perm.key}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <code className="font-mono font-bold text-[11px] text-blue-900 break-all">{perm.key}</code>
                        <p className="text-[11px] text-slate-600 mt-0.5">{perm.note}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(perm.key, perm.key)}
                        aria-label={`Sao chép quyền ${perm.key}`}
                        className="min-h-[32px] min-w-[32px] rounded-lg bg-white border border-slate-200 hover:bg-blue-50 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {copiedId === perm.key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600">
                  Sau khi chọn đủ 4 quyền, bấm <strong>Generate Access Token</strong> và xác nhận cho Fanpage Trung Tâm
                  Nhân Trí.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Bước 3 · Đổi sang Page Token KHÔNG HẾT HẠN (Expires: Never)
                  </h4>
                  <a
                    href="https://developers.facebook.com/tools/debug/accesstoken/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Access Token Debugger</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Dán User Token ở Bước 2 vào <strong>Access Token Debugger</strong> → bấm{' '}
                    <strong>Extend Access Token</strong> ở cuối trang để lấy <em>Long-Lived User Token</em>.
                  </li>
                  <li>
                    Quay lại <strong>Graph API Explorer</strong>, dán <em>Long-Lived User Token</em> vào ô Access Token
                    và chạy truy vấn <strong>GET</strong> dưới đây:
                  </li>
                </ol>
                <div className="rounded-xl bg-slate-950 text-slate-100 p-3 flex items-center justify-between gap-2">
                  <code className="font-mono text-xs text-amber-300 break-all">{FB_ACCOUNTS_QUERY}</code>
                  <button
                    type="button"
                    onClick={() => handleCopy('fb-query', FB_ACCOUNTS_QUERY)}
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'fb-query' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'fb-query' ? 'Đã chép' : 'Copy'}</span>
                  </button>
                </div>
                <p>
                  Trong kết quả JSON của Fanpage Nhân Trí, lấy trường{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold">id</code> dán vào{' '}
                  <strong>FB_PAGE_ID</strong> và{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold">access_token</code> dán vào{' '}
                  <strong>FB_PAGE_ACCESS_TOKEN</strong>. Kiểm tra lại trên Access Token Debugger thấy dòng{' '}
                  <strong className="text-emerald-700">Expires: Never</strong> là hoàn tất.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-amber-950">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-extrabold">Bước 4 · Cảnh báo vận hành</p>
                  <p className="text-[11px] mt-0.5">
                    Nếu bạn đổi mật khẩu Facebook cá nhân hoặc gỡ quyền Quản trị viên khỏi Fanpage, Page Token sẽ tự
                    động bị thu hồi. Khi đó chỉ cần lặp lại Bước 2 và Bước 3 để cấp token mới.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'ZALO' && (
            <>
              <div
                className={`rounded-xl p-3.5 border flex items-start gap-2.5 ${
                  zaloReady
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-blue-50 border-blue-200 text-blue-950'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    {zaloReady
                      ? 'Zalo OA API đã gắn Secret và sẵn sàng xuất bản bài viết.'
                      : 'Zalo OA chưa gắn Secret — hiện đang chạy chế độ Hữu cơ 1-chạm.'}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Hệ thống gọi trực tiếp endpoint{' '}
                    <code className="font-mono font-bold">https://openapi.zalo.me/v2.0/article/create</code> bằng biến{' '}
                    <strong>ZALO_OA_ACCESS_TOKEN</strong>.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Bước 1 · Truy cập Zalo Developers &amp; Liên kết Official Account
                  </h4>
                  <a
                    href="https://developers.zalo.me/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Zalo Developers</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p>
                  Đăng nhập tài khoản quản trị → chọn ứng dụng của <strong>Trung Tâm Nhân Trí</strong> → vào mục{' '}
                  <strong>Official Account → Quản lý Official Account</strong> → liên kết với{' '}
                  <strong>Zalo OA Trung Tâm Nhân Trí</strong> (OA đã xác thực).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-extrabold text-slate-900 text-sm">
                  Bước 2 · Cấp quyền Quản lý bài viết (Article API)
                </h4>
                <p>
                  Trong mục <strong>Thiết lập quyền (Permissions)</strong> của ứng dụng, bật quyền quản lý bài viết OA (
                  <em>Article / Content Management</em>) để cho phép tạo bài viết qua endpoint{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px]">
                    /v2.0/article/create
                  </code>
                  .
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Bước 3 · Lấy ZALO_OA_ACCESS_TOKEN qua Công cụ API Explorer (OAuth v4)
                  </h4>
                  <a
                    href="https://developers.zalo.me/tools/explorer"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Zalo API Explorer</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p>
                  Chọn loại <strong>OA Access Token (v4)</strong> → chọn ứng dụng &amp; <strong>Zalo OA Nhân Trí</strong>{' '}
                  → bấm <strong>Lấy Access Token</strong> → sao chép chuỗi token để dán vào biến{' '}
                  <strong>ZALO_OA_ACCESS_TOKEN</strong> ở Tab 3.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-amber-950">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-extrabold">Bước 4 · Lưu ý quan trọng về thời hạn Zalo OA Token (~25 giờ)</p>
                  <p className="text-[11px] mt-0.5">
                    Theo chuẩn OAuth v4 của Zalo, OA Access Token mặc định có hạn khoảng <strong>25 giờ</strong>. Nếu
                    trung tâm chỉ đăng định kỳ vài bài/tuần, khuyến nghị sử dụng{' '}
                    <strong>Chế độ Hữu cơ 1-chạm (Copy nội dung + Tải ảnh thẻ Nhân Trí)</strong> ngay trong Studio; chỉ
                    cập nhật <strong>ZALO_OA_ACCESS_TOKEN</strong> khi chạy đợt xuất bản tự động.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'SECRETS' && (
            <>
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-blue-900" />
                    <span>Cách 1 · Dán trực tiếp trên Cloudflare Dashboard (Không cần cài CLI)</span>
                  </h4>
                  <a
                    href="https://dash.cloudflare.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Mở Cloudflare Dashboard</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-800 font-medium">
                  Đường dẫn: <strong>Cloudflare Dashboard → Workers &amp; Pages →</strong>{' '}
                  <code className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-950 font-mono font-bold">
                    trungtamdaythemnhantri
                  </code>{' '}
                  <strong>→ Settings → Variables and Secrets → Add</strong> (chọn kiểu <strong>Secret</strong>).
                </p>

                <div className="space-y-2">
                  {SECRET_KEYS.map((item) => {
                    const isConfigured =
                      item.name === 'ZALO_OA_ACCESS_TOKEN' ? zaloReady : fbReady;
                    return (
                      <div
                        key={item.name}
                        className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="font-mono font-extrabold text-slate-900 text-xs">{item.name}</code>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isConfigured
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {isConfigured ? 'Đã gắn' : 'Chưa gắn'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.name, item.name)}
                          className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 border border-slate-200 font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copiedId === item.name ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === item.name ? 'Đã chép' : 'Copy tên'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-slate-700" />
                    <span>Cách 2 · Dán nhanh qua Terminal (Wrangler CLI)</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleCopy('wrangler-cmds', WRANGLER_SECRET_COMMANDS)}
                    className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'wrangler-cmds' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === 'wrangler-cmds' ? 'Đã chép lệnh' : 'Copy toàn bộ lệnh'}</span>
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {WRANGLER_SECRET_COMMANDS}
                </pre>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-extrabold text-blue-950">Xác minh kết nối ngay sau khi lưu Secret</p>
                  <p className="text-[11px] text-blue-900/80 mt-0.5">
                    Bấm nút bên cạnh để gọi lại kiểm tra trạng thái từ máy chủ Worker mà không cần tải lại trang.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={refreshingStatus}
                  onClick={() => void onRefreshStatus()}
                  className="min-h-[44px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshingStatus ? 'animate-spin' : ''}`} />
                  <span>{refreshingStatus ? 'Đang kiểm tra...' : 'Kiểm tra lại kết nối ngay'}</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={refreshingStatus}
            onClick={() => void onRefreshStatus()}
            className="min-h-[42px] px-4 rounded-xl bg-white hover:bg-blue-50 text-blue-900 border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
            <span>Kiểm tra lại kết nối ngay</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Đóng hướng dẫn
          </button>
        </div>
      </div>
    </div>
  );
};
