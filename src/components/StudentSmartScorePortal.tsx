import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  PenLine,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  scanExamDocumentPhoto,
  type ScannedDocumentResult,
} from '../lib/documentScanner';
import {
  formatExamTypeLabel,
  SCORE_EXAM_TYPE_OPTIONS,
} from '../lib/scoreSmartEngine';
import { ModuleQuickGuideBar } from './ModuleQuickGuideBar';
import type {
  AuthUser,
  ExamArchiveItem,
  ScoreExamType,
  ScoreRecord,
  ScoreSubmissionAuditLog,
  Student,
} from '../types';

interface StudentSmartScorePortalProps {
  currentUser: AuthUser;
  students: Student[];
  subjectCatalog: string[];
  examArchives: ExamArchiveItem[];
  scoreAuditLogs: ScoreSubmissionAuditLog[];
  onRefresh: () => Promise<void>;
}

interface BackgroundQueueJob {
  archiveId: string;
  studentName: string;
  subject: string;
  examType: ScoreExamType;
  folderPath: string;
  status: 'QUEUED' | 'PROCESSING' | 'DONE' | 'FAILED';
  extractedScore?: number;
  aiConfidence?: number;
  verificationStatus?: string;
  anomalyFlags?: string[];
  errorMessage?: string;
}

const DEFAULT_SUBJECTS = [
  'Toán',
  'Ngữ Văn',
  'Tiếng Anh',
  'Vật Lý',
  'Hóa Học',
  'Sinh Học',
  'KHTN',
  'Lịch Sử & Địa Lý',
  'Tin Học',
];

export const StudentSmartScorePortal: React.FC<StudentSmartScorePortalProps> = ({
  currentUser,
  students,
  subjectCatalog,
  examArchives,
  scoreAuditLogs: _scoreAuditLogs,
  onRefresh,
}) => {
  const [entryMode, setEntryMode] = useState<'SMART_PHOTO' | 'MANUAL'>('SMART_PHOTO');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    currentUser.linkedStudentId || students[0]?.id || '',
  );

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(currentUser.linkedStudentId || students[0].id);
    }
  }, [students, currentUser.linkedStudentId, selectedStudentId]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || students[0],
    [students, selectedStudentId],
  );

  const subjectOptions = useMemo(() => {
    const merged = new Set<string>([
      ...(activeStudent?.enrolledSubjects || []),
      ...(subjectCatalog || []),
      ...DEFAULT_SUBJECTS,
    ]);
    return Array.from(merged).filter(Boolean);
  }, [activeStudent, subjectCatalog]);

  // Shared form fields
  const [subject, setSubject] = useState<string>(subjectOptions[0] || 'Toán');
  const [examType, setExamType] = useState<ScoreExamType>('15_PHUT');
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().slice(0, 10));

  // Manual entry state
  const [manualScore, setManualScore] = useState<string>('');
  const [manualNote, setManualNote] = useState<string>('');
  const [submittingManual, setSubmittingManual] = useState(false);

  // Smart photo entry state
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [scannedDoc, setScannedDoc] = useState<ScannedDocumentResult | null>(null);
  const [backgroundMode, setBackgroundMode] = useState(true);
  const [submittingAi, setSubmittingAi] = useState(false);

  // Live background polling queue
  const [bgJobs, setBgJobs] = useState<BackgroundQueueJob[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null,
  );
  const [latestResult, setLatestResult] = useState<{
    archive?: ExamArchiveItem;
    score?: ScoreRecord;
  } | null>(null);

  // Poll PROCESSING jobs in background every 2.5s
  useEffect(() => {
    const activeIds = bgJobs.filter((j) => j.status === 'PROCESSING').map((j) => j.archiveId);
    if (activeIds.length === 0) return;

    const timer = window.setInterval(async () => {
      let anyFinished = false;
      for (const archId of activeIds) {
        try {
          const res = await apiRequest<{ archive: ExamArchiveItem; score?: ScoreRecord }>(
            `/api/v1/scores/archive-status/${encodeURIComponent(archId)}`,
          );
          if (res.archive && res.archive.status !== 'PROCESSING') {
            anyFinished = true;
            setBgJobs((prev) =>
              prev.map((j) =>
                j.archiveId === archId
                  ? {
                      ...j,
                      status: res.archive.status,
                      subject: res.archive.subject,
                      examType: res.archive.examType,
                      folderPath: res.archive.folderPath,
                      extractedScore: res.archive.extractedScore,
                      aiConfidence: res.archive.aiConfidence,
                      verificationStatus: res.archive.verificationStatus,
                      anomalyFlags: res.archive.anomalyFlags,
                      errorMessage: res.archive.errorMessage,
                    }
                  : j,
              ),
            );
            if (res.archive.status === 'DONE') {
              setLatestResult({ archive: res.archive, score: res.score });
            }
          }
        } catch {
          // Transient polling error — retry next tick
        }
      }
      if (anyFinished) {
        void onRefresh();
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [bgJobs, onRefresh]);

  const myArchives = useMemo(
    () =>
      (examArchives || [])
        .filter((a) => !activeStudent || a.studentId === activeStudent.id)
        .slice(0, 12),
    [examArchives, activeStudent],
  );

  const handlePhotoSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setCompressing(true);
    setFeedback(null);
    setLatestResult(null);
    try {
      const processed = await scanExamDocumentPhoto(file, {
        mode: 'BW_OCR',
        maxDim: 1440,
        quality: 0.72,
      });
      setScannedDoc(processed);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể nén ảnh bài kiểm tra. Vui lòng thử ảnh khác.',
      });
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitSmartPhoto = async () => {
    if (!activeStudent || !scannedDoc) return;
    setSubmittingAi(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        archive?: ExamArchiveItem;
        score?: ScoreRecord;
        status?: string;
        mode?: string;
      }>('/api/v1/scores/smart-entry', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeStudent.id,
          inputMethod: 'SMART_PHOTO_AI',
          subject,
          examType,
          date: examDate,
          imageBase64: scannedDoc.dataUrl,
          mimeType: scannedDoc.mimeType,
          imageHash: scannedDoc.imageHash,
          originalKB: scannedDoc.originalKB,
          compressedKB: scannedDoc.compressedKB,
          isMonochrome: true,
          backgroundMode,
        }),
      });

      if (res.mode === 'BACKGROUND' && res.archive) {
        setBgJobs((prev) => [
          {
            archiveId: res.archive!.id,
            studentName: activeStudent.fullName,
            subject,
            examType,
            folderPath: res.archive!.folderPath,
            status: 'PROCESSING',
          },
          ...prev,
        ]);
        setScannedDoc(null);
        setFeedback({
          type: 'success',
          text: 'Đã gửi ảnh bài kiểm tra thành công! Hệ thống đang tự động đọc điểm — bạn có thể tiếp tục thao tác khác.',
        });
      } else if (res.archive) {
        setLatestResult({ archive: res.archive, score: res.score });
        setScannedDoc(null);
        await onRefresh();
        const flagged = res.archive.verificationStatus === 'FLAGGED';
        setFeedback({
          type: flagged ? 'warning' : 'success',
          text: flagged
            ? `Đã ghi nhận ${res.archive.extractedScore}đ môn ${res.archive.subject} — cần Giáo viên xem lại giúp em cho chính xác.`
            : `Đã lưu bài kiểm tra (${res.archive.extractedScore}đ · ${res.archive.subject}) vào bảng điểm và gửi Giáo viên xác nhận.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể gửi ảnh bài kiểm tra lúc này.',
      });
    } finally {
      setSubmittingAi(false);
    }
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    const numeric = Number(manualScore.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 10) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập điểm số hợp lệ từ 0 đến 10 (VD: 8.5).' });
      return;
    }
    setSubmittingManual(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ score: ScoreRecord }>('/api/v1/scores/smart-entry', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeStudent.id,
          inputMethod: 'MANUAL',
          subject,
          examType,
          score: numeric,
          date: examDate,
          note: manualNote.trim(),
        }),
      });
      setManualScore('');
      setManualNote('');
      await onRefresh();
      const hasFlags = (res.score.anomalyFlags?.length || 0) > 0;
      setFeedback({
        type: hasFlags ? 'warning' : 'success',
        text: hasFlags
          ? `Đã ghi nhận ${res.score.score}đ môn ${res.score.subject} (Đang chờ Giáo viên đối chiếu: ${res.score.anomalyFlags![0]}).`
          : `Đã lưu ${res.score.score}đ (${formatExamTypeLabel(res.score.examType)} · ${res.score.subject}) vào sổ học tập.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu điểm thủ công.',
      });
    } finally {
      setSubmittingManual(false);
    }
  };

  if (!activeStudent) {
    return null;
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-brand-blue to-blue-800 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-blue-200 text-xs font-semibold mb-1">
              <Camera className="w-4 h-4" />
              <span>Cập nhật điểm kiểm tra trực tiếp</span>
            </div>
            <h3 className="text-xl font-bold tracking-tight">
              Cập nhật điểm kiểm tra &amp; Lưu ảnh bài thi
            </h3>
            <p className="text-sm text-blue-100/90 mt-1">
              Chụp ảnh bài kiểm tra hoặc nhập điểm thủ công để cập nhật ngay vào học bạ của học sinh.
            </p>
          </div>
          {students.length > 1 && (
            <div className="sm:w-60 shrink-0">
              <label className="block text-xs text-blue-200 font-medium mb-1">Học sinh áp dụng</label>
              <select
                value={activeStudent.id}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-white text-sm font-semibold focus:outline-none"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id} className="text-slate-900">
                    {st.fullName} ({st.centerClass})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <ModuleQuickGuideBar
          guideId="student-score-portal"
          title="Cách cập nhật điểm & lưu ảnh bài kiểm tra"
          steps={[
            {
              step: '01',
              label: 'Chọn cách nhập điểm',
              hint: 'Chụp ảnh tờ bài kiểm tra hoặc chọn Nhập tay thủ công.',
              actionLabel: entryMode === 'MANUAL' ? 'Chuyển sang Chụp ảnh' : 'Chuyển sang Nhập tay',
              onAction: () => {
                setEntryMode(entryMode === 'MANUAL' ? 'SMART_PHOTO' : 'MANUAL');
                setFeedback(null);
              },
            },
            {
              step: '02',
              label: 'Kiểm tra môn, loại điểm & con điểm',
              hint: 'Xem lại điểm tự đọc từ ảnh và chỉnh nhanh nếu cần.',
            },
            {
              step: '03',
              label: 'Bấm Lưu vào học bạ',
              hint: 'Điểm và ảnh bài thi được lưu gọn gàng cho phụ huynh & giáo viên theo dõi.',
            },
          ]}
        />

        {/* Segmented Mode Switch — 48px touch target */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setEntryMode('SMART_PHOTO');
              setFeedback(null);
            }}
            className={`min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              entryMode === 'SMART_PHOTO'
                ? 'bg-white text-brand-blue shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Chụp ảnh bài thi</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryMode('MANUAL');
              setFeedback(null);
            }}
            className={`min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              entryMode === 'MANUAL'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PenLine className="w-4 h-4 shrink-0" />
            <span>Nhập tay thủ công</span>
          </button>
        </div>

        {/* Common Subject / Column / Date selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Môn học</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            >
              {subjectOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cột điểm kiểm tra</label>
            <select
              value={examType}
              onChange={(e) => setExamType(e.target.value as ScoreExamType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            >
              {SCORE_EXAM_TYPE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày kiểm tra</label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            />
          </div>
        </div>

        {/* Feedback banner */}
        {feedback && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : feedback.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* MODE 1: SMART PHOTO AI ENTRY */}
        {entryMode === 'SMART_PHOTO' ? (
          <div className="space-y-4">
            {/* Hidden file inputs for Rear Camera & Gallery */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handlePhotoSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handlePhotoSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {!scannedDoc ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[88px] p-5 rounded-2xl border-2 border-dashed border-brand-blue/40 bg-blue-50/40 hover:bg-blue-50 transition-colors flex flex-col items-center justify-center gap-2 text-brand-blue font-bold"
                >
                  {compressing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Camera className="w-7 h-7" />
                  )}
                  <span>{compressing ? 'Đang làm rõ ảnh bài kiểm tra...' : 'Mở Camera chụp bài kiểm tra'}</span>
                  <span className="text-xs font-normal text-slate-500">
                    Tự động làm sáng trang giấy, rõ nét chữ và điểm số
                  </span>
                </button>

                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[88px] p-5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 transition-colors flex flex-col items-center justify-center gap-2 text-slate-700 font-bold"
                >
                  <Upload className="w-7 h-7 text-slate-500" />
                  <span>Chọn ảnh bài thi từ thư viện máy</span>
                  <span className="text-xs font-normal text-slate-500">
                    Tự động giảm dung lượng gọn nhẹ, gửi nhanh trên điện thoại
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-5 bg-white rounded-xl border border-slate-200 p-2">
                    <img
                      src={scannedDoc.dataUrl}
                      alt="Ảnh bài kiểm tra đã làm rõ"
                      className="w-full max-h-64 object-contain rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-7 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-900">Ảnh bài kiểm tra đã sẵn sàng</div>
                      <button
                        type="button"
                        onClick={() => setScannedDoc(null)}
                        className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                      >
                        Chụp lại ảnh khác
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-xs text-slate-500">Ảnh gốc</div>
                        <div className="font-bold text-slate-700 tabular-nums">{scannedDoc.originalKB} KB</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div className="text-xs text-emerald-700">Ảnh tối ưu</div>
                        <div className="font-bold text-emerald-800 tabular-nums">{scannedDoc.compressedKB} KB</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-xs text-slate-500">Kích thước</div>
                        <div className="font-bold text-slate-700 tabular-nums">
                          {scannedDoc.width}×{scannedDoc.height}
                        </div>
                      </div>
                    </div>

                    {/* Background mode switch */}
                    <label className="flex items-start gap-3 p-3 rounded-xl bg-white border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={backgroundMode}
                        onChange={(e) => setBackgroundMode(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded accent-brand-blue"
                      />
                      <div className="text-xs leading-relaxed">
                        <div className="font-semibold text-slate-900">
                          Gửi nhanh trên điện thoại (không cần chờ màn hình)
                        </div>
                        <div className="text-slate-500">
                          Gửi ảnh xong là hoàn tất ngay, hệ thống tự đọc điểm và cập nhật vào sổ học tập.
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      disabled={submittingAi}
                      onClick={handleSubmitSmartPhoto}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-brand-blue text-white font-bold text-sm hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {submittingAi ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{backgroundMode ? 'Đang gửi bài kiểm tra...' : 'Đang đọc điểm & lưu học bạ...'}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>{backgroundMode ? 'Gửi ảnh bài kiểm tra ngay' : 'Đọc điểm & Lưu vào học bạ'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Active Background Processing Queue */}
            {bgJobs.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wide text-brand-blue flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Bài kiểm tra đang xử lý ({bgJobs.length})
                </div>
                {bgJobs.map((job) => (
                  <div
                    key={job.archiveId}
                    className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">
                        {job.subject} · {formatExamTypeLabel(job.examType)}
                      </div>
                      {job.anomalyFlags && job.anomalyFlags.length > 0 && (
                        <div className="text-xs text-amber-700 mt-1">{job.anomalyFlags[0]}</div>
                      )}
                      {job.errorMessage && (
                        <div className="text-xs text-rose-600 mt-1">{job.errorMessage}</div>
                      )}
                    </div>
                    <div className="shrink-0 font-bold text-xs">
                      {job.status === 'PROCESSING' ? (
                        <span className="inline-flex items-center gap-1.5 text-brand-blue">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang đọc điểm bài thi...
                        </span>
                      ) : job.status === 'DONE' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 tabular-nums">
                          <CheckCircle2 className="w-4 h-4" /> Đã lưu: {job.extractedScore}đ
                        </span>
                      ) : (
                        <span className="text-rose-600">Chưa đọc được ảnh, vui lòng thử lại</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Latest Extraction Result Card */}
            {latestResult?.archive && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Đã cập nhật điểm: {latestResult.archive.subject} ·{' '}
                    {formatExamTypeLabel(latestResult.archive.examType)} —{' '}
                    <span className="text-emerald-700 tabular-nums">{latestResult.archive.extractedScore}đ</span>
                  </span>
                </div>
                {latestResult.archive.aiSummary && (
                  <p className="text-sm text-slate-700">{latestResult.archive.aiSummary}</p>
                )}
              </div>
            )}
          </div>
        ) : (
          /* MODE 2: MANUAL ENTRY */
          <form onSubmit={handleSubmitManual} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Điểm số đạt được (0 – 10)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualScore}
                  onChange={(e) => setManualScore(e.target.value)}
                  placeholder="VD: 8.5"
                  className="w-full min-h-[48px] px-4 py-2.5 text-lg font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
                />
              </div>
              <div className="sm:col-span-8">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Ghi chú bài kiểm tra / Nội dung còn yếu (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="VD: Sai câu 3 hình học không gian, cần thầy cô ôn lại..."
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Điểm tự nhập sẽ được gửi để Giáo viên xác nhận giúp đảm bảo chính xác.</span>
              </div>
              <button
                type="submit"
                disabled={submittingManual}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-50 shrink-0"
              >
                {submittingManual ? 'Đang ghi nhận...' : 'Lưu điểm vào sổ học tập'}
              </button>
            </div>
          </form>
        )}

        {/* Clean Saved Exam Photos (Audit logs stay strictly in Backend CMS) */}
        {myArchives.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                Bài kiểm tra đã lưu gần đây
              </h4>
              <span className="text-xs text-slate-500 tabular-nums">
                {myArchives.length} bài đã lưu
              </span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {myArchives.slice(0, 6).map((arch) => (
                <div
                  key={arch.id}
                  className="px-4 py-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">{arch.subject}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">{formatExamTypeLabel(arch.examType)}</span>
                      {typeof arch.extractedScore === 'number' && (
                        <span className="font-bold text-brand-blue tabular-nums">{arch.extractedScore}đ</span>
                      )}
                    </div>
                    {arch.examDate && (
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Ngày kiểm tra: {arch.examDate}
                      </div>
                    )}
                  </div>

                  {arch.imageUrl && (
                    <a
                      href={arch.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-blue-900 hover:bg-blue-50 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Xem ảnh bài thi</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
