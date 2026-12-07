import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FileText,
  Lock,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { EducationLevel, LessonPrepRecord, UserRole } from '../types';
import {
  createLessonPrep,
  deleteLessonPrep,
  downloadProtectedLibraryItem,
  updateLessonPrep,
} from '../lib/api';

interface LessonPrepsManagerPanelProps {
  lessonPreps: LessonPrepRecord[];
  userRole: UserRole;
  onRefresh: () => Promise<void>;
}

const SUBJECT_OPTIONS = [
  'Toán học',
  'Ngữ văn',
  'Tiếng Anh',
  'KHTN (Lý - Hóa - Sinh)',
  'Vật lý',
  'Hóa học',
  'Tin học & STEM',
  'Toán - Tiếng Việt',
];

function inferLevelFromGrade(grade: number): EducationLevel {
  if (grade <= 5) return 'CAP_1';
  if (grade <= 9) return 'CAP_2';
  return 'CAP_3';
}

export const LessonPrepsManagerPanel: React.FC<LessonPrepsManagerPanelProps> = ({
  lessonPreps,
  userRole,
  onRefresh,
}) => {
  const canEdit = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(userRole);
  const canDelete = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(userRole);

  const [levelFilter, setLevelFilter] = useState<'ALL' | EducationLevel>('ALL');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create / Edit Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [grade, setGrade] = useState(6);
  const [subject, setSubject] = useState(SUBJECT_OPTIONS[0]);
  const [weekNumber, setWeekNumber] = useState(1);
  const [schoolTag, setSchoolTag] = useState('THCS Lý Thường Kiệt · Nguyễn Trãi');
  const [summary, setSummary] = useState('');
  const [keyTakeawaysText, setKeyTakeawaysText] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [r2FileKey, setR2FileKey] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const filteredPreps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessonPreps.filter((p) => {
      if (levelFilter !== 'ALL' && p.level !== levelFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.schoolTag.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        `khối ${p.grade}`.includes(q) ||
        `tuần ${p.weekNumber}`.includes(q)
      );
    });
  }, [lessonPreps, levelFilter, query]);

  function openCreateForm() {
    setEditingId(null);
    setTitle('');
    setGrade(6);
    setSubject(SUBJECT_OPTIONS[0]);
    setWeekNumber(1);
    setSchoolTag('THCS Lý Thường Kiệt · Nguyễn Trãi');
    setSummary('');
    setKeyTakeawaysText('');
    setFileUrl('');
    setR2FileKey('');
    setIsPublished(true);
    setErrorMsg('');
    setShowForm(true);
  }

  function openEditForm(item: LessonPrepRecord) {
    setEditingId(item.id);
    setTitle(item.title);
    setGrade(item.grade);
    setSubject(item.subject);
    setWeekNumber(item.weekNumber);
    setSchoolTag(item.schoolTag || '');
    setSummary(item.summary || '');
    setKeyTakeawaysText((item.keyTakeaways || []).join('\n'));
    setFileUrl(item.fileUrl || '');
    setR2FileKey(item.r2FileKey || '');
    setIsPublished(item.isPublished !== false);
    setErrorMsg('');
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề bài soạn.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        title: title.trim(),
        grade: Math.max(1, Math.min(12, Number(grade) || 6)),
        level: inferLevelFromGrade(Number(grade) || 6),
        subject: subject.trim() || 'Toán học',
        weekNumber: Math.max(1, Math.min(40, Number(weekNumber) || 1)),
        schoolTag: schoolTag.trim() || 'Chuẩn GDPT 2018 Long Xuyên',
        summary: summary.trim(),
        keyTakeaways: keyTakeawaysText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8),
        fileUrl: fileUrl.trim() || undefined,
        r2FileKey: r2FileKey.trim() || undefined,
        isPublished,
      };
      if (editingId) {
        await updateLessonPrep(editingId, payload);
        setNotice(`Đã cập nhật bài soạn "${payload.title}" và đồng bộ biến số {{stats.lesson_preps_count}}.`);
      } else {
        await createLessonPrep(payload);
        setNotice(`Đã thêm bài soạn mới "${payload.title}" vào Kho R2 Protected.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu bài soạn.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg('');
    setNotice('');
    try {
      await deleteLessonPrep(id);
      setConfirmDeleteId(null);
      setNotice('Đã xóa bài soạn khỏi kho lưu trữ.');
      await onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa bài soạn.');
    }
  }

  async function handleSecureDownload(item: LessonPrepRecord) {
    setDownloadingId(item.id);
    setErrorMsg('');
    try {
      await downloadProtectedLibraryItem('lesson-preps', item.id, `BaiSoan_NhanTri_Lop${item.grade}_Tuan${item.weekNumber}.txt`);
      setNotice(`Đã tải tài liệu bảo mật "${item.title}" về máy.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải tài liệu.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Kho Bài Soạn Riêng · R2 Protected · Phân quyền Nội bộ</span>
          </p>
          <h2 className="text-lg font-extrabold text-slate-950 mt-0.5">
            Giáo án &amp; Phiếu Soạn bài chuẩn Trường công Long Xuyên ({lessonPreps.length} bộ)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Khách vãng lai chỉ xem tóm tắt trên trang chủ; Học viên, Phụ huynh và Giáo viên đăng nhập tải bản đầy đủ qua cổng bảo mật.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Bài soạn mới</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showForm && canEdit && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-blue-200 rounded-2xl p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-extrabold text-slate-950">
              {editingId ? 'Chỉnh sửa Bài soạn riêng' : 'Tạo Bài soạn riêng mới (Đồng bộ Kho R2)'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <label className="md:col-span-6 block">
              <span className="text-xs font-bold text-slate-700">Tiêu đề bài soạn *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Chuyên đề Hình học không gian & Phương trình bậc hai — Tuần 12"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <label className="md:col-span-2 block">
              <span className="text-xs font-bold text-slate-700">Khối lớp (1–12)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value) || 6)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
              />
            </label>
            <label className="md:col-span-2 block">
              <span className="text-xs font-bold text-slate-700">Tuần học</span>
              <input
                type="number"
                min={1}
                max={40}
                value={weekNumber}
                onChange={(e) => setWeekNumber(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
              />
            </label>
            <label className="md:col-span-2 block">
              <span className="text-xs font-bold text-slate-700">Môn học</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="md:col-span-6 block">
              <span className="text-xs font-bold text-slate-700">Bám sát trường / phân nhóm</span>
              <input
                type="text"
                value={schoolTag}
                onChange={(e) => setSchoolTag(e.target.value)}
                placeholder="VD: THCS Lý Thường Kiệt · Nguyễn Trãi · Bình Khánh"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <label className="md:col-span-3 block">
              <span className="text-xs font-bold text-slate-700">Khóa tệp R2 (nếu có)</span>
              <input
                type="text"
                value={r2FileKey}
                onChange={(e) => setR2FileKey(e.target.value)}
                placeholder="lesson-preps/toan-6-w12.pdf"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-slate-800"
              />
            </label>
            <label className="md:col-span-3 block">
              <span className="text-xs font-bold text-slate-700">Liên kết tài liệu dự phòng</span>
              <input
                type="text"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
              />
            </label>

            <label className="md:col-span-6 block">
              <span className="text-xs font-bold text-slate-700">Tóm tắt công khai (hiển thị trên trang chủ)</span>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Mô tả ngắn nội dung trọng tâm của bộ bài soạn..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <label className="md:col-span-6 block">
              <span className="text-xs font-bold text-slate-700">
                Các ý trọng tâm trong Phiếu bài soạn (mỗi dòng 1 ý)
              </span>
              <textarea
                rows={3}
                value={keyTakeawaysText}
                onChange={(e) => setKeyTakeawaysText(e.target.value)}
                placeholder="Công thức cốt lõi cần nhớ&#10;3 dạng bài tập tự luận mẫu&#10;Lỗi sai hay gặp trong kiểm tra 15 phút"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="w-4 h-4 accent-blue-900 rounded"
              />
              <span>Hiển thị tóm tắt công khai trên Thư viện Trang chủ (tải file vẫn yêu cầu đăng nhập)</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : editingId ? 'Cập nhật bài soạn' : 'Lưu vào Kho R2'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'ALL', label: 'Tất cả cấp' },
              { id: 'CAP_1', label: 'Tiểu học (1–5)' },
              { id: 'CAP_2', label: 'THCS (6–9)' },
              { id: 'CAP_3', label: 'THPT (10–12)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLevelFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                levelFilter === tab.id ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo môn, khối, tuần, trường..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* List */}
      {filteredPreps.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          Chưa tìm thấy bộ bài soạn phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredPreps.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-blue-900">Khối {item.grade}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-slate-700">{item.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">Tuần {item.weekNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span className={item.isPublished ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {item.isPublished ? 'Công khai tóm tắt' : 'Chỉ nội bộ'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-950 flex items-start gap-2">
                  <FileText className="w-4 h-4 text-blue-900 shrink-0 mt-1" />
                  <span>{item.title}</span>
                </h3>
                <p className="text-xs text-slate-600">{item.summary}</p>
                {item.keyTakeaways && item.keyTakeaways.length > 0 && (
                  <ul className="text-xs text-slate-700 space-y-1 pl-4 list-disc">
                    {item.keyTakeaways.slice(0, 3).map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-slate-500">
                  Bám sát: <strong className="text-slate-700">{item.schoolTag}</strong>
                  {item.r2FileKey ? ` · R2: ${item.r2FileKey}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={downloadingId === item.id}
                  onClick={() => void handleSecureDownload(item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingId === item.id ? 'Đang tải...' : 'Tải bản đầy đủ'}</span>
                </button>

                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>
                    {canDelete &&
                      (confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="px-2.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                          >
                            Xóa ngay
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
