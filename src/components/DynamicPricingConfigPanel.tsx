import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Database, RefreshCw, Save, Sparkles, Tag } from 'lucide-react';
import type { CoursePackage, DynamicTokensPayload, PricingRulesConfig } from '../types';
import { formatVnd, savePricingRulesAndCourses } from '../lib/api';
import {
  DEFAULT_PRICING_RULES,
  DYNAMIC_TOKEN_CATALOG,
  resolveDynamicTokens,
} from '../lib/dynamicTokensEngine';
import { CoursePackagesCrudManager } from './CoursePackagesCrudManager';

interface DynamicPricingConfigPanelProps {
  courses: CoursePackage[];
  pricingRules?: PricingRulesConfig;
  dynamicTokens?: DynamicTokensPayload;
  onSaved: () => Promise<void>;
  onNotice?: (msg: string) => void;
}

interface CourseDraft {
  id: string;
  title: string;
  grades: string;
  category: 'VAN_HOA' | 'STEM_DOC_BAN';
  courseKey?: string;
  monthlyPrice: number;
  unitLabel: string;
  maxGroupSize: number;
  isActive: boolean;
}

export const DynamicPricingConfigPanel: React.FC<DynamicPricingConfigPanelProps> = ({
  courses,
  pricingRules,
  dynamicTokens,
  onSaved,
  onNotice,
}) => {
  const [courseDrafts, setCourseDrafts] = useState<CourseDraft[]>([]);
  const [rulesDraft, setRulesDraft] = useState<PricingRulesConfig>({
    ...DEFAULT_PRICING_RULES,
    ...(pricingRules || {}),
  });
  const [saving, setSaving] = useState(false);
  const [copiedToken, setCopiedToken] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [savedAtMsg, setSavedAtMsg] = useState('');

  useEffect(() => {
    setCourseDrafts(
      courses.map((c) => ({
        id: c.id,
        title: c.title,
        grades: c.grades,
        category: c.category === 'STEM_DOC_BAN' ? 'STEM_DOC_BAN' : 'VAN_HOA',
        courseKey: c.courseKey,
        monthlyPrice: Number(c.monthlyPrice) || 0,
        unitLabel: c.unitLabel || (c.category === 'STEM_DOC_BAN' ? 'VNĐ/Khóa' : 'VNĐ/Tháng'),
        maxGroupSize: Number(c.maxGroupSize) || 12,
        isActive: c.isActive !== false,
      })),
    );
  }, [courses]);

  useEffect(() => {
    if (pricingRules) {
      setRulesDraft({ ...DEFAULT_PRICING_RULES, ...pricingRules });
    }
  }, [pricingRules]);

  const vanHoaCourses = useMemo(
    () => courseDrafts.filter((c) => c.category !== 'STEM_DOC_BAN'),
    [courseDrafts],
  );
  const stemCourses = useMemo(
    () => courseDrafts.filter((c) => c.category === 'STEM_DOC_BAN'),
    [courseDrafts],
  );

  function updateCourseField<K extends keyof CourseDraft>(id: string, key: K, val: CourseDraft[K]) {
    setCourseDrafts((prev) => prev.map((c) => (c.id === id ? { ...c, [key]: val } : c)));
  }

  async function handleSaveAll() {
    setSaving(true);
    setErrorMsg('');
    setSavedAtMsg('');
    try {
      const res = await savePricingRulesAndCourses({
        pricingRules: rulesDraft,
        courses: courseDrafts.map((c) => ({
          id: c.id,
          title: c.title.trim(),
          monthlyPrice: Math.max(0, Math.round(Number(c.monthlyPrice) || 0)),
          unitLabel: c.unitLabel.trim() || 'VNĐ/Tháng',
          maxGroupSize: Math.max(1, Math.min(40, Math.round(Number(c.maxGroupSize) || 12))),
          isActive: c.isActive,
        })),
      });
      await onSaved();
      const stamp = new Date(res.dynamicTokens?.updatedAt || Date.now()).toLocaleTimeString('vi-VN');
      const msg = `Đã lưu Bảng giá 7 Khóa học & đồng bộ tức thì Biến số động (KV) lúc ${stamp} — 60 Bài viết, Công cụ Dự toán 30s và Trợ lý 24/7 đã tự cập nhật.`;
      setSavedAtMsg(msg);
      onNotice?.(msg);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình bảng giá.');
    } finally {
      setSaving(false);
    }
  }

  function copyToken(token: string) {
    navigator.clipboard?.writeText(token);
    setCopiedToken(token);
    window.setTimeout(() => setCopiedToken((prev) => (prev === token ? '' : prev)), 2000);
  }

  const renderCourseRow = (item: CourseDraft) => (
    <div
      key={item.id}
      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 rounded-xl border border-slate-200 bg-slate-50/70"
    >
      <div className="md:col-span-4 min-w-0">
        <input
          type="text"
          value={item.title}
          onChange={(e) => updateCourseField(item.id, 'title', e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
          aria-label={`Tên khóa học ${item.id}`}
        />
        <p className="text-[11px] text-slate-500 mt-1 truncate">
          {item.grades}
          {item.courseKey ? ` · {{courses.${item.courseKey}.price}}` : ` · {{courses.${item.id}.price}}`}
        </p>
      </div>
      <div className="md:col-span-3">
        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
          Học phí (VNĐ)
        </label>
        <input
          type="number"
          min={0}
          step={50000}
          value={item.monthlyPrice}
          onChange={(e) => updateCourseField(item.id, 'monthlyPrice', Number(e.target.value) || 0)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold font-mono-num text-blue-950"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
          Đơn vị tính
        </label>
        <input
          type="text"
          value={item.unitLabel}
          onChange={(e) => updateCourseField(item.id, 'unitLabel', e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
          Sĩ số tối đa
        </label>
        <input
          type="number"
          min={1}
          max={40}
          value={item.maxGroupSize}
          onChange={(e) => updateCourseField(item.id, 'maxGroupSize', Number(e.target.value) || 12)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold font-mono-num text-slate-900"
        />
      </div>
      <div className="md:col-span-1 flex md:justify-end">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={item.isActive}
            onChange={(e) => updateCourseField(item.id, 'isActive', e.target.checked)}
            className="w-4 h-4 accent-blue-900 rounded"
          />
          <span className="md:hidden">Hiển thị</span>
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Full Detailed CRUD Manager for Every Field of Every Course Package */}
      <CoursePackagesCrudManager
        courses={courses}
        onSaved={onSaved}
        onNotice={onNotice}
      />

      {/* Quick Batch Price & Pricing Rules Matrix + KV Tokens */}
      <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-6 space-y-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            <span>Single Source of Truth · Đồng bộ KV Biến số động Toàn hệ thống</span>
          </p>
          <h2 className="text-lg font-extrabold text-slate-950 mt-1">
            Chỉnh nhanh Hàng loạt Bảng giá ({vanHoaCourses.length} Văn hóa + {stemCourses.length} STEM) &amp; Chính sách Ưu đãi
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Chỉnh sửa 1 lần tại đây — toàn bộ 60 Bài viết SEO, Dự toán học phí 30s và Trợ lý Tư vấn 24/7 tự động nhận giá mới sau 0 giây.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveAll()}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Đang đồng bộ KV...' : 'Lưu Bảng giá & Đồng bộ KV'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}
      {savedAtMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{savedAtMsg}</span>
        </div>
      )}

      {/* Section 1: 3 Văn hóa + 4 STEM */}
      <div className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            1. Khối Văn hóa 3 Cấp ({vanHoaCourses.length} gói · Chuẩn GDPT 2018 &amp; Thông tư 29)
          </h3>
          <div className="space-y-2">{vanHoaCourses.map(renderCourseRow)}</div>
        </div>

        <div className="space-y-2 pt-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
            2. Khối Công nghệ STEM Độc bản ({stemCourses.length} khóa thực chiến Long Xuyên)
          </h3>
          <div className="space-y-2">{stemCourses.map(renderCourseRow)}</div>
        </div>
      </div>

      {/* Section 2: Pricing Rules (Add-ons & Discounts) */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          3. Phụ thu Dịch vụ &amp; Ma trận Ưu đãi Tự động
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Bán trú (VNĐ/Tháng)</span>
            <input
              type="number"
              min={0}
              step={50000}
              value={rulesDraft.boardingFee}
              onChange={(e) =>
                setRulesDraft((r) => ({ ...r, boardingFee: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Đưa rước (VNĐ/Tháng)</span>
            <input
              type="number"
              min={0}
              step={50000}
              value={rulesDraft.shuttleFee}
              onChange={(e) =>
                setRulesDraft((r) => ({ ...r, shuttleFee: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Đóng 12 tháng (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={rulesDraft.annualDiscountPct}
              onChange={(e) =>
                setRulesDraft((r) => ({
                  ...r,
                  annualDiscountPct: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-emerald-800"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Ưu đãi 2 con (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={rulesDraft.sibling2Pct}
              onChange={(e) =>
                setRulesDraft((r) => ({
                  ...r,
                  sibling2Pct: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-emerald-800"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Ưu đãi 3 con (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={rulesDraft.sibling3Pct}
              onChange={(e) =>
                setRulesDraft((r) => ({
                  ...r,
                  sibling3Pct: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-emerald-800"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Ưu đãi 4+ con (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={rulesDraft.sibling4Pct}
              onChange={(e) =>
                setRulesDraft((r) => ({
                  ...r,
                  sibling4Pct: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-emerald-800"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Sĩ số chuẩn lớp</span>
            <input
              type="number"
              min={4}
              max={30}
              value={rulesDraft.maxGroupSize}
              onChange={(e) =>
                setRulesDraft((r) => ({
                  ...r,
                  maxGroupSize: Math.max(4, Math.min(30, Number(e.target.value) || 12)),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold font-mono-num text-slate-900"
            />
          </label>
        </div>
        <p className="text-[11px] text-slate-500">
          Tóm tắt hiện hành: Bán trú{' '}
          <strong className="font-mono-num text-slate-800">{formatVnd(rulesDraft.boardingFee)}</strong> · Đưa rước{' '}
          <strong className="font-mono-num text-slate-800">{formatVnd(rulesDraft.shuttleFee)}</strong> · Đóng 12 tháng giảm{' '}
          <strong className="font-mono-num text-emerald-800">{rulesDraft.annualDiscountPct}%</strong> · Gia đình 2/3/4 con giảm{' '}
          <strong className="font-mono-num text-emerald-800">
            {rulesDraft.sibling2Pct}% / {rulesDraft.sibling3Pct}% / {rulesDraft.sibling4Pct}%
          </strong>
          .
        </p>
      </div>

      {/* Section 3: Live KV Dynamic Tokens Preview */}
      {dynamicTokens && (
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-blue-900" />
              <span>Mã Biến số động đang đồng bộ KV (Nhấn để sao chép dán vào Bài viết)</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-mono-num">
              Đồng bộ KV: {new Date(dynamicTokens.updatedAt).toLocaleString('vi-VN')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {DYNAMIC_TOKEN_CATALOG.slice(0, 15).map((item) => {
              const resolved = resolveDynamicTokens(item.token, dynamicTokens, false);
              const isCopied = copiedToken === item.token;
              return (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => copyToken(item.token)}
                  className="text-left p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-900 truncate">{item.label}</p>
                    <p className="text-[11px] font-mono text-blue-900 truncate">{item.token}</p>
                    <p className="text-[11px] font-semibold font-mono-num text-emerald-800 truncate">
                      → {resolved}
                    </p>
                  </div>
                  {isCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
