import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  History,
  Loader2,
  Save,
  ShieldAlert,
  Sparkles,
  Table2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { scanExamDocumentPhoto, type ScannedDocumentResult } from '../lib/documentScanner';
import { formatExamTypeLabel, SCORE_EXAM_TYPE_OPTIONS } from '../lib/scoreSmartEngine';
import { studentBelongsToClass } from '../lib/timetableEngine';
import type {
  ExamArchiveItem,
  ScoreExamType,
  ScoreSubmissionAuditLog,
  Student,
} from '../types';

interface TeacherBulkScorePanelProps {
  students: Student[];
  subjectCatalog: string[];
  examArchives: ExamArchiveItem[];
  scoreAuditLogs: ScoreSubmissionAuditLog[];
  onRefresh: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

interface MatchedPhotoRow {
  extractedName: string;
  extractedCode: string;
  matchedStudentId: string;
  matchedStudentCode: string;
  matchedStudentName: string;
  matchConfidence: number;
  score: string;
  note: string;
  aiConfidence: number;
  include: boolean;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const TeacherBulkScorePanel: React.FC<TeacherBulkScorePanelProps> = ({
  students,
  subjectCatalog,
  examArchives,
  scoreAuditLogs,
  onRefresh,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'MANUAL_GRID' | 'SMART_PHOTO_BULK' | 'ARCHIVE_AUDIT'>(
    'MANUAL_GRID',
  );

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'ACTIVE'),
    [students],
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    activeStudents.forEach((s) => {
      if (s.centerClass) set.add(s.centerClass);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [activeStudents]);

  const subjectOptions = useMemo(() => {
    const base = subjectCatalog && subjectCatalog.length > 0
      ? subjectCatalog
      : ['Toán', 'Ngữ Văn', 'Tiếng Anh', 'Vật Lý', 'Hóa Học', 'Sinh Học', 'KHTN', 'Tin Học'];
    return Array.from(new Set(base));
  }, [subjectCatalog]);

  const [selectedClass, setSelectedClass] = useState<string>(classOptions[0] || '');
  const [selectedSubject, setSelectedSubject] = useState<string>(subjectOptions[0] || 'Toán');
  const [selectedExamType, setSelectedExamType] = useState<ScoreExamType>('15_PHUT');
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (!selectedClass && classOptions.length > 0) {
      setSelectedClass(classOptions[0]);
    }
  }, [classOptions, selectedClass]);

  const classStudents = useMemo(
    () =>
      activeStudents
        .filter((s) => !selectedClass || studentBelongsToClass(s, selectedClass))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')),
    [activeStudents, selectedClass],
  );

  // TAB 1: Manual Fast Grid
  const [manualGrid, setManualGrid] = useState<Record<string, { score: string; note: string }>>({});
  const [savingManual, setSavingManual] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // TAB 2: Smart Photo Bulk OCR
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [committingPhoto, setCommittingPhoto] = useState(false);
  const [scannedDoc, setScannedDoc] = useState<ScannedDocumentResult | null>(null);
  const [extractedRows, setExtractedRows] = useState<MatchedPhotoRow[]>([]);
  const [extractedCsv, setExtractedCsv] = useState<string>('');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | undefined>(undefined);

  // TAB 3: Structured Archive Folder Tree + Audit Log
  const [selectedStudentFolder, setSelectedStudentFolder] = useState<string>('ALL');
  const [onlyPendingOrFlagged, setOnlyPendingOrFlagged] = useState<boolean>(false);
  const [selectedArchiveId, setSelectedArchiveId] = useState<string | null>(null);
  const [adjustScoreInput, setAdjustScoreInput] = useState<string>('');
  const [reviewNoteInput, setReviewNoteInput] = useState<string>('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState<string>('');

  const filledManualEntries = useMemo(() => {
    return classStudents
      .map((st) => {
        const entry = manualGrid[st.id];
        if (!entry || entry.score.trim() === '') return null;
        const val = Number(entry.score.replace(',', '.'));
        if (!Number.isFinite(val) || val < 0 || val > 10) return null;
        return { studentId: st.id, score: Math.round(val * 100) / 100, note: entry.note.trim() };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [classStudents, manualGrid]);

  const handleSaveManualBulk = async () => {
    if (filledManualEntries.length === 0) {
      setStatusBanner({ type: 'error', text: 'Vui lòng nhập ít nhất 1 cột điểm hợp lệ (0–10) trước khi lưu.' });
      return;
    }
    setSavingManual(true);
    setStatusBanner(null);
    try {
      const res = await apiRequest<{ createdCount: number; csvContent?: string }>('/api/v1/scores/bulk-entry', {
        method: 'POST',
        body: JSON.stringify({
          centerClass: selectedClass,
          subject: selectedSubject,
          examType: selectedExamType,
          date: examDate,
          inputMethod: 'BULK_MANUAL',
          entries: filledManualEntries,
        }),
      });
      setManualGrid({});
      await onRefresh();
      const msg = `Đã lưu hàng loạt ${res.createdCount} điểm ${formatExamTypeLabel(selectedExamType)} môn ${selectedSubject} cho lớp ${selectedClass}.`;
      setStatusBanner({ type: 'success', text: msg });
      onNotify?.(msg);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu bảng điểm hàng loạt.',
      });
    } finally {
      setSavingManual(false);
    }
  };

  const handleBulkPhotoSelect = async (file: File | null | undefined) => {
    if (!file) return;
    setCompressing(true);
    setStatusBanner(null);
    setExtractedRows([]);
    setExtractedCsv('');
    try {
      const processed = await scanExamDocumentPhoto(file, {
        mode: 'BW_OCR',
        maxDim: 1600,
        quality: 0.74,
      });
      setScannedDoc(processed);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể xử lý ảnh bảng điểm.',
      });
    } finally {
      setCompressing(false);
    }
  };

  const handleRunBulkPhotoOcr = async () => {
    if (!scannedDoc) return;
    setExtracting(true);
    setStatusBanner(null);
    try {
      const res = await apiRequest<{
        rows: Array<{
          extractedName: string;
          extractedCode: string;
          matchedStudentId: string;
          matchedStudentCode: string;
          matchedStudentName: string;
          matchConfidence: number;
          score: number;
          note: string;
          aiConfidence: number;
        }>;
        csvContent: string;
        imageUrl?: string;
      }>('/api/v1/scores/bulk-photo-extract', {
        method: 'POST',
        body: JSON.stringify({
          centerClass: selectedClass,
          subject: selectedSubject,
          examType: selectedExamType,
          imageBase64: scannedDoc.dataUrl,
          mimeType: scannedDoc.mimeType,
          imageHash: scannedDoc.imageHash,
          originalKB: scannedDoc.originalKB,
          compressedKB: scannedDoc.compressedKB,
        }),
      });

      setUploadedPhotoUrl(res.imageUrl);
      setExtractedCsv(res.csvContent || '');
      setExtractedRows(
        (res.rows || []).map((r) => ({
          ...r,
          score: String(r.score),
          include: Boolean(r.matchedStudentId),
        })),
      );
      if ((res.rows || []).length === 0) {
        setStatusBanner({
          type: 'error',
          text: 'AI chưa đọc được dòng điểm nào từ ảnh này. Hãy chụp rõ nét và đủ sáng hơn.',
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI chưa thể phân tích ảnh bảng điểm lúc này.',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleCommitBulkPhoto = async () => {
    const validEntries = extractedRows
      .filter((r) => r.include && r.matchedStudentId)
      .map((r) => {
        const scoreVal = Number(r.score.replace(',', '.'));
        if (!Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > 10) return null;
        return {
          studentId: r.matchedStudentId,
          score: Math.round(scoreVal * 100) / 100,
          note: r.note,
          confidence: r.aiConfidence,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (validEntries.length === 0) {
      setStatusBanner({ type: 'error', text: 'Hãy chọn và khớp ít nhất 1 học sinh có điểm hợp lệ (0–10).' });
      return;
    }

    setCommittingPhoto(true);
    setStatusBanner(null);
    try {
      const res = await apiRequest<{ createdCount: number; csvContent?: string }>('/api/v1/scores/bulk-entry', {
        method: 'POST',
        body: JSON.stringify({
          centerClass: selectedClass,
          subject: selectedSubject,
          examType: selectedExamType,
          date: examDate,
          inputMethod: 'BULK_PHOTO_AI',
          imageUrl: uploadedPhotoUrl,
          imageHash: scannedDoc?.imageHash,
          originalKB: scannedDoc?.originalKB,
          compressedKB: scannedDoc?.compressedKB,
          entries: validEntries,
        }),
      });
      setScannedDoc(null);
      setExtractedRows([]);
      if (res.csvContent) setExtractedCsv(res.csvContent);
      await onRefresh();
      const msg = `Đã lưu ${res.createdCount} điểm từ ảnh chụp bảng điểm và phân loại vào thư mục từng học sinh!`;
      setStatusBanner({ type: 'success', text: msg });
      onNotify?.(msg);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu kết quả quét bảng điểm.',
      });
    } finally {
      setCommittingPhoto(false);
    }
  };

  // Archive Folder Tree grouping (Student -> Archives)
  const folderGroups = useMemo(() => {
    const map = new Map<string, { studentId: string; studentName: string; studentCode: string; centerClass: string; count: number; pendingCount: number }>();
    (examArchives || []).forEach((a) => {
      const cur = map.get(a.studentId) || {
        studentId: a.studentId,
        studentName: a.studentName,
        studentCode: a.studentCode,
        centerClass: a.centerClass,
        count: 0,
        pendingCount: 0,
      };
      cur.count += 1;
      if (a.verificationStatus === 'PENDING_VERIFY' || a.verificationStatus === 'FLAGGED') {
        cur.pendingCount += 1;
      }
      map.set(a.studentId, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.pendingCount - a.pendingCount || a.studentName.localeCompare(b.studentName, 'vi'));
  }, [examArchives]);

  const filteredArchives = useMemo(() => {
    return (examArchives || []).filter((a) => {
      if (selectedStudentFolder !== 'ALL' && a.studentId !== selectedStudentFolder) return false;
      if (onlyPendingOrFlagged && a.verificationStatus !== 'PENDING_VERIFY' && a.verificationStatus !== 'FLAGGED') {
        return false;
      }
      return true;
    });
  }, [examArchives, selectedStudentFolder, onlyPendingOrFlagged]);

  const activeArchive = useMemo(
    () => filteredArchives.find((a) => a.id === selectedArchiveId) || filteredArchives[0] || null,
    [filteredArchives, selectedArchiveId],
  );

  useEffect(() => {
    if (activeArchive) {
      setAdjustScoreInput(
        activeArchive.extractedScore !== undefined ? String(activeArchive.extractedScore) : '',
      );
      setReviewNoteInput('');
    }
  }, [activeArchive?.id]);

  const handleVerifyArchive = async (
    archive: ExamArchiveItem,
    decision: 'VERIFIED' | 'REJECTED',
    promoteToLibrary = false,
  ) => {
    setVerifyingId(archive.id);
    setStatusBanner(null);
    try {
      const parsedAdj = adjustScoreInput.trim() !== '' ? Number(adjustScoreInput.replace(',', '.')) : undefined;
      await apiRequest(`/api/v1/scores/archives/${encodeURIComponent(archive.id)}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          adjustedScore:
            decision === 'VERIFIED' && parsedAdj !== undefined && Number.isFinite(parsedAdj)
              ? parsedAdj
              : undefined,
          reviewNote: reviewNoteInput.trim() || undefined,
          promoteToLibrary,
        }),
      });
      await onRefresh();
      const msg = promoteToLibrary
        ? `Đã duyệt điểm và đưa bài thi ${archive.subject} vào Kho đề Thư viện!`
        : decision === 'VERIFIED'
          ? `Đã xác nhận đối chiếu điểm cho ${archive.studentName}.`
          : `Đã từ chối bài nộp của ${archive.studentName}.`;
      setStatusBanner({ type: 'success', text: msg });
      onNotify?.(msg);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đối chiếu.',
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const pendingVerifyCount = useMemo(
    () =>
      (examArchives || []).filter(
        (a) => a.verificationStatus === 'PENDING_VERIFY' || a.verificationStatus === 'FLAGGED',
      ).length,
    [examArchives],
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (scoreAuditLogs || []).filter((l) => {
      if (!q) return true;
      return (
        l.studentName.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.centerClass.toLowerCase().includes(q)
      );
    });
  }, [scoreAuditLogs, auditSearch]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header & Mode Tabs */}
      <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-brand-blue" />
            Nhập điểm hàng loạt cho Giáo viên Bộ môn &amp; Kho lưu trữ đối chiếu
          </h3>
          <p className="text-sm text-slate-500 mt-0.5">
            Nhập nhanh theo lớp, chụp ảnh bảng điểm bằng Smartphone để AI bóc tách CSV, hoặc duyệt bài chụp học sinh gửi lên.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('MANUAL_GRID')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 ${
              subTab === 'MANUAL_GRID' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="w-4 h-4" /> Nhập tay theo lớp
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SMART_PHOTO_BULK')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 ${
              subTab === 'SMART_PHOTO_BULK' ? 'bg-white text-brand-blue shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4" /> Quét ảnh Smartphone (AI)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ARCHIVE_AUDIT')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 ${
              subTab === 'ARCHIVE_AUDIT' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Thư mục lưu &amp; Đối chiếu</span>
            {pendingVerifyCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold tabular-nums">
                {pendingVerifyCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {statusBanner && (
          <div
            className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {/* Shared Class / Subject / ExamType / Date selector for Tabs 1 & 2 */}
        {subTab !== 'ARCHIVE_AUDIT' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Lớp học trung tâm</label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Môn học</label>
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
              >
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Cột điểm kiểm tra</label>
              <select
                value={selectedExamType}
                onChange={(e) => setSelectedExamType(e.target.value as ScoreExamType)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
              >
                {SCORE_EXAM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày chấm điểm</label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
              />
            </div>
          </div>
        )}

        {/* TAB 1: MANUAL FAST BULK GRID */}
        {subTab === 'MANUAL_GRID' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-600">
                Sĩ số lớp <span className="font-bold text-slate-900">{selectedClass}</span>:{' '}
                <span className="font-bold tabular-nums">{classStudents.length}</span> học sinh · Đã nhập{' '}
                <span className="font-bold text-brand-blue tabular-nums">{filledManualEntries.length}</span> điểm (Nhấn Enter để nhảy xuống em kế tiếp).
              </div>
              <button
                type="button"
                disabled={savingManual || filledManualEntries.length === 0}
                onClick={handleSaveManualBulk}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-45 inline-flex items-center gap-2"
              >
                {savingManual ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Lưu hàng loạt ({filledManualEntries.length})
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 w-12 text-center">#</th>
                    <th className="px-4 py-3">Mã HS</th>
                    <th className="px-4 py-3">Họ tên học sinh</th>
                    <th className="px-4 py-3 w-36">Điểm (0–10)</th>
                    <th className="px-4 py-3">Nhận xét / Kiến thức cần ôn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Lớp này chưa có học sinh đang học.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((st, idx) => {
                      const val = manualGrid[st.id] || { score: '', note: '' };
                      const parsed = Number(val.score.replace(',', '.'));
                      const isInvalid = val.score.trim() !== '' && (!Number.isFinite(parsed) || parsed < 0 || parsed > 10);
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{st.code}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{st.fullName}</td>
                          <td className="px-4 py-2">
                            <input
                              ref={(el) => {
                                inputRefs.current[st.id] = el;
                              }}
                              type="text"
                              inputMode="decimal"
                              value={val.score}
                              onChange={(e) =>
                                setManualGrid((prev) => ({
                                  ...prev,
                                  [st.id]: { ...val, score: e.target.value },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const nextSt = classStudents[idx + 1];
                                  if (nextSt) inputRefs.current[nextSt.id]?.focus();
                                }
                              }}
                              placeholder="—"
                              className={`w-28 min-h-[38px] px-3 py-1.5 rounded-lg border text-sm font-bold tabular-nums focus:outline-none focus:ring-2 ${
                                isInvalid
                                  ? 'border-rose-400 bg-rose-50 text-rose-700 focus:ring-rose-200'
                                  : 'border-slate-200 bg-white text-slate-900 focus:ring-brand-blue/25'
                              }`}
                            />
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              value={val.note}
                              onChange={(e) =>
                                setManualGrid((prev) => ({
                                  ...prev,
                                  [st.id]: { ...val, note: e.target.value },
                                }))
                              }
                              placeholder="Tuỳ chọn: cần ôn lại phần nào..."
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: SMART PHOTO BULK OCR */}
        {subTab === 'SMART_PHOTO_BULK' && (
          <div className="space-y-4">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleBulkPhotoSelect(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleBulkPhotoSelect(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {!scannedDoc ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[96px] p-5 rounded-2xl border-2 border-dashed border-brand-blue/40 bg-blue-50/40 hover:bg-blue-50 flex flex-col items-center justify-center gap-2 text-brand-blue font-bold"
                >
                  {compressing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-7 h-7" />}
                  <span>Chụp ảnh sổ điểm / danh sách điểm lớp {selectedClass}</span>
                  <span className="text-xs font-normal text-slate-500">Nén trắng đen sắc nét, AI tự ghép tên từng học sinh</span>
                </button>
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[96px] p-5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 flex flex-col items-center justify-center gap-2 text-slate-700 font-bold"
                >
                  <Upload className="w-7 h-7 text-slate-500" />
                  <span>Tải ảnh bảng điểm từ thiết bị</span>
                  <span className="text-xs font-normal text-slate-500">Hỗ trợ ảnh bảng điểm viết tay hoặc in giấy</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                  <img
                    src={scannedDoc.dataUrl}
                    alt="Bảng điểm đã nén trắng đen"
                    className="w-full max-h-80 object-contain rounded-lg bg-white border border-slate-200"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>Nén B&amp;W: {scannedDoc.originalKB}KB → {scannedDoc.compressedKB}KB</span>
                    <button
                      type="button"
                      onClick={() => {
                        setScannedDoc(null);
                        setExtractedRows([]);
                      }}
                      className="text-rose-600 font-semibold hover:underline"
                    >
                      Chọn ảnh khác
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={handleRunBulkPhotoOcr}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {extracting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> AI đang bóc tách bảng điểm...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" /> AI Đọc bảng điểm → CSV
                      </>
                    )}
                  </button>
                </div>

                <div className="lg:col-span-8 space-y-3">
                  {extractedRows.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
                      Nhấn <span className="font-semibold text-brand-blue">AI Đọc bảng điểm → CSV</span> để bóc tách và tự đối chiếu danh sách học sinh lớp {selectedClass}.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-bold text-slate-900">
                          AI nhận diện {extractedRows.length} dòng điểm — Kiểm tra &amp; xác nhận trước khi lưu
                        </div>
                        <div className="flex items-center gap-2">
                          {extractedCsv && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadCsv(`bang_diem_${selectedClass}_${selectedSubject}.csv`, extractedCsv)
                              }
                              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" /> Tải CSV
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={committingPhoto}
                            onClick={handleCommitBulkPhoto}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                          >
                            {committingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            Lưu tất cả điểm đã chọn
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2.5 w-10 text-center">Lưu</th>
                              <th className="px-3 py-2.5">Tên AI đọc</th>
                              <th className="px-3 py-2.5">Khớp học sinh trong lớp</th>
                              <th className="px-3 py-2.5 w-24">Điểm</th>
                              <th className="px-3 py-2.5 w-16 text-center">Tin cậy</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {extractedRows.map((row, idx) => (
                              <tr key={`${row.extractedName}-${idx}`} className={!row.matchedStudentId ? 'bg-amber-50/50' : ''}>
                                <td className="px-3 py-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={row.include}
                                    onChange={(e) =>
                                      setExtractedRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, include: e.target.checked } : r)),
                                      )
                                    }
                                    className="w-4 h-4 accent-brand-blue"
                                  />
                                </td>
                                <td className="px-3 py-2 text-slate-700 font-medium">{row.extractedName}</td>
                                <td className="px-3 py-2">
                                  <select
                                    value={row.matchedStudentId}
                                    onChange={(e) => {
                                      const st = classStudents.find((s) => s.id === e.target.value);
                                      setExtractedRows((prev) =>
                                        prev.map((r, i) =>
                                          i === idx
                                            ? {
                                                ...r,
                                                matchedStudentId: st?.id || '',
                                                matchedStudentName: st?.fullName || '',
                                                matchedStudentCode: st?.code || '',
                                                include: Boolean(st),
                                              }
                                            : r,
                                        ),
                                      );
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                                  >
                                    <option value="">-- Chưa khớp (chọn tay) --</option>
                                    {classStudents.map((st) => (
                                      <option key={st.id} value={st.id}>
                                        {st.fullName} ({st.code})
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={row.score}
                                    onChange={(e) =>
                                      setExtractedRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, score: e.target.value } : r)),
                                      )
                                    }
                                    className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 font-bold tabular-nums text-center"
                                  />
                                </td>
                                <td className="px-3 py-2 text-center font-semibold tabular-nums text-slate-600">
                                  {row.aiConfidence}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ARCHIVE FOLDER TREE & AUDIT LOG */}
        {subTab === 'ARCHIVE_AUDIT' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Student Folder Tree */}
              <div className="lg:col-span-4 border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[540px]">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Cây thư mục Học sinh
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyPendingOrFlagged}
                      onChange={(e) => setOnlyPendingOrFlagged(e.target.checked)}
                      className="accent-amber-600"
                    />
                    Chỉ chờ duyệt
                  </label>
                </div>

                <div className="divide-y divide-slate-100 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedStudentFolder('ALL')}
                    className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between ${
                      selectedStudentFolder === 'ALL' ? 'bg-blue-50 text-brand-blue font-bold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FolderOpen className="w-4 h-4" /> Tất cả thư mục
                    </span>
                    <span className="text-xs tabular-nums">{examArchives.length}</span>
                  </button>

                  {folderGroups.map((g) => (
                    <button
                      key={g.studentId}
                      type="button"
                      onClick={() => setSelectedStudentFolder(g.studentId)}
                      className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between ${
                        selectedStudentFolder === g.studentId
                          ? 'bg-blue-50 text-brand-blue font-bold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-2 truncate">
                          <Folder className="w-4 h-4 shrink-0 text-amber-500" />
                          <span className="truncate">{g.studentName}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 pl-6">
                          {g.studentCode} · {g.centerClass}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums text-xs">
                        <span className="font-semibold">{g.count}</span>
                        {g.pendingCount > 0 && (
                          <div className="text-[11px] text-amber-700 font-bold">{g.pendingCount} chờ</div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right: Archive List & Side-by-Side Verification Inspector */}
              <div className="lg:col-span-8 space-y-4">
                {filteredArchives.length === 0 ? (
                  <div className="p-10 rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
                    Chưa có bài kiểm tra ảnh chụp nào trong thư mục đang chọn.
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {filteredArchives.slice(0, 15).map((arch) => {
                        const isSel = activeArchive?.id === arch.id;
                        return (
                          <button
                            key={arch.id}
                            type="button"
                            onClick={() => setSelectedArchiveId(arch.id)}
                            className={`shrink-0 px-3 py-2 rounded-xl border text-left text-xs transition-all ${
                              isSel
                                ? 'border-brand-blue bg-blue-50/70 text-slate-900 shadow-xs'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                            }`}
                          >
                            <div className="font-bold">
                              {arch.subject} · {formatExamTypeLabel(arch.examType)}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 tabular-nums">
                              <span className="font-bold text-brand-blue">{arch.extractedScore ?? '—'}đ</span>
                              <span
                                className={
                                  arch.verificationStatus === 'VERIFIED'
                                    ? 'text-emerald-700'
                                    : arch.verificationStatus === 'FLAGGED'
                                      ? 'text-amber-700 font-semibold'
                                      : arch.verificationStatus === 'REJECTED'
                                        ? 'text-rose-600'
                                        : 'text-slate-500'
                                }
                              >
                                {arch.verificationStatus === 'VERIFIED'
                                  ? 'Đã duyệt'
                                  : arch.verificationStatus === 'FLAGGED'
                                    ? 'Cảnh báo'
                                    : arch.verificationStatus === 'REJECTED'
                                      ? 'Từ chối'
                                      : 'Chờ duyệt'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {activeArchive && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 space-y-2">
                          {activeArchive.imageUrl ? (
                            <img
                              src={activeArchive.imageUrl}
                              alt="Ảnh bài kiểm tra lưu trữ"
                              className="w-full max-h-72 object-contain rounded-lg bg-white border border-slate-200"
                            />
                          ) : (
                            <div className="h-48 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                              Không có ảnh đính kèm
                            </div>
                          )}
                          <div className="text-[11px] font-mono text-slate-500 break-all bg-white p-2 rounded-lg border border-slate-200">
                            {activeArchive.folderPath}
                          </div>
                        </div>

                        <div className="md:col-span-7 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-slate-900">
                                {activeArchive.studentName} ({activeArchive.centerClass})
                              </div>
                              <div className="text-xs text-slate-500">
                                {activeArchive.subject} · {formatExamTypeLabel(activeArchive.examType)} · Nộp bởi{' '}
                                {activeArchive.submittedByName} ({new Date(activeArchive.createdAt).toLocaleString('vi-VN')})
                              </div>
                            </div>
                            {activeArchive.csvContent && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadCsv(`${activeArchive.studentCode}_${activeArchive.subject}.csv`, activeArchive.csvContent!)
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 shrink-0"
                              >
                                <Download className="w-3.5 h-3.5" /> CSV
                              </button>
                            )}
                          </div>

                          {activeArchive.anomalyFlags && activeArchive.anomalyFlags.length > 0 && (
                            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                              <div className="font-bold flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4 text-amber-700" /> Cảnh báo chống nhập sai / đối chiếu:
                              </div>
                              {activeArchive.anomalyFlags.map((flag, i) => (
                                <div key={i}>• {flag}</div>
                              ))}
                            </div>
                          )}

                          {activeArchive.aiSummary && (
                            <p className="text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
                              {activeArchive.aiSummary}
                            </p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Điểm xác nhận / Điều chỉnh (0–10)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={adjustScoreInput}
                                onChange={(e) => setAdjustScoreInput(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-bold tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Ghi chú đối chiếu (tuỳ chọn)
                              </label>
                              <input
                                type="text"
                                value={reviewNoteInput}
                                onChange={(e) => setReviewNoteInput(e.target.value)}
                                placeholder="VD: Đúng với bài giấy..."
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              disabled={verifyingId === activeArchive.id}
                              onClick={() => handleVerifyArchive(activeArchive, 'VERIFIED', false)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" /> Duyệt &amp; Khớp điểm
                            </button>
                            {!activeArchive.promotedToLibrary && activeArchive.imageUrl && (
                              <button
                                type="button"
                                disabled={verifyingId === activeArchive.id}
                                onClick={() => handleVerifyArchive(activeArchive, 'VERIFIED', true)}
                                className="px-3.5 py-2 rounded-xl bg-brand-blue text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                              >
                                <BookOpen className="w-3.5 h-3.5" /> Duyệt &amp; Đưa vào Kho đề
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={verifyingId === activeArchive.id}
                              onClick={() => handleVerifyArchive(activeArchive, 'REJECTED', false)}
                              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50 inline-flex items-center gap-1.5"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Từ chối
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Score Submission Audit Log Table */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  Nhật ký nhập điểm &amp; đối chiếu (Audit Log)
                </h4>
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Lọc theo tên HS, lớp, môn, người nhập..."
                  className="sm:w-72 px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
                />
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Thời gian</th>
                      <th className="px-3.5 py-2.5">Người nhập</th>
                      <th className="px-3.5 py-2.5">Học sinh / Lớp</th>
                      <th className="px-3.5 py-2.5">Môn &amp; Cột điểm</th>
                      <th className="px-3.5 py-2.5 text-center">Điểm</th>
                      <th className="px-3.5 py-2.5">Hình thức</th>
                      <th className="px-3.5 py-2.5">Đối chiếu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                          Chưa có nhật ký nhập điểm nào.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.slice(0, 40).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap tabular-nums">
                            {new Date(log.timestamp).toLocaleString('vi-VN')}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-slate-800">
                            {log.actorName}
                            <span className="text-slate-400 ml-1">({log.actorRole})</span>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className="font-semibold text-slate-900">{log.studentName}</span>{' '}
                            <span className="text-slate-400">· {log.centerClass}</span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {log.subject} · {formatExamTypeLabel(log.examType)}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-bold text-brand-blue tabular-nums">
                            {log.score}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {log.inputMethod === 'SMART_PHOTO_AI'
                              ? 'HS Ảnh AI'
                              : log.inputMethod === 'BULK_PHOTO_AI'
                                ? 'GV Ảnh AI'
                                : log.inputMethod === 'BULK_MANUAL'
                                  ? 'GV Hàng loạt'
                                  : 'Thủ công'}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold">
                            <span
                              className={
                                log.verificationStatus === 'VERIFIED'
                                  ? 'text-emerald-700'
                                  : log.verificationStatus === 'FLAGGED'
                                    ? 'text-amber-700'
                                    : log.verificationStatus === 'REJECTED'
                                      ? 'text-rose-700'
                                      : 'text-slate-500'
                              }
                            >
                              {log.verificationStatus === 'VERIFIED'
                                ? 'Đã duyệt'
                                : log.verificationStatus === 'FLAGGED'
                                  ? 'Cảnh báo'
                                  : log.verificationStatus === 'REJECTED'
                                    ? 'Từ chối'
                                    : 'Chờ duyệt'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
