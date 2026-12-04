import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Link2,
  MessageCircle,
  Printer,
  Share2,
} from 'lucide-react';
import type { SchoolScheduleItem, SiteConfig, Student, Teacher, TimetableSlot } from '../types';
import {
  buildPersonalScheduleZaloText,
  buildPersonalTimetableExportHtml,
  buildSharedTimetableUrl,
  downloadTimetableWordDoc,
  triggerNativeScheduleShare,
  type PersonalTimetableExportInput,
  type TimetableExportScope,
} from '../lib/timetableExportShare';
import { BrandedPrintModal } from './BrandedPrintModal';
import { ResponsiveSheet } from './ResponsiveUiKit';

interface PersonalTimetableActionBarProps {
  ownerTitle: string;
  ownerSubtitle?: string;
  roleLabel: string;
  fileBaseName: string;
  student?: Student;
  teacher?: Teacher;
  centerSlots: TimetableSlot[];
  schoolItems?: SchoolScheduleItem[];
  defaultScope?: TimetableExportScope;
  siteConfig?: Partial<SiteConfig>;
  onNotify?: (msg: string) => void;
}

export const PersonalTimetableActionBar: React.FC<PersonalTimetableActionBarProps> = ({
  ownerTitle,
  ownerSubtitle,
  roleLabel,
  fileBaseName,
  student,
  teacher,
  centerSlots,
  schoolItems = [],
  defaultScope,
  siteConfig,
  onNotify,
}) => {
  const hasSchool = schoolItems.length > 0;
  const [scope, setScope] = useState<TimetableExportScope>(
    defaultScope || (hasSchool ? 'BOTH' : 'CENTER'),
  );
  const [printOpen, setPrintOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'LINK' | 'ZALO' | null>(null);

  const exportInput = useMemo<PersonalTimetableExportInput>(
    () => ({
      ownerTitle,
      ownerSubtitle,
      roleLabel,
      student,
      teacher,
      centerSlots,
      schoolItems,
      scope: hasSchool ? scope : 'CENTER',
      siteConfig,
    }),
    [ownerTitle, ownerSubtitle, roleLabel, student, teacher, centerSlots, schoolItems, scope, hasSchool, siteConfig],
  );

  const printHtml = useMemo(
    () => (printOpen ? buildPersonalTimetableExportHtml(exportInput, false) : ''),
    [printOpen, exportInput],
  );

  const shareUrl = useMemo(
    () => (shareOpen ? buildSharedTimetableUrl(exportInput) : ''),
    [shareOpen, exportInput],
  );

  const zaloText = useMemo(
    () => (shareOpen ? buildPersonalScheduleZaloText(exportInput) : ''),
    [shareOpen, exportInput],
  );

  const handleDownloadWord = () => {
    downloadTimetableWordDoc(exportInput, fileBaseName);
    onNotify?.(`Đã tải xuống tệp Word (${fileBaseName}.doc) kèm logo & watermark Nhân Trí.`);
  };

  const handleCopy = async (kind: 'LINK' | 'ZALO', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 2000);
      onNotify?.(
        kind === 'LINK'
          ? 'Đã sao chép liên kết xem Thời khóa biểu (đã ẩn SĐT & thông tin nhạy cảm).'
          : 'Đã sao chép mẫu tin Zalo — bạn có thể dán gửi ngay cho Phụ huynh/Nhóm lớp.',
      );
    } catch {
      onNotify?.('Trình duyệt chặn sao chép tự động, vui lòng bôi đen và copy thủ công.');
    }
  };

  const handleNativeShare = async () => {
    const res = await triggerNativeScheduleShare({
      title: ownerTitle,
      text: zaloText,
      url: shareUrl,
    });
    if (res === 'COPIED') {
      setCopiedKey('LINK');
      setTimeout(() => setCopiedKey(null), 2000);
      onNotify?.('Đã sao chép nội dung & liên kết chia sẻ Thời khóa biểu.');
    } else {
      onNotify?.('Đã mở hộp thoại chia sẻ trên thiết bị.');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleDownloadWord}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:border-[#1E3A8A] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-[#1E3A8A]" />
          <span>Tải Word (.doc)</span>
        </button>

        <button
          type="button"
          onClick={() => setPrintOpen(true)}
          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>In / Lưu PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:border-teal-600 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5 text-[#0F766E]" />
          <span>Chia sẻ TKB</span>
        </button>
      </div>

      {/* Branded Print / Save PDF Modal with Word option */}
      <BrandedPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={ownerTitle}
        subtitle={ownerSubtitle || roleLabel}
        documentHtml={printHtml}
        fileBaseName={fileBaseName}
        onDownloadWord={handleDownloadWord}
      />

      {/* Combined Share Sheet: Link + Zalo Copy + Mobile Web Share */}
      <ResponsiveSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        maxWidthClass="sm:max-w-lg"
        kicker="Chia sẻ Thời khóa biểu cá nhân (An toàn quyền riêng tư)"
        title={ownerTitle}
      >
        <div className="space-y-4">
          {hasSchool && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">Phạm vi lịch muốn xuất &amp; chia sẻ</div>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    { id: 'CENTER', label: 'TKB Trung tâm' },
                    { id: 'SCHOOL', label: 'TKB Trường' },
                    { id: 'BOTH', label: 'Gộp cả 2' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScope(opt.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      scope === opt.id
                        ? 'bg-[#1E3A8A] text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Privacy-Safe Link */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
                Liên kết xem trực tuyến (chỉ đọc)
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold">Đã ẩn SĐT &amp; PIN</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 min-w-0 min-h-[40px] px-2.5 py-1.5 text-xs font-mono-num border border-slate-300 rounded-lg bg-white text-slate-700"
              />
              <button
                type="button"
                onClick={() => void handleCopy('LINK', shareUrl)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedKey === 'LINK' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'LINK' ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>
          </div>

          {/* 2. Formatted Zalo Message */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-[#0F766E]" />
                Mẫu tin nhắn chuẩn gửi qua Zalo
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('ZALO', `${zaloText}\n\n🔗 Xem trực tuyến: ${shareUrl}`)}
                className="min-h-[36px] px-3 py-1 rounded-lg border border-teal-300 bg-teal-50 text-xs font-semibold text-[#0F766E] hover:bg-teal-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'ZALO' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'ZALO' ? 'Đã chép mẫu Zalo' : 'Chép tin nhắn Zalo'}</span>
              </button>
            </div>
            <pre className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 max-h-44 overflow-y-auto whitespace-pre-wrap font-sans leading-relaxed">
              {zaloText}
            </pre>
          </div>

          {/* 3. Native Device Share + Quick Export */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-teal-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Chia sẻ qua ứng dụng điện thoại</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#1E3A8A]" />
              <span>Tải tệp Word (.doc)</span>
            </button>
          </div>
        </div>
      </ResponsiveSheet>
    </>
  );
};
