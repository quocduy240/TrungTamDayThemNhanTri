import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  LineChart as LineChartIcon,
  Play,
  Table2,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CenterPracticeScoreRecord,
  InterventionAlertRecord,
  NationalExam,
  PendingGradebookUploadRecord,
  SchoolScoreAuditLog,
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolSubjectCode,
  ScoreRecord,
  Student,
  TeacherResourceContribution,
} from '../types';
import {
  buildCenterPracticeComparison,
  DEFAULT_ACADEMIC_YEAR,
  NUMERIC_SUBJECT_SPECS,
  parseVnScore,
  QUALITATIVE_SUBJECT_SPECS,
  SCHOOL_SUBJECT_MAP,
} from '../lib/schoolGradebookEngine';
import { compressImageFile } from '../lib/imageOptimizer';
import { uploadSchoolReportImage, type UploadSchoolReportResponse } from '../lib/api';

interface SchoolGradebookAppViewProps {
  student: Student;
  schoolScores: SchoolScoreRecord[];
  centerPracticeScores: CenterPracticeScoreRecord[];
  legacyScores: ScoreRecord[];
  auditLogs: SchoolScoreAuditLog[];
  interventionAlerts: InterventionAlertRecord[];
  pendingUploads?: PendingGradebookUploadRecord[];
  exams?: NationalExam[];
  teacherResources?: TeacherResourceContribution[];
  viewerRole: 'STUDENT' | 'PARENT' | 'STAFF';
  onRefresh?: () => Promise<void>;
  onStartExam?: (exam: NationalExam) => void;
}

export const SchoolGradebookAppView: React.FC<SchoolGradebookAppViewProps> = ({
  student,
  schoolScores,
  centerPracticeScores,
  legacyScores,
  auditLogs,
  interventionAlerts,
  pendingUploads = [],
  exams = [],
  teacherResources = [],
  viewerRole,
  onRefresh,
  onStartExam,
}) => {
  const [academicYear, setAcademicYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [semesterView, setSemesterView] = useState<'HK1' | 'HK2' | 'CA_NAM'>('HK1');
  const [activeSubTab, setActiveSubTab] = useState<'GRADEBOOK' | 'PROGRESS'>('GRADEBOOK');

  // Upload & OCR states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [mismatchPending, setMismatchPending] = useState<{
    imageBase64: string;
    mimeType: string;
    evidenceImageUrl?: string;
    evidenceR2Key?: string;
    reason: string;
  } | null>(null);
  const [expandedConflictCode, setExpandedConflictCode] = useState<SchoolSubjectCode | null>(null);
  const [hoveredProvisionalCode, setHoveredProvisionalCode] = useState<SchoolSubjectCode | null>(null);

  const studentSchoolScores = useMemo(
    () =>
      schoolScores.filter(
        (s) =>
          (s.studentId === student.id || s.studentCode === student.code) &&
          s.academicYear === academicYear,
      ),
    [schoolScores, student.id, student.code, academicYear],
  );

  const studentAlerts = useMemo(
    () =>
      interventionAlerts.filter(
        (a) =>
          (a.studentId === student.id || a.studentCode === student.code) &&
          a.status !== 'COMPLETED',
      ),
    [interventionAlerts, student.id, student.code],
  );

  const studentPendingUploads = useMemo(
    () =>
      pendingUploads.filter(
        (p) =>
          (p.studentId === student.id || p.studentCode === student.code) &&
          p.status === 'NEEDS_MANUAL_REVIEW',
      ),
    [pendingUploads, student.id, student.code],
  );

  const scoresBySubject = useMemo(() => {
    const map = new Map<SchoolSubjectCode, SchoolScoreRecord>();
    if (semesterView === 'CA_NAM') {
      // Combine HK1 & HK2 according to Circular 22: CN = (TBM_HK1 + 2 * TBM_HK2) / 3
      const allCodes = [
        ...NUMERIC_SUBJECT_SPECS.map((s) => s.code),
        ...QUALITATIVE_SUBJECT_SPECS.map((s) => s.code),
      ];
      for (const code of allCodes) {
        const hk1 = studentSchoolScores.find((r) => r.subjectCode === code && r.semester === 'HK1');
        const hk2 = studentSchoolScores.find((r) => r.subjectCode === code && r.semester === 'HK2');
        const primary = hk2 || hk1;
        if (!primary) continue;
        const spec = SCHOOL_SUBJECT_MAP[code];
        let yearTbm: string | null = null;
        if (spec.evalType === 'QUALITATIVE') {
          if (hk1?.tbmVal && hk2?.tbmVal) {
            yearTbm = hk2.tbmVal === 'Đ' ? 'Đ' : 'CĐ';
          }
        } else {
          const n1 = parseVnScore(hk1?.tbmVal);
          const n2 = parseVnScore(hk2?.tbmVal);
          if (n1 !== null && n2 !== null) {
            yearTbm = (Math.round(((n1 + 2 * n2) / 3) * 10) / 10).toFixed(1);
          }
        }
        map.set(code, {
          ...primary,
          dgtx: [...(hk1?.dgtx || []), ...(hk2?.dgtx || [])].slice(0, 6),
          gkVal: hk2?.gkVal ?? hk1?.gkVal ?? null,
          ckVal: hk2?.ckVal ?? hk1?.ckVal ?? null,
          tbmVal: yearTbm,
          provisionalTbm: primary.provisionalTbm,
          tbmIsProvisional: !yearTbm,
          hasConflict: Boolean(hk1?.hasConflict || hk2?.hasConflict),
          conflictSummary: hk2?.conflictSummary || hk1?.conflictSummary,
        });
      }
      return map;
    }

    for (const rec of studentSchoolScores) {
      if (rec.semester === semesterView) {
        map.set(rec.subjectCode, rec);
      }
    }
    return map;
  }, [studentSchoolScores, semesterView]);

  const syncSummary = useMemo(() => {
    const records = Array.from(scoresBySubject.values());
    const conflictCount = records.filter((r) => r.hasConflict).length;
    const ocrSyncedCount = records.filter((r) => r.sourcePriority === 'SCHOOL_OCR').length;
    const belowFiveCount = records.filter((r) => {
      if (r.evalType !== 'NUMERIC') return false;
      const all = [...r.dgtx, r.gkVal, r.ckVal]
        .map(parseVnScore)
        .filter((n): n is number => n !== null);
      return all.some((n) => n < 5.0);
    }).length;
    return {
      total: records.length,
      conflictCount,
      ocrSyncedCount,
      belowFiveCount,
    };
  }, [scoresBySubject]);

  const progressChartData = useMemo(
    () =>
      buildCenterPracticeComparison(
        student,
        studentSchoolScores,
        centerPracticeScores,
        legacyScores,
      ),
    [student, studentSchoolScores, centerPracticeScores, legacyScores],
  );

  async function handleFileSelected(file: File) {
    setUploading(true);
    setUploadStatusMsg(null);
    setMismatchPending(null);
    try {
      const compressed = await compressImageFile(file, { maxDim: 1500, quality: 0.86 });
      const targetSemester: SchoolScoreSemester = semesterView === 'HK2' ? 'HK2' : 'HK1';
      const res: UploadSchoolReportResponse = await uploadSchoolReportImage({
        studentId: student.id,
        academicYear,
        semester: targetSemester,
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
      });

      if (res.status === 'NAME_MISMATCH') {
        setMismatchPending({
          imageBase64: compressed.dataUrl,
          mimeType: compressed.mimeType,
          evidenceImageUrl: res.evidenceImageUrl,
          evidenceR2Key: res.evidenceR2Key,
          reason:
            res.message ||
            'Tên học sinh trên ảnh bảng điểm khác với hồ sơ đang chọn. Vui lòng xác nhận trước khi lưu.',
        });
        return;
      }

      if (res.status === 'NEEDS_MANUAL_REVIEW') {
        setUploadStatusMsg({
          tone: 'warning',
          text:
            res.message ||
            'Ảnh đã được lưu vào hàng đợi chờ Giáo viên đối soát thủ công tại CMS.',
        });
        await onRefresh?.();
        return;
      }

      setUploadStatusMsg({
        tone: res.conflictCount && res.conflictCount > 0 ? 'warning' : 'success',
        text: res.message || 'Đã đồng bộ bảng điểm trường thành công.',
      });
      await onRefresh?.();
    } catch (err) {
      setUploadStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Chưa thể tải ảnh bảng điểm lên hệ thống. Vui lòng thử lại.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleConfirmNameMismatch() {
    if (!mismatchPending) return;
    setUploading(true);
    try {
      const targetSemester: SchoolScoreSemester = semesterView === 'HK2' ? 'HK2' : 'HK1';
      const res = await uploadSchoolReportImage({
        studentId: student.id,
        academicYear,
        semester: targetSemester,
        imageBase64: mismatchPending.imageBase64,
        mimeType: mismatchPending.mimeType,
        existingEvidenceUrl: mismatchPending.evidenceImageUrl,
        existingEvidenceKey: mismatchPending.evidenceR2Key,
        confirmNameMismatch: true,
      });
      setMismatchPending(null);
      setUploadStatusMsg({
        tone: res.conflictCount && res.conflictCount > 0 ? 'warning' : 'success',
        text: res.message || 'Đã xác nhận và đồng bộ bảng điểm trường.',
      });
      await onRefresh?.();
    } catch (err) {
      setUploadStatusMsg({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xác nhận đồng bộ bảng điểm.',
      });
    } finally {
      setUploading(false);
    }
  }

  const renderScoreToken = (raw: string | null | undefined, key: string | number) => {
    if (!raw) return <span key={key} className="text-slate-300">—</span>;
    const num = parseVnScore(raw);
    const isLow = num !== null && num < 5.0;
    return (
      <span
        key={key}
        className={`font-mono tabular-nums ${
          isLow ? 'text-red-700 font-extrabold underline decoration-red-400 underline-offset-2' : 'text-slate-900 font-semibold'
        }`}
        title={isLow ? 'Điểm dưới 5.0 — Đã tự động gợi ý kèm bù tại Nhân Trí' : undefined}
      >
        {raw}
      </span>
    );
  };

  const studentInitials = student.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* 1. Header Định danh chuẩn App Trường (Mobile-First Navy Card) */}
      <div className="bg-[#0F2D52] text-white px-5 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {student.avatarUrl ? (
              <img
                src={student.avatarUrl}
                alt={student.fullName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border-2 border-white/30 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-white/15 border border-white/30 flex items-center justify-center text-sm font-extrabold tracking-wide shrink-0">
                {studentInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs text-blue-200 font-medium truncate">
                Học sinh lớp{' '}
                <strong className="text-white font-mono tabular-nums">
                  {student.schoolClass || student.centerClass.replace(/^Lớp\s+/i, '')}
                </strong>{' '}
                ({academicYear})
              </p>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                {student.fullName}
              </h2>
              <p className="text-xs text-blue-100/90 mt-0.5 truncate">
                {student.centerClass} · {student.school || 'TP. Long Xuyên'} · Mã HS:{' '}
                <span className="font-mono tabular-nums">{student.code}</span>
              </p>
            </div>
          </div>

          {/* 2 Quick Dropdowns: Năm học & Học kỳ */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Chọn lớp và năm học"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white rounded-lg border border-blue-200 focus:outline-none cursor-pointer"
            >
              <option value="2026-2027">
                {student.schoolClass || `Khối ${student.grade}`} (2026-2027)
              </option>
              <option value="2025-2026">
                {student.schoolClass || `Khối ${student.grade}`} (2025-2026)
              </option>
            </select>
            <select
              aria-label="Chọn học kỳ"
              value={semesterView}
              onChange={(e) => setSemesterView(e.target.value as 'HK1' | 'HK2' | 'CA_NAM')}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white rounded-lg border border-blue-200 focus:outline-none cursor-pointer"
            >
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
              <option value="CA_NAM">Cả năm</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. Action Bar: Sticky Smartphone Upload CTA + Clean Sync Status */}
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl shadow-sm transition-colors cursor-pointer whitespace-nowrap">
            {uploading ? (
              <Upload className="w-4 h-4 animate-bounce" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>
              {uploading
                ? 'Đang đọc ảnh bảng điểm...'
                : 'Chụp / Tải ảnh bảng điểm từ trường'}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={uploading}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
              }}
            />
          </label>

          {/* Clean unboxed sync status metadata (with explicit icon + text) */}
          <div className="flex items-center gap-1.5 text-xs">
            {syncSummary.conflictCount > 0 ? (
              <>
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-semibold text-amber-800">
                  Vừa cập nhật từ ảnh trường — Chờ GV đối soát ({syncSummary.conflictCount} môn)
                </span>
              </>
            ) : syncSummary.ocrSyncedCount > 0 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-semibold text-emerald-800">
                  Đã đồng bộ bảng điểm trường ({syncSummary.ocrSyncedCount} môn)
                </span>
              </>
            ) : studentPendingUploads.length > 0 ? (
              <>
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-semibold text-amber-800">
                  Có {studentPendingUploads.length} ảnh bảng điểm đang chờ GV đối soát
                </span>
              </>
            ) : (
              <span className="text-slate-600">
                Thông tư 22/2021 · Ưu tiên điểm thật tại trường
              </span>
            )}
          </div>
        </div>

        {/* Segmented Sub-Tab Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('GRADEBOOK')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'GRADEBOOK'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>KQ Học tập (Trường)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('PROGRESS')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'PROGRESS'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <LineChartIcon className="w-3.5 h-3.5" />
            <span>Tiến bộ tại Nhân Trí</span>
          </button>
        </div>
      </div>

      {/* Upload Feedback & Identity Guard Confirmation */}
      {uploadStatusMsg && (
        <div
          className={`mx-5 mt-4 p-3.5 rounded-xl border text-xs font-medium flex items-start justify-between gap-3 ${
            uploadStatusMsg.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : uploadStatusMsg.tone === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{uploadStatusMsg.text}</span>
          <button
            type="button"
            onClick={() => setUploadStatusMsg(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {mismatchPending && (
        <div className="mx-5 mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Cần xác nhận danh tính học sinh trên ảnh bảng điểm</p>
              <p className="text-amber-900">{mismatchPending.reason}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleConfirmNameMismatch()}
              className="min-h-[40px] px-3.5 py-2 font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer"
            >
              Đúng là ảnh của {student.fullName} — Lưu ngay
            </button>
            <button
              type="button"
              onClick={() => setMismatchPending(null)}
              className="min-h-[40px] px-3.5 py-2 font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              Hủy để chọn ảnh khác
            </button>
          </div>
        </div>
      )}

      {/* 3. Main Content Area */}
      {activeSubTab === 'GRADEBOOK' ? (
        <div className="p-5 space-y-6">
          {/* Bảng 1: 8 Môn Đánh giá bằng Nhận xét kết hợp Điểm số */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-bold tracking-wide text-blue-950 uppercase">
                1. Đánh giá bằng nhận xét kết hợp điểm số (8 môn)
              </h3>
              <p className="text-xs text-slate-500">
                Điểm đỏ đậm là &lt; 5.0 · Chấm cam là ô vừa cập nhật từ ảnh trường
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold min-w-[140px]">Môn học</th>
                    <th className="py-2.5 px-3 font-semibold min-w-[120px]">ĐGTX</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center w-14">GK</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center w-14">CK</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-20">TBM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {NUMERIC_SUBJECT_SPECS.map((spec) => {
                    const rec = scoresBySubject.get(spec.code);
                    const isExpandedConflict = expandedConflictCode === spec.code;
                    const tbmNum = parseVnScore(rec?.tbmVal);
                    const hasLowScore =
                      rec &&
                      [...rec.dgtx, rec.gkVal, rec.ckVal]
                        .map(parseVnScore)
                        .some((n) => n !== null && n < 5.0);

                    const latestLogForSubject = auditLogs.find(
                      (l) =>
                        (l.studentId === student.id || l.studentCode === student.code) &&
                        l.subjectCode === spec.code,
                    );

                    return (
                      <React.Fragment key={spec.code}>
                        <tr className={`hover:bg-slate-50/80 ${hasLowScore ? 'bg-red-50/30' : ''}`}>
                          <td className="py-3 px-3 font-semibold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <span>{spec.displayName}</span>
                              {rec?.hasConflict && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedConflictCode(isExpandedConflict ? null : spec.code)
                                  }
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer shrink-0"
                                  title="Bấm xem đối chiếu sai lệch với điểm nhập tay cũ"
                                  aria-label={`Xem sai lệch môn ${spec.displayName}`}
                                >
                                  <Info className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {rec && rec.dgtx.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {rec.dgtx.map((val, idx) => renderScoreToken(val, idx))}
                              </div>
                            ) : (
                              <span className="text-slate-300 font-mono">—</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center">
                            {renderScoreToken(rec?.gkVal, 'gk')}
                          </td>
                          <td className="py-3 px-2.5 text-center">
                            {renderScoreToken(rec?.ckVal, 'ck')}
                          </td>
                          <td className="py-3 px-3 text-right relative">
                            {rec?.tbmVal ? (
                              <span
                                className={`font-mono tabular-nums font-extrabold ${
                                  tbmNum !== null && tbmNum < 5.0
                                    ? 'text-red-700'
                                    : 'text-blue-950'
                                }`}
                              >
                                {rec.tbmVal}
                              </span>
                            ) : rec?.provisionalTbm ? (
                              <button
                                type="button"
                                onMouseEnter={() => setHoveredProvisionalCode(spec.code)}
                                onMouseLeave={() => setHoveredProvisionalCode(null)}
                                onClick={() =>
                                  setHoveredProvisionalCode(
                                    hoveredProvisionalCode === spec.code ? null : spec.code,
                                  )
                                }
                                className="font-mono tabular-nums text-xs text-slate-400 hover:text-blue-900 underline decoration-dotted cursor-pointer"
                                title={`Điểm tạm tính (chưa có CK): ${rec.provisionalTbm}`}
                              >
                                {hoveredProvisionalCode === spec.code
                                  ? `~${rec.provisionalTbm}`
                                  : '—'}
                              </button>
                            ) : (
                              <span className="text-slate-300 font-mono">—</span>
                            )}
                          </td>
                        </tr>
                        {isExpandedConflict && rec?.hasConflict && (
                          <tr className="bg-amber-50/70">
                            <td colSpan={5} className="px-4 py-2.5 text-xs text-amber-950 space-y-1">
                              <p className="font-bold">
                                Điểm vừa cập nhật ưu tiên theo ảnh bảng điểm trường (đang chờ GV đối soát):
                              </p>
                              <p>{rec.conflictSummary}</p>
                              {latestLogForSubject && (
                                <p className="text-amber-800 font-mono text-[11px]">
                                  Bản cũ ({latestLogForSubject.oldSource}): ĐGTX [
                                  {latestLogForSubject.oldPayload.dgtx.join(' ') || '—'}] · GK{' '}
                                  {latestLogForSubject.oldPayload.gkVal || '—'} · CK{' '}
                                  {latestLogForSubject.oldPayload.ckVal || '—'}
                                </p>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bảng 2: 4 Môn Đánh giá bằng Nhận xét (Đ / CĐ) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold tracking-wide text-blue-950 uppercase">
              2. Đánh giá bằng nhận xét (4 môn · Đ / CĐ)
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold min-w-[160px]">Môn học</th>
                    <th className="py-2.5 px-3 font-semibold min-w-[100px]">ĐGTX</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center w-14">GK</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center w-14">CK</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-20">TBM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {QUALITATIVE_SUBJECT_SPECS.map((spec) => {
                    const rec = scoresBySubject.get(spec.code);
                    const renderQual = (val: string | null | undefined, idx?: number) => {
                      if (!val) return <span key={idx} className="text-slate-300">—</span>;
                      const isFail = val === 'CĐ';
                      return (
                        <span
                          key={idx}
                          className={`font-bold ${isFail ? 'text-red-700' : 'text-emerald-700'}`}
                        >
                          {val}
                        </span>
                      );
                    };
                    return (
                      <tr key={spec.code} className="hover:bg-slate-50/80">
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          {spec.displayName}
                        </td>
                        <td className="py-3 px-3">
                          {rec && rec.dgtx.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-x-2.5">
                              {rec.dgtx.map((v, i) => renderQual(v, i))}
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-center">{renderQual(rec?.gkVal)}</td>
                        <td className="py-3 px-2.5 text-center">{renderQual(rec?.ckVal)}</td>
                        <td className="py-3 px-3 text-right">{renderQual(rec?.tbmVal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inline Closed-Loop Reminder if any subject < 5.0 */}
          {studentAlerts.length > 0 && (
            <div className="p-4 rounded-xl bg-red-50/70 border border-red-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-red-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <p className="text-xs font-bold">
                    Kế hoạch Kèm bù Tự động từ Tổ Giáo viên Trả bài ({studentAlerts.length} môn cần củng cố)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('PROGRESS')}
                  className="text-xs font-bold text-blue-900 hover:underline cursor-pointer shrink-0"
                >
                  Xem bài luyện &amp; biểu đồ →
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {studentAlerts.slice(0, 4).map((alert) => {
                  const matchedExam = alert.suggestedExamId
                    ? exams.find((e) => e.id === alert.suggestedExamId)
                    : undefined;
                  return (
                    <div
                      key={alert.id}
                      className="bg-white border border-red-200/80 rounded-lg p-3 text-xs flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950 truncate">
                          {SCHOOL_SUBJECT_MAP[alert.subjectCode]?.displayName || alert.subjectCode} ·{' '}
                          <span className="font-mono tabular-nums text-red-700">
                            {alert.triggerScore.toFixed(1)} điểm
                          </span>
                        </p>
                        <p className="text-slate-600 truncate mt-0.5">
                          {alert.suggestedExamTitle || alert.suggestedPrepTitle || 'Đã đưa vào lịch kèm bù Tổ Trả bài'}
                        </p>
                      </div>
                      {matchedExam && onStartExam && viewerRole !== 'STAFF' && (
                        <button
                          type="button"
                          onClick={() => onStartExam(matchedExam)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Luyện ngay</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* 4. Tab phụ: Tiến bộ tại Nhân Trí (Biểu đồ đối chiếu + Bài luyện từ Thư viện Đề & Bài soạn) */
        <div className="p-5 space-y-6">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-950">
              Biểu đồ Đối chiếu: Điểm tại Trường vs. Điểm Luyện đề &amp; Trả bài tại Nhân Trí
            </h3>
            <p className="text-xs text-slate-600">
              Giúp học sinh và phụ huynh thấy rõ sự tiến bộ sau các buổi kèm 1-1 và làm đề chuẩn tại trung tâm.
            </p>
          </div>

          <div className="h-64 w-full border border-slate-200 rounded-xl p-3 bg-slate-50/40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={progressChartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="subjectName" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '10px',
                    borderColor: '#cbd5e1',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="schoolAvg"
                  name="Điểm tại Trường"
                  stroke="#0F2D52"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="centerAvg"
                  name="Luyện đề tại Nhân Trí"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Assigned Remedial Exams & Lesson Preps */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Bài luyện tập &amp; Tài liệu kèm bù được giao riêng
            </h4>
            {studentAlerts.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900">
                Hiện chưa có môn nào dưới 5.0 cần kèm bù khẩn cấp. Em tiếp tục duy trì lịch soạn bài và trả bài hằng ngày tại Nhân Trí.
              </div>
            ) : (
              <div className="space-y-2.5">
                {studentAlerts.map((alert) => {
                  const matchedExam = alert.suggestedExamId
                    ? exams.find((e) => e.id === alert.suggestedExamId)
                    : undefined;
                  const matchedPrep = alert.suggestedPrepId
                    ? teacherResources.find((r) => r.id === alert.suggestedPrepId)
                    : undefined;
                  return (
                    <div
                      key={alert.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-950">
                            {SCHOOL_SUBJECT_MAP[alert.subjectCode]?.displayName || alert.subjectCode}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums font-bold text-red-700">
                            Điểm trường: {alert.triggerScore.toFixed(1)}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">
                            {alert.status === 'ASSIGNED_TO_TRA_BAI'
                              ? `Tổ Trả bài đã tiếp nhận (${alert.assignedTeacherName || 'GV Quản nhiệm'})`
                              : 'Đã tự động gắn vào Checklist hôm nay'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{alert.note}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {matchedExam && onStartExam && (
                          <button
                            type="button"
                            onClick={() => onStartExam(matchedExam)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Làm đề: {matchedExam.title.slice(0, 28)}</span>
                          </button>
                        )}
                        {matchedPrep && matchedPrep.fileUrl && (
                          <a
                            href={matchedPrep.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Bài soạn riêng</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
