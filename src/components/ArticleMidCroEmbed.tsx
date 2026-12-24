import React, { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Cpu,
  MessageCircle,
  QrCode,
  Sparkles,
} from 'lucide-react';
import type {
  CampusInfo,
  CoursePackage,
  DynamicTokensPayload,
  EditorialArticle,
  SchoolInfo,
  SiteConfig,
} from '../types';
import { apiRequest } from '../lib/api';
import { getArticleMediaSlot } from '../lib/articleMediaRegistry';
import { pillarIdToSet } from '../lib/brandGalleryConfig';
import type { MiniExamRoadmapClaimPayload } from './MiniExamEmbedWidget';

const QuickDiagnosticFunnelWidget = lazy(() =>
  import('./QuickDiagnosticFunnelWidget').then((m) => ({
    default: m.QuickDiagnosticFunnelWidget,
  })),
);

const MiniExamEmbedWidget = lazy(() =>
  import('./MiniExamEmbedWidget').then((m) => ({
    default: m.MiniExamEmbedWidget,
  })),
);

/**
 * Tier 2 of 5-Tier Conversion-First Editorial Flow:
 * Concise 3-bullet Key Takeaways box for busy parents reading on mobile.
 */
export const ArticleKeyTakeawaysBox: React.FC<{
  article: EditorialArticle;
}> = ({ article }) => {
  const bullets = useMemo(() => {
    const out: string[] = [];
    if (article.excerpt) out.push(article.excerpt);
    const html = article.contentHtml || '';
    const h2Matches = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/gi)]
      .map((m) => m[1].replace(/<[^>]+>/g, '').trim())
      .filter(Boolean);
    for (const h of h2Matches) {
      if (out.length >= 3) break;
      if (!out.some((x) => x.includes(h))) out.push(h);
    }
    if (out.length < 3) {
      out.push('Học phí TT29 & lịch học nhóm nhỏ 6–7 HS được đồng bộ tự động theo dữ liệu thực.');
    }
    return out.slice(0, 3);
  }, [article.excerpt, article.contentHtml]);

  return (
    <div className="mt-5 rounded-2xl border border-sky-200 bg-sky-50/75 p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          <span>Tóm tắt nhanh cho Phụ huynh bận rộn</span>
        </p>
        <span className="rounded-md bg-white border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-blue-900">
          Đồng bộ học phí &amp; lịch học tự động
        </span>
      </div>
      <ul className="space-y-1.5 text-xs sm:text-[13px] text-slate-800">
        {bullets.map((line, i) => (
          <li key={i} className="flex items-start gap-2 leading-relaxed">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * Tier 4 Context-Aware Mid-Article Embed:
 * Automatically injects the highest-converting tool matching each pillar:
 * - Pillars A & B -> 60s Smart Diagnostic & Scheduling Funnel
 * - Pillar C -> 5-question BGD 2025 Mini-Exam Widget
 * - Pillars D & E -> 30s Live Tuition & Sibling/Annual Discount Estimator Card
 * - Pillar F -> STEM Digital Portfolio & QR Verification Showcase
 */
export const ArticleMidCroEmbed: React.FC<{
  article: EditorialArticle;
  courses?: CoursePackage[];
  campuses?: CampusInfo[];
  schools?: SchoolInfo[];
  dynamicTokens?: DynamicTokensPayload;
  siteConfig?: Partial<SiteConfig>;
  onJumpToTarget?: (courseId?: string, linkedModule?: string) => void;
  onClaimMiniExamRoadmap?: (payload: MiniExamRoadmapClaimPayload) => void;
}> = ({
  article,
  courses = [],
  campuses = [],
  schools = [],
  dynamicTokens,
  siteConfig,
  onJumpToTarget,
  onClaimMiniExamRoadmap,
}) => {
  const pillar = (article.pillar || 1) as 1 | 2 | 3 | 4 | 5 | 6;
  const slot = getArticleMediaSlot({
    articleId: article.id,
    articleCode: article.brandCoverCode,
    slug: article.slug,
    orderNum: article.orderNum,
  });

  // Pillar D & E live mini-calculator state
  const [estLevel, setEstLevel] = useState<'PRIMARY' | 'THCS' | 'THPT' | 'STEM'>('THCS');
  const [estSiblings, setEstSiblings] = useState<1 | 2 | 3>(1);
  const [estAnnual, setEstAnnual] = useState(false);

  const hotline = siteConfig?.hotlineZalo || dynamicTokens?.flatTokens?.zalo_phone || '0383.88.45.75';

  // Pillar A & B: Quick 60-Second Diagnostic & Scheduling Funnel
  if (pillar === 1 || pillar === 2) {
    return (
      <div className="my-6 rounded-2xl border border-blue-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/60 p-3 sm:p-4">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 mb-2">
          Công cụ Tra cứu Lịch trống &amp; Học phí TT29 theo Trường Long Xuyên (60 giây)
        </p>
        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
              Đang tải phễu chẩn đoán lịch học 60 giây...
            </div>
          }
        >
          <QuickDiagnosticFunnelWidget
            courses={courses}
            campuses={campuses}
            schools={schools}
          />
        </Suspense>
      </div>
    );
  }

  // Pillar C: 5-Question Mini-Exam Widget right inside the article
  if (pillar === 3) {
    return (
      <div className="my-6">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-blue-200 bg-slate-50 p-4 text-xs text-slate-500">
              Đang tải bài luyện nhanh 5 câu chuẩn BGD 2025...
            </div>
          }
        >
          <MiniExamEmbedWidget
            examId="default-diagnostic-5"
            limit={5}
            label="Luyện thử nhanh 5 câu chuẩn GDPT 2018 & Chấm điểm tức thì"
            slug={article.slug}
            onClaimRoadmap={(payload) => {
              if (onClaimMiniExamRoadmap) onClaimMiniExamRoadmap(payload);
              else onJumpToTarget?.(article.linkedCourseId, payload.summaryText);
            }}
          />
        </Suspense>
      </div>
    );
  }

  // Pillar D & E: Live 30s Tuition & Sibling/Annual Discount Card
  if (pillar === 4 || pillar === 5) {
    const basePrices: Record<'PRIMARY' | 'THCS' | 'THPT' | 'STEM', { label: string; price: number }> = {
      PRIMARY: {
        label: 'Tiểu học (Kỹ năng TT29)',
        price: dynamicTokens?.courses?.primary_skills?.priceNum || 1100000,
      },
      THCS: {
        label: 'THCS Trọn gói (Lớp 6–9)',
        price: dynamicTokens?.courses?.thcs_full?.priceNum || 1850000,
      },
      THPT: {
        label: 'THPT Chuyên sâu (1 môn)',
        price: dynamicTokens?.courses?.thpt_subject?.priceNum || 650000,
      },
      STEM: {
        label: 'STEM Độc bản (1 khóa)',
        price: dynamicTokens?.courses?.software_coding?.priceNum || 750000,
      },
    };
    const siblingPct =
      estSiblings === 3
        ? dynamicTokens?.discounts?.sibling_3_pct ?? 10
        : estSiblings === 2
          ? dynamicTokens?.discounts?.sibling_2_pct ?? 5
          : 0;
    const annualPct = estAnnual ? dynamicTokens?.discounts?.annual_pct ?? 10 : 0;
    const totalDiscountPct = Math.min(25, siblingPct + annualPct);
    const base = basePrices[estLevel].price;
    const finalMonthly = Math.round(base * (1 - totalDiscountPct / 100));

    return (
      <aside className="my-6 rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/70 via-white to-blue-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5" />
              <span>Thẻ Ước tính Học phí &amp; Ưu đãi 30 giây (Đồng bộ trực tiếp D1)</span>
            </p>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-950 mt-0.5">
              Minh bạch từng khoản thu · Không phát sinh phụ phí
            </h4>
          </div>
          <span className="rounded-lg bg-teal-900 px-3 py-1.5 text-sm font-extrabold text-white tabular-nums">
            {finalMonthly.toLocaleString('vi-VN')}đ / tháng
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.keys(basePrices) as Array<keyof typeof basePrices>).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setEstLevel(k)}
              className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer transition ${
                estLevel === k
                  ? 'border-[#0F2942] bg-[#0F2942] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {basePrices[k].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">Số con theo học:</span>
            {([1, 2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setEstSiblings(n)}
                className={`min-h-[34px] px-2.5 rounded-lg font-bold cursor-pointer ${
                  estSiblings === n ? 'bg-teal-700 text-white' : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                {n} con
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={estAnnual}
              onChange={(e) => setEstAnnual(e.target.checked)}
              className="h-4 w-4 accent-teal-700"
            />
            <span>Đóng theo năm (-{dynamicTokens?.discounts?.annual_pct ?? 10}%)</span>
          </label>
          {totalDiscountPct > 0 && (
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-extrabold text-emerald-900">
              Đang cộng dồn ưu đãi -{totalDiscountPct}%
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onJumpToTarget?.(article.linkedCourseId, 'Dự toán 30 giây')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <span>Mở Bảng Dự toán Đầy đủ &amp; Học thử</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <span className="text-[11px] text-slate-600">
            Cần hỏi thêm? Nhắn Zalo Cô Mẫn: <strong className="font-mono">{hotline}</strong>
          </span>
        </div>
      </aside>
    );
  }

  // Pillar F: STEM Student Portfolio Showcase Card
  return (
    <aside className="my-6 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-950 via-[#0F2942] to-slate-900 p-5 text-white space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5" />
            <span>Showcase Sản phẩm STEM Học sinh · Hồ sơ Năng lực Số QR</span>
          </p>
          <h4 className="text-base font-extrabold mt-1">
            Mỗi sản phẩm Arduino, Phần mềm, Video của con được lưu thành Digital Portfolio có QR xác thực
          </h4>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300">
          <QrCode className="h-4 w-4" />
          <span>{slot?.articleCode || 'F-01'} · Zero-PII QR</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl bg-white/10 border border-white/15 p-3">
          <p className="font-extrabold text-amber-300">Lập trình Phần mềm</p>
          <p className="text-slate-200 mt-1">Học sinh tự viết game giáo dục &amp; ứng dụng web thực tế.</p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/15 p-3">
          <p className="font-extrabold text-emerald-300">Arduino – Robotics</p>
          <p className="text-slate-200 mt-1">Lắp ráp mạch cảm biến &amp; xe robot tự hành ngay tại Lab.</p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/15 p-3">
          <p className="font-extrabold text-sky-300">Video &amp; Tin học Nâng cao</p>
          <p className="text-slate-200 mt-1">Làm chủ kịch bản quay dựng &amp; thuyết trình báo cáo dữ liệu.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onJumpToTarget?.(article.linkedCourseId || 'arduino_robotics', 'Lộ trình Kép STEM')}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
        >
          <span>Đăng ký trải nghiệm Phòng Lab STEM</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <a
          href="/ho-so/NT-DEMO-01"
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white"
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>Xem mẫu Hồ sơ Năng lực QR</span>
        </a>
      </div>
    </aside>
  );
};

/**
 * Tier 5 Conversion Footer:
 * - Context-aware 1-tap Zalo CTA to Cô Mẫn pre-filled with the exact article title + UTM tracking
 * - "3 bài viết tiếp theo trong cùng lộ trình" to retain parents reading deeply in the pillar
 */
export const ArticleCroConversionFooter: React.FC<{
  article: EditorialArticle;
  allArticles: EditorialArticle[];
  siteConfig?: Partial<SiteConfig>;
  onJumpToTarget?: (courseId?: string, linkedModule?: string) => void;
  onSelectNextArticle: (next: EditorialArticle) => void;
}> = ({ article, allArticles, siteConfig, onJumpToTarget, onSelectNextArticle }) => {
  const pillarCode = pillarIdToSet(article.pillar);
  const hotline = siteConfig?.hotlineZalo || '0383.88.45.75';
  const hotlineDigits = hotline.replace(/[^0-9]/g, '') || '0383884575';
  const cleanTitle = String(article.title || '').slice(0, 120);
  const utmQuery = `utm_source=knowledge_library&utm_campaign=pillar_${pillarCode}&utm_content=${encodeURIComponent(article.slug || article.id)}`;
  const zaloHref = `https://zalo.me/${encodeURIComponent(hotlineDigits)}?${utmQuery}`;

  const [copiedMsg, setCopiedMsg] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadGrade, setLeadGrade] = useState('8');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadTrackingCode, setLeadTrackingCode] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);

  const prefilledZaloText = `Chào Cô Mẫn, phụ huynh vừa đọc bài "${cleanTitle}" trên daythemnhantri.com (${article.brandCoverCode || pillarCode}) và muốn nhờ tư vấn xếp lịch học phù hợp cho con tại Long Xuyên.`;

  const handleSubmitArticleLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = leadPhone.replace(/[^0-9]/g, '');
    if (leadName.trim().length < 2 || cleanPhone.length < 9) {
      setLeadError('Vui lòng nhập họ tên phụ huynh và số điện thoại/Zalo hợp lệ.');
      return;
    }
    setLeadSubmitting(true);
    setLeadError(null);
    try {
      const res = await apiRequest<{ trackingCode?: string; lead?: { trackingCode?: string } }>(
        '/api/v1/unified-leads',
        {
          method: 'POST',
          body: JSON.stringify({
            source: 'KNOWLEDGE_LIBRARY',
            applicantRole: 'PARENT',
            parentName: leadName.trim(),
            phone: cleanPhone,
            grade: Number(leadGrade) || 8,
            courseId: article.linkedCourseId || undefined,
            utmSource: 'knowledge_library',
            utmCampaign: `pillar_${pillarCode}`,
            note: `[utm_content=${article.slug}] Đọc bài ${article.brandCoverCode || pillarCode}: ${cleanTitle}`,
          }),
        },
      );
      setLeadTrackingCode(res.trackingCode || res.lead?.trackingCode || `NT-${pillarCode}`);
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Chưa gửi được yêu cầu — vui lòng nhắn Zalo Cô Mẫn.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  const nextThreeInPillar = useMemo(() => {
    const samePillar = allArticles
      .filter((a) => a.status === 'PUBLISHED' && a.pillar === article.pillar && a.id !== article.id)
      .sort((a, b) => (a.orderNum || 999) - (b.orderNum || 999));
    if (samePillar.length === 0) return [];
    const currentOrder = article.orderNum || 0;
    const after = samePillar.filter((a) => (a.orderNum || 0) > currentOrder);
    const before = samePillar.filter((a) => (a.orderNum || 0) <= currentOrder);
    return [...after, ...before].slice(0, 3);
  }, [allArticles, article.id, article.pillar, article.orderNum]);

  return (
    <div className="mt-8 space-y-6">
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/90 via-white to-sky-50/80 p-4 sm:p-5 space-y-3.5">
        <div className="space-y-1">
          <p className="text-xs font-extrabold text-[#0F2942] uppercase tracking-wide">
            Tư vấn trực tiếp theo đúng nội dung bài viết · Trụ cột {pillarCode}
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang · Hotline/Zalo Cô Mẫn:{' '}
            <strong className="font-mono text-[#0F2942]">{hotline}</strong>
          </p>
        </div>

        {/* Compact 3-field quick lead capture with knowledge_library UTM attribution */}
        {leadTrackingCode ? (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 space-y-1">
            <p className="font-extrabold">
              Đã ghi nhận đăng ký tư vấn · Mã theo dõi:{' '}
              <span className="font-mono text-[#0F2942]">{leadTrackingCode}</span>
            </p>
            <p>Cô Mẫn sẽ đối chiếu lịch trống theo trường của con và phản hồi qua Zalo trong ít phút.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmitArticleLead} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Họ tên Phụ huynh *"
              aria-label="Họ tên Phụ huynh"
              className="sm:col-span-4 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
            />
            <input
              type="tel"
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              placeholder="SĐT / Zalo nhận tư vấn *"
              aria-label="Số điện thoại Zalo"
              className="sm:col-span-3 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
            />
            <select
              value={leadGrade}
              onChange={(e) => setLeadGrade(e.target.value)}
              aria-label="Khối lớp của con"
              className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((g) => (
                <option key={g} value={String(g)}>
                  Lớp {g}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={leadSubmitting}
              className="sm:col-span-3 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 px-3 text-xs font-extrabold text-slate-950 cursor-pointer disabled:opacity-60"
            >
              {leadSubmitting ? 'Đang gửi...' : 'Nhận lịch học thử'}
            </button>
          </form>
        )}

        {leadError && <p className="text-[11px] font-bold text-rose-700">{leadError}</p>}

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={zaloHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              try {
                navigator.clipboard?.writeText(prefilledZaloText);
                setCopiedMsg(true);
                window.setTimeout(() => setCopiedMsg(false), 3000);
              } catch {
                // Ignore clipboard denial
              }
            }}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 text-white text-xs font-extrabold inline-flex items-center gap-2"
          >
            <MessageCircle className="w-4 h-4 shrink-0 text-amber-300" />
            <span>Nhắn Zalo Cô Mẫn ({hotline}) tư vấn đúng vấn đề bài này</span>
          </a>

          <button
            type="button"
            onClick={() => onJumpToTarget?.(article.linkedCourseId, article.linkedModule)}
            className="min-h-[42px] px-4 py-2.5 rounded-xl border border-blue-300 bg-white hover:bg-blue-50 text-blue-950 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
          >
            <span>Dự toán 30s &amp; Đăng ký học thử</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {copiedMsg && (
          <p className="text-[11px] font-semibold text-emerald-700">
            Đã sao chép sẵn lời nhắn kèm tiêu đề bài viết — Phụ huynh chỉ cần dán gửi Cô Mẫn trên Zalo!
          </p>
        )}
      </div>

      {nextThreeInPillar.length > 0 && (
        <div className="space-y-3 border-t border-slate-200 pt-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-[#0F2942]" />
            <span>3 bài viết tiếp theo trong cùng lộ trình Trụ cột {pillarCode}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {nextThreeInPillar.map((next) => (
              <button
                key={next.id}
                type="button"
                onClick={() => onSelectNextArticle(next)}
                className="text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/70 hover:border-blue-300 p-3 transition cursor-pointer space-y-1.5"
              >
                <span className="inline-block rounded bg-[#0F2942]/10 px-1.5 py-0.5 text-[10px] font-extrabold font-mono text-[#0F2942]">
                  {next.brandCoverCode || `Trụ cột ${pillarCode}`}
                </span>
                <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                  {next.title}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800">
                  <span>Đọc tiếp</span>
                  <ArrowRight className="h-3 w-3" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
