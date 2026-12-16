import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { registerUnifiedLead } from '../lib/api';
import { readCapturedAttribution } from '../lib/referralAttribution';

export interface LibraryGateItem {
  kind: 'exams' | 'lesson-preps';
  id: string;
  title: string;
  subject: string;
  grade: number;
  schoolTag?: string;
  summary?: string;
  keyTakeaways?: string[];
  questionPreview?: string[];
}

interface LibraryLeadGateModalProps {
  item: LibraryGateItem | null;
  onClose: () => void;
  onUnlocked: (item: LibraryGateItem, trackingCode: string) => void;
  onOpenTrialCta?: (item: LibraryGateItem) => void;
}

const GRADES = [6, 7, 8, 9, 10, 11, 12];

function normalizePhone10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length === 11) return `0${digits.slice(2)}`;
  return digits;
}

export const LibraryLeadGateModal: React.FC<LibraryLeadGateModalProps> = ({
  item,
  onClose,
  onUnlocked,
  onOpenTrialCta,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [grade, setGrade] = useState<number>(item?.grade || 8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [trackingCode, setTrackingCode] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setGrade(item.grade >= 1 && item.grade <= 12 ? item.grade : 8);
    setError('');
    setTrackingCode(null);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  function triggerInstantTxtDownload(target: LibraryGateItem) {
    const lines: string[] = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — LONG XUYÊN, AN GIANG',
      'CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi · Hotline/Zalo Cô Mẫn: 0383.884.575',
      '========================================================================',
      `TÀI LIỆU: ${target.title}`,
      `Môn: ${target.subject} · Khối ${target.grade}${target.schoolTag ? ` · Trường: ${target.schoolTag}` : ''}`,
      '',
    ];
    if (target.summary) {
      lines.push('TÓM TẮT NỘI DUNG:', target.summary, '');
    }
    if (target.keyTakeaways && target.keyTakeaways.length > 0) {
      lines.push('TRỌNG TÂM CẦN NẮM:');
      target.keyTakeaways.forEach((k, idx) => lines.push(`  ${idx + 1}. ${k}`));
      lines.push('');
    }
    if (target.questionPreview && target.questionPreview.length > 0) {
      lines.push('CÂU HỎI TIÊU BIỂU TRONG BỘ ĐỀ:');
      target.questionPreview.forEach((q, idx) => lines.push(`  Câu ${idx + 1}: ${q}`));
      lines.push('');
    }
    lines.push(
      '---',
      'Để nhận file đáp án chấm chi tiết & học thử miễn phí nhóm nhỏ 6–7 em:',
      'Nhắn Zalo Cô Mẫn: https://zalo.me/0383884575 hoặc truy cập https://daythemnhantri.com',
    );
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NhanTri_${target.subject}_Lop${target.grade}_${target.id}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setError('');
    const cleanName = name.trim();
    const digits = normalizePhone10(phone);
    if (cleanName.length < 2) {
      setError('Vui lòng nhập họ tên Phụ huynh hoặc Học sinh (tối thiểu 2 ký tự).');
      return;
    }
    if (!/^0\d{9}$/.test(digits)) {
      setError('Vui lòng nhập đúng SĐT / Zalo 10 chữ số bắt đầu bằng 0.');
      return;
    }
    setBusy(true);
    try {
      const attr = readCapturedAttribution();
      const res = await registerUnifiedLead({
        source: 'LIBRARY_EXAM_GATE',
        applicantRole: 'PARENT',
        parentName: cleanName,
        parentOrStudentName: cleanName,
        phone: digits,
        grade,
        selectedSubjects: [item.subject],
        school: item.schoolTag && item.schoolTag !== 'Chung' ? item.schoolTag : undefined,
        note: `Tải tài liệu: ${item.title}`.slice(0, 380),
        referralCode: attr.referralCode,
        utmSource: attr.utmSource,
        utmCampaign: attr.utmCampaign,
      });
      setTrackingCode(res.trackingCode);
      onUnlocked(item, res.trackingCode);
      triggerInstantTxtDownload(item);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể mở khóa ngay lúc này. Quý phụ huynh vui lòng thử lại.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-lead-gate-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 pt-4 pb-3.5 border-b border-slate-200 bg-slate-50/90 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <Unlock className="w-3.5 h-3.5 text-amber-600" />
              <span>Mở khóa nhanh 10 giây · Không cần mật khẩu</span>
            </p>
            <h3
              id="library-lead-gate-title"
              className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug mt-0.5 line-clamp-2"
            >
              {item.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ mở khóa tài liệu"
            className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-950 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!trackingCode ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200/80 text-xs text-blue-950 flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {item.subject} · Khối {item.grade}
                    {item.schoolTag ? ` · ${item.schoolTag}` : ''}
                  </p>
                  <p className="text-blue-900/90 mt-0.5">
                    Nhập 3 thông tin ngắn để tải ngay đề &amp; bản trọng tâm (đồng thời mở khóa toàn bộ kho xem trước trong phiên này).
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="lib-gate-name"
                  className="block text-xs font-bold text-slate-800 mb-1"
                >
                  Họ tên Phụ huynh hoặc Học sinh <span className="text-rose-600">*</span>
                </label>
                <input
                  id="lib-gate-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Anh Hưng / Em Gia Bảo"
                  className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <label
                  htmlFor="lib-gate-phone"
                  className="block text-xs font-bold text-slate-800 mb-1"
                >
                  Số điện thoại / Zalo nhận đáp án <span className="text-rose-600">*</span>
                </label>
                <input
                  id="lib-gate-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="VD: 0912 345 678"
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono-num bg-white border border-slate-300 rounded-xl text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-800 mb-1.5">
                  Khối lớp đang học <span className="text-rose-600">*</span>
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGrade(g)}
                      className={`min-h-[40px] rounded-xl text-xs font-bold font-mono-num cursor-pointer transition-colors ${
                        grade === g
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Lớp {g}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang mở khóa &amp; tải tài liệu...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Mở khóa &amp; Tải đề ngay</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-extrabold text-emerald-950">
                      Đã mở khóa &amp; tải xuống tài liệu thành công!
                    </p>
                    <p className="text-xs text-emerald-900 mt-0.5">
                      Mã hỗ trợ: <strong className="font-mono-num">{trackingCode}</strong> · Toàn bộ đề thi và bài soạn trong kho đã được mở khóa trong phiên này.
                    </p>
                  </div>
                </div>
              </div>

              {(item.summary || (item.keyTakeaways && item.keyTakeaways.length > 0)) && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
                  <p className="font-extrabold text-slate-950">Nội dung trọng tâm vừa mở khóa:</p>
                  {item.summary && <p className="leading-relaxed">{item.summary}</p>}
                  {item.keyTakeaways && item.keyTakeaways.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1">
                      {item.keyTakeaways.map((k, idx) => (
                        <li key={idx}>{k}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerInstantTxtDownload(item)}
                  className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải lại tệp đề</span>
                </button>
                {onOpenTrialCta && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = item;
                      onClose();
                      onOpenTrialCta(target);
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Nhận lịch học thử miễn phí cùng lớp này</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
