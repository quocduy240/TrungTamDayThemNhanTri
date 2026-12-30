import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Edit3,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { EditorialArticle } from '../types';
import { fetchBrandGalleryInventory, type BrandGalleryInventoryItem } from '../lib/api';
import {
  auditArticleCatalog,
  type ArticleAuditResult,
} from '../lib/articleQualityAuditor';
import { PILLAR_PALETTES, type ArticlePillarCode } from '../lib/articleMediaRegistry';
import {
  getArticlePhotoRolloutStats,
  getArticlePhotoSet,
} from '../lib/articlePhotoSets';

type AuditorQuickFilter =
  | 'ALL'
  | 'MISSING_R2'
  | 'HARDCODED_PRICE'
  | 'CRO_UNDER_80';

interface ArticleQualityAuditorPanelProps {
  articles: EditorialArticle[];
  onEditArticle: (article: EditorialArticle) => void;
  onUploadArticleCover: (articleCode: string) => void;
}

const PILLARS: readonly ArticlePillarCode[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export const ArticleQualityAuditorPanel: React.FC<ArticleQualityAuditorPanelProps> = ({
  articles,
  onEditArticle,
  onUploadArticleCover,
}) => {
  const [r2Inventory, setR2Inventory] = useState<BrandGalleryInventoryItem[]>([]);
  const [loadingR2, setLoadingR2] = useState(false);
  const [quickFilter, setQuickFilter] = useState<AuditorQuickFilter>('ALL');
  const [pillarFilter, setPillarFilter] = useState<'ALL' | ArticlePillarCode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadInventory = async () => {
    setLoadingR2(true);
    try {
      const res = await fetchBrandGalleryInventory();
      setR2Inventory(res.items || []);
    } catch {
      setR2Inventory([]);
    } finally {
      setLoadingR2(false);
    }
  };

  useEffect(() => {
    void loadInventory();
  }, []);

  const articleById = useMemo(() => {
    const map = new Map<string, EditorialArticle>();
    for (const a of articles) map.set(a.id, a);
    return map;
  }, [articles]);

  const summary = useMemo(
    () => auditArticleCatalog(articles, r2Inventory),
    [articles, r2Inventory],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.results.filter((row) => {
      if (pillarFilter !== 'ALL' && row.pillarCode !== pillarFilter) return false;
      if (quickFilter === 'MISSING_R2' && row.hasRealR2Photo) return false;
      if (quickFilter === 'HARDCODED_PRICE' && row.hardcodedPrices.length === 0) return false;
      if (quickFilter === 'CRO_UNDER_80' && row.score >= 80) return false;
      if (!q) return true;
      return (
        row.articleCode.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.slug.toLowerCase().includes(q)
      );
    });
  }, [summary.results, pillarFilter, quickFilter, searchQuery]);

  const progressPct =
    summary.totalArticles > 0
      ? Math.round((summary.realR2PhotoCount / summary.totalArticles) * 100)
      : 0;
  const photoRollout = useMemo(() => getArticlePhotoRolloutStats(), []);

  return (
    <div className="space-y-4">
      {/* Header Progress Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Bộ Kiểm định Chất lượng &amp; CRO 60 Bài viết (Zero-LLM · Rule 0–100đ)</span>
            </p>
            <h4 className="text-base font-extrabold text-slate-950 mt-0.5">
              Tiến độ chuẩn hóa 60 bài &amp; 60 ảnh R2 độc bản ({summary.realR2PhotoCount}/{summary.totalArticles})
            </h4>
          </div>
          <button
            type="button"
            onClick={() => void loadInventory()}
            disabled={loadingR2}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingR2 ? 'animate-spin' : ''}`} />
            <span>Quét lại kho R2</span>
          </button>
        </div>

        {/* Visual Progress Bars: R2 Covers + 4-Photo Editorial Rollout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Ảnh bìa R2 tải lên từ CMS</span>
              <span className="font-mono text-[#0F2942]">
                {summary.realR2PhotoCount}/{summary.totalArticles} ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0F2942] via-blue-700 to-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, progressPct)}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Bộ 4 ảnh thực theo ngữ cảnh (Đợt {photoRollout.completedBatches}/{photoRollout.totalBatches})</span>
              <span className="font-mono text-emerald-800">
                {photoRollout.completedArticles}/{photoRollout.totalArticles} bài · {photoRollout.completedPhotos}/{photoRollout.targetPhotos} ảnh
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-300"
                style={{ width: `${Math.min(100, photoRollout.percentComplete)}%` }}
              />
            </div>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold text-slate-500">Điểm TB toàn kho</p>
            <p className="text-xl font-extrabold text-[#0F2942] tabular-nums">{summary.avgScore}/100</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-bold text-emerald-800">Đạt chuẩn &gt;= 80đ</p>
            <p className="text-xl font-extrabold text-emerald-900 tabular-nums">
              {summary.passing80Count}/{summary.totalArticles}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
            <p className="text-[11px] font-bold text-blue-800">Ảnh bìa độc bản 1-1</p>
            <p className="text-xl font-extrabold text-blue-950 tabular-nums">
              {summary.uniqueCoverCount}/{summary.totalArticles}
            </p>
          </div>
          <div
            className={`rounded-xl border p-3 ${
              summary.articlesWithHardcodedPrices > 0
                ? 'border-rose-200 bg-rose-50/80'
                : 'border-emerald-200 bg-emerald-50/60'
            }`}
          >
            <p className="text-[11px] font-bold text-slate-700">Giá tiền hardcode</p>
            <p className="text-xl font-extrabold text-slate-950 tabular-nums">
              {summary.articlesWithHardcodedPrices} bài
            </p>
          </div>
          <div
            className={`rounded-xl border p-3 ${
              summary.articlesWithDeprecatedAi > 0
                ? 'border-amber-300 bg-amber-50'
                : 'border-emerald-200 bg-emerald-50/60'
            }`}
          >
            <p className="text-[11px] font-bold text-slate-700">Từ khóa AI cũ</p>
            <p className="text-xl font-extrabold text-slate-950 tabular-nums">
              {summary.articlesWithDeprecatedAi} bài
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['ALL', `Tất cả (${summary.totalArticles})`],
              ['MISSING_R2', `Chưa có ảnh R2 thật (${summary.totalArticles - summary.realR2PhotoCount})`],
              ['HARDCODED_PRICE', `Còn giá tiền hardcode (${summary.articlesWithHardcodedPrices})`],
              ['CRO_UNDER_80', `Điểm CRO < 80 (${summary.articlesUnder80})`],
            ] as Array<[AuditorQuickFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setQuickFilter(key)}
              className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                quickFilter === key
                  ? 'bg-[#0F2942] text-white shadow-sm'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPillarFilter('ALL')}
            className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
              pillarFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            6 Trụ cột
          </button>
          {PILLARS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setPillarFilter(code)}
              className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                pillarFilter === code
                  ? 'bg-blue-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Trụ cột {code} · {PILLAR_PALETTES[code].label}
            </button>
          ))}
          <div className="relative ml-auto min-w-[220px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã A-01, tiêu đề, slug..."
              className="min-h-[38px] w-full rounded-xl border border-slate-300 pl-8 pr-3 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Audit Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-3.5 py-3">Mã / Bài viết</th>
                <th className="px-3 py-3 text-center">Điểm</th>
                <th className="px-3 py-3">Ảnh R2</th>
                <th className="px-3 py-3">Token &amp; CRO</th>
                <th className="px-3 py-3">Ghi chú kiểm định</th>
                <th className="px-3.5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row: ArticleAuditResult) => {
                const art = articleById.get(row.articleId);
                return (
                  <tr key={row.articleId} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3.5 py-3 max-w-[300px]">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#0F2942] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                          {row.articleCode}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500">
                          Trụ cột {row.pillarCode}
                        </span>
                      </div>
                      <p className="mt-1 font-bold text-slate-900 line-clamp-2">{row.title}</p>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-block rounded-lg px-2 py-1 font-mono text-xs font-extrabold ${
                          row.score >= 85
                            ? 'bg-emerald-100 text-emerald-900'
                            : row.score >= 70
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {row.score}/100
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {row.hasRealR2Photo ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            R2 thật{' '}
                            {row.r2SizeBytes ? `(${Math.round(row.r2SizeBytes / 1024)} KB)` : ''}
                          </span>
                        </span>
                      ) : (() => {
                        const photoSet = getArticlePhotoSet({
                          articleCode: row.articleCode,
                          articleId: row.articleId,
                          slug: row.slug,
                        });
                        if (photoSet) {
                          return (
                            <span className="inline-flex items-center gap-1 font-bold text-teal-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>4 ảnh thực (Đợt {photoSet.batchNumber})</span>
                            </span>
                          );
                        }
                        return (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Bìa SVG dự phòng</span>
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap space-y-1">
                      <div className="text-[11px] font-semibold text-slate-700">
                        {row.dynamicTokenCount} tokens · {row.hasCroOrDiagram ? 'Có CRO/Sơ đồ' : 'Chưa chèn'}
                      </div>
                      {row.hardcodedPrices.length > 0 && (
                        <div className="text-[10px] font-bold text-rose-700">
                          Giá cứng: {row.hardcodedPrices.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 max-w-[260px] text-[11px] text-slate-600">
                      {row.issues.length === 0 ? (
                        <span className="font-bold text-emerald-700">Đạt chuẩn toàn diện 5/5 tiêu chí.</span>
                      ) : (
                        <ul className="list-disc pl-4 space-y-0.5">
                          {row.issues.slice(0, 2).map((iss, idx) => (
                            <li key={idx}>{iss}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUploadArticleCover(row.articleCode)}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-900 cursor-pointer"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>Ảnh R2</span>
                        </button>
                        {art && (
                          <button
                            type="button"
                            onClick={() => onEditArticle(art)}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Sửa bài</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs font-semibold text-slate-500">
                    Không có bài viết nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
