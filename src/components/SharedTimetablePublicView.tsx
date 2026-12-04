import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  FileText,
  GraduationCap,
  MessageCircle,
  Printer,
} from 'lucide-react';
import type { SiteConfig } from '../types';
import {
  buildPersonalTimetableExportHtml,
  downloadTimetableWordDoc,
  type SharedTimetableSnapshot,
} from '../lib/timetableExportShare';
import { resolveContactLinks } from '../lib/brandWatermark';
import { SCHOOL_DAYS, SCHOOL_PERIOD_ROWS } from '../lib/schoolTimetableUtils';
import { BrandLogo } from './BrandLogo';
import { BrandedPrintModal } from './BrandedPrintModal';

interface SharedTimetablePublicViewProps {
  snapshot: SharedTimetableSnapshot;
  siteConfig?: Partial<SiteConfig>;
  onExit: () => void;
}

const CENTER_DAYS = [
  { key: 'T2', label: 'Thứ 2' },
  { key: 'T3', label: 'Thứ 3' },
  { key: 'T4', label: 'Thứ 4' },
  { key: 'T5', label: 'Thứ 5' },
  { key: 'T6', label: 'Thứ 6' },
  { key: 'T7', label: 'Thứ 7' },
] as const;

export const SharedTimetablePublicView: React.FC<SharedTimetablePublicViewProps> = ({
  snapshot,
  siteConfig,
  onExit,
}) => {
  const [printOpen, setPrintOpen] = useState(false);
  const contact = useMemo(() => resolveContactLinks(siteConfig), [siteConfig]);

  const exportInput = useMemo(
    () => ({
      ownerTitle: snapshot.title,
      ownerSubtitle: snapshot.subtitle,
      roleLabel: snapshot.roleLabel,
      centerSlots: snapshot.centerSlots.map((s, idx) => ({
        id: `sh_c_${idx}`,
        ...s,
        weekLabel: 'Tuần hiện tại',
        teacherId: '',
        campus: 'CS1' as const,
        status: 'SCHEDULED' as const,
      })),
      schoolItems: snapshot.schoolItems.map((it, idx) => ({
        id: `sh_s_${idx}`,
        studentId: 'shared',
        studentName: snapshot.title,
        kind: 'CLASS' as const,
        createdAt: snapshot.generatedAt,
        ...it,
      })),
      scope: (snapshot.schoolItems.length > 0 ? 'BOTH' : 'CENTER') as 'BOTH' | 'CENTER',
      siteConfig,
    }),
    [snapshot, siteConfig],
  );

  const printHtml = useMemo(
    () => (printOpen ? buildPersonalTimetableExportHtml(exportInput, false) : ''),
    [printOpen, exportInput],
  );

  const handleDownloadWord = () => {
    const safeName = `TKB_${snapshot.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40)}`;
    downloadTimetableWordDoc(exportInput, safeName);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-12">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-950 truncate">
                Trung Tâm Dạy Thêm Nhân Trí
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Thời khóa biểu chia sẻ · daythemnhantri.com
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadWord}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span className="hidden sm:inline">Tải .doc</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In / PDF</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Trang chủ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#1E3A8A]">{snapshot.roleLabel}</div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">{snapshot.title}</h1>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {snapshot.schoolClass && (
                <span>
                  Lớp tại trường: <strong className="text-[#0F766E]">{snapshot.schoolClass}</strong>
                  {snapshot.schoolName ? ` (${snapshot.schoolName})` : ''}
                </span>
              )}
              {snapshot.centerClass && (
                <>
                  {snapshot.schoolClass && <span>·</span>}
                  <span>
                    Lớp tại trung tâm: <strong className="text-[#1E3A8A]">{snapshot.centerClass}</strong>
                  </span>
                </>
              )}
              <span>·</span>
              <span className="font-mono-num">Ngày xuất: {snapshot.generatedAt}</span>
            </div>
          </div>

          <a
            href={contact.zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-[#1E3A8A] hover:bg-blue-100 inline-flex items-center gap-2 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Zalo hỗ trợ: {contact.hotlineZalo}</span>
          </a>
        </section>

        {/* Center Timetable */}
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 bg-[#1E3A8A] text-white flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4" />
              <span>Thời khóa biểu tại Trung tâm Nhân Trí ({snapshot.centerSlots.length} ca)</span>
            </h2>
          </div>
          {snapshot.centerSlots.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">Chưa có ca học trung tâm trong lịch chia sẻ này.</p>
          ) : (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {CENTER_DAYS.map((d) => {
                const list = snapshot.centerSlots.filter((s) => s.day === d.key);
                if (list.length === 0) return null;
                return (
                  <div key={d.key} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-[#1E3A8A] uppercase tracking-wide">
                      {d.label}
                    </div>
                    {list.map((sl, i) => (
                      <div key={i} className="rounded-lg bg-blue-50/60 border border-blue-200 p-2.5 text-xs space-y-0.5">
                        <div className="font-bold text-slate-950">
                          {sl.subject}
                          {sl.groupLabel ? ` (${sl.groupLabel})` : ''}
                        </div>
                        <div className="font-mono-num text-[#1E3A8A] font-semibold">
                          {sl.timeRange} · P.{sl.room}
                        </div>
                        <div className="text-slate-600">
                          {sl.centerClass} · {sl.teacherName}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Official School Timetable (if present) */}
        {snapshot.schoolItems.length > 0 && (
          <section className="rounded-2xl border border-teal-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0F766E] text-white flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <GraduationCap className="w-4 h-4" />
                <span>Thời khóa biểu Chính khóa tại Trường ({snapshot.schoolItems.length} tiết)</span>
              </h2>
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {SCHOOL_DAYS.map((d) => {
                const list = snapshot.schoolItems.filter((it) => it.dayOfWeek === d.dayOfWeek);
                if (list.length === 0) return null;
                return (
                  <div key={d.dayOfWeek} className="rounded-xl border border-teal-200 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-[#0F766E] uppercase tracking-wide">
                      {d.label}
                    </div>
                    {list.map((it, i) => {
                      const meta = SCHOOL_PERIOD_ROWS.find(
                        (r) => r.session === it.session && r.lessonPeriod === it.lessonPeriod,
                      );
                      return (
                        <div
                          key={i}
                          className={`rounded-lg border p-2 text-xs ${
                            it.conflictNote
                              ? 'bg-amber-50 border-amber-300'
                              : 'bg-teal-50/50 border-teal-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-950">{it.subject}</span>
                            <span className="text-[11px] font-mono-num text-slate-500">
                              {it.session === 'SANG' ? 'Sáng' : 'Chiều'} · T{it.lessonPeriod} ({meta?.startTime || it.startTime})
                            </span>
                          </div>
                          {it.conflictNote && (
                            <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1 mt-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{it.conflictNote}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <BrandedPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={snapshot.title}
        subtitle={snapshot.subtitle}
        documentHtml={printHtml}
        fileBaseName={`TKB_${snapshot.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 32)}`}
        onDownloadWord={handleDownloadWord}
      />
    </div>
  );
};
