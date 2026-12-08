import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  LineChart as LineChartIcon,
  MessageCircle,
  Minus,
  PenLine,
  Play,
  Save,
  Table2,
  Target,
  X,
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
import {
  calculateTermSubjectTbm,
  calculateYearSubjectTbm,
  parseDgtxScores,
  parseVietnameseScore,
  summarizeStudentCircular22,
  type Circular22Rank,
} from '../utils/gradeCalculator';
import { submitManualScoreEntry } from '../lib/api';
import { SchoolScoreOcrWorkspace } from './SchoolScoreOcrWorkspace';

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

const ZALO_CO_MAN_URL = 'https://zalo.me/0383884575';

function getNumericScoreColorClass(num: number | null, strong = false): string {
  if (num === null) return 'text-slate-400';
  if (num >= 8.0) return strong ? 'text-emerald-700 font-extrabold' : 'text-emerald-700 font-bold';
  if (num >= 6.5) return strong ? 'text-[#0F2942] font-extrabold' : 'text-[#0F2942] font-semibold';
  if (num >= 5.0) return strong ? 'text-amber-700 font-extrabold' : 'text-amber-700 font-semibold';
  return 'text-red-700 font-extrabold underline decoration-red-400 underline-offset-2';
}

function getRankVisualStyle(rank: Circular22Rank): {
  textClass: string;
  bgClass: string;
  borderClass: string;
  hint: string;
} {
  switch (rank) {
    case 'Tốt':
      return {
        textClass: 'text-emerald-800',
        bgClass: 'bg-emerald-50/70',
        borderClass: 'border-emerald-200',
        hint: 'Tất cả môn nhận xét Đạt · 100% môn điểm ≥ 6.5 & ≥ 6 môn ≥ 8.0',
      };
    case 'Khá':
      return {
        textClass: 'text-[#0F2942]',
        bgClass: 'bg-blue-50/70',
        borderClass: 'border-blue-200',
        hint: 'Tất cả môn nhận xét Đạt · 100% môn điểm ≥ 5.0 & ≥ 6 môn ≥ 6.5',
      };
    case 'Đạt':
      return {
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50/70',
        borderClass: 'border-amber-200',
        hint: 'Tối đa 1 môn nhận xét CĐ · ≥ 6 môn ≥ 5.0, không môn nào < 3.5',
      };
    case 'Chưa đạt':
      return {
        textClass: 'text-red-800',
        bgClass: 'bg-red-50/70',
        borderClass: 'border-red-200',
        hint: 'Cần phối hợp Tổ Giáo viên Trả bài Nhân Trí kèm bù trọng điểm',
      };
    default:
      return {
        textClass: 'text-slate-700',
        bgClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
        hint: 'Hoàn thiện đủ điểm Cuối kỳ (CK) để chốt xếp loại Thông tư 22',
      };
  }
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

  // Interactive modals & row details
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [expandedConflictCode, setExpandedConflictCode] = useState<SchoolSubjectCode | null>(null);
  const [hoveredProvisionalCode, setHoveredProvisionalCode] = useState<SchoolSubjectCode | null>(null);

  // Manual self-entry modal state
  const [manualSemester, setManualSemester] = useState<SchoolScoreSemester>('HK1');
  const [manualSubjectCode, setManualSubjectCode] = useState<SchoolSubjectCode>('TOAN');
  const [manualDgtxText, setManualDgtxText] = useState('');
  const [manualGk, setManualGk] = useState('');
  const [manualCk, setManualCk] = useState('');
  const [manualQualDgtx, setManualQualDgtx] = useState<'' | 'Đ' | 'CĐ'>('');
  const [manualQualGk, setManualQualGk] = useState<'' | 'Đ' | 'CĐ'>('');
  const [manualQualCk, setManualQualCk] = useState<'' | 'Đ' | 'CĐ'>('');
  const [manualNote, setManualNote] = useState('');
  const [manualSaving, setManualSaving] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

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

  // Map by subject for current HK1 / HK2
  const scoresBySubject = useMemo(() => {
    const map = new Map<SchoolSubjectCode, SchoolScoreRecord>();
    if (semesterView === 'CA_NAM') return map;
    for (const rec of studentSchoolScores) {
      if (rec.semester === semesterView) {
        map.set(rec.subjectCode, rec);
      }
    }
    return map;
  }, [studentSchoolScores, semesterView]);

  // Map by subject for CA_NAM comparison (HK1 vs HK2 -> Year TBM + Trend)
  const fullYearRows = useMemo(() => {
    const numeric = NUMERIC_SUBJECT_SPECS.map((spec) => {
      const hk1 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK1');
      const hk2 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK2');
      const calc1 = hk1 ? calculateTermSubjectTbm(hk1.dgtx, hk1.gkVal, hk1.ckVal) : null;
      const calc2 = hk2 ? calculateTermSubjectTbm(hk2.dgtx, hk2.gkVal, hk2.ckVal) : null;
      const hk1Official = calc1?.tbmOfficial ?? parseVietnameseScore(hk1?.tbmVal);
      const hk2Official = calc2?.tbmOfficial ?? parseVietnameseScore(hk2?.tbmVal);
      const hk1Display = hk1Official ?? calc1?.tbmProvisional ?? parseVietnameseScore(hk1?.provisionalTbm);
      const hk2Display = hk2Official ?? calc2?.tbmProvisional ?? parseVietnameseScore(hk2?.provisionalTbm);
      const yearOfficial = calculateYearSubjectTbm(hk1Official, hk2Official);
      const delta =
        hk1Display !== null && hk2Display !== null
          ? Math.round((hk2Display - hk1Display) * 10) / 10
          : null;
      const isPending =
        hk1?.verificationStatus === 'PENDING_VERIFY' || hk2?.verificationStatus === 'PENDING_VERIFY';
      return {
        spec,
        hk1Official,
        hk2Official,
        hk1Provisional: hk1Official === null ? calc1?.tbmProvisional ?? null : null,
        hk2Provisional: hk2Official === null ? calc2?.tbmProvisional ?? null : null,
        yearOfficial,
        delta,
        isPending,
      };
    });

    const qualitative = QUALITATIVE_SUBJECT_SPECS.map((spec) => {
      const hk1 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK1');
      const hk2 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK2');
      const v1 = hk1?.tbmVal || hk1?.ckVal || hk1?.gkVal || null;
      const v2 = hk2?.tbmVal || hk2?.ckVal || hk2?.gkVal || null;
      const yearVal = v2 ? (v2 === 'Đ' ? 'Đ' : 'CĐ') : null;
      const isPending =
        hk1?.verificationStatus === 'PENDING_VERIFY' || hk2?.verificationStatus === 'PENDING_VERIFY';
      return {
        spec,
        hk1Val: v1,
        hk2Val: v2,
        yearVal,
        isPending,
      };
    });

    return { numeric, qualitative };
  }, [studentSchoolScores]);

  // Deterministic Circular 22 summary
  const circular22Summary = useMemo(
    () => summarizeStudentCircular22(studentSchoolScores, semesterView),
    [studentSchoolScores, semesterView],
  );

  const syncSummary = useMemo(() => {
    const relevant =
      semesterView === 'CA_NAM'
        ? studentSchoolScores
        : studentSchoolScores.filter((r) => r.semester === semesterView);
    const conflictCount = relevant.filter((r) => r.hasConflict).length;
    const ocrSyncedCount = relevant.filter((r) => r.sourcePriority === 'SCHOOL_OCR').length;
    const pendingVerifyCount = relevant.filter(
      (r) => r.verificationStatus === 'PENDING_VERIFY',
    ).length;
    return {
      total: relevant.length,
      conflictCount,
      ocrSyncedCount,
      pendingVerifyCount,
    };
  }, [studentSchoolScores, semesterView]);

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

  // Open manual entry modal pre-populated with existing scores for selected subject
  function openManualModalForSubject(code: SchoolSubjectCode = 'TOAN') {
    const targetSem: SchoolScoreSemester = semesterView === 'HK2' ? 'HK2' : 'HK1';
    setManualSemester(targetSem);
    loadManualSubjectIntoForm(code, targetSem);
    setManualFeedback(null);
    setShowManualModal(true);
  }

  function loadManualSubjectIntoForm(code: SchoolSubjectCode, sem: SchoolScoreSemester) {
    setManualSubjectCode(code);
    const existing = studentSchoolScores.find(
      (r) => r.subjectCode === code && r.semester === sem,
    );
    const spec = SCHOOL_SUBJECT_MAP[code];
    if (spec?.evalType === 'QUALITATIVE') {
      const qVal = (v: string | null | undefined): '' | 'Đ' | 'CĐ' =>
        v === 'Đ' || v === 'CĐ' ? v : '';
      setManualQualDgtx(qVal(existing?.dgtx?.[0]));
      setManualQualGk(qVal(existing?.gkVal));
      setManualQualCk(qVal(existing?.ckVal || existing?.tbmVal));
      setManualDgtxText('');
      setManualGk('');
      setManualCk('');
    } else {
      setManualDgtxText(existing?.dgtx?.join(' ') || '');
      setManualGk(existing?.gkVal || '');
      setManualCk(existing?.ckVal || '');
      setManualQualDgtx('');
      setManualQualGk('');
      setManualQualCk('');
    }
    setManualNote(existing?.teacherNote || '');
  }

  const manualSubjectSpec = SCHOOL_SUBJECT_MAP[manualSubjectCode] || NUMERIC_SUBJECT_SPECS[0];
  const manualLiveCalc = useMemo(() => {
    if (manualSubjectSpec.evalType !== 'NUMERIC') return null;
    const dgtxList = parseDgtxScores(manualDgtxText);
    return calculateTermSubjectTbm(dgtxList, manualGk, manualCk);
  }, [manualSubjectSpec.evalType, manualDgtxText, manualGk, manualCk]);

  async function handleSaveManualEntry(e: React.FormEvent) {
    e.preventDefault();
    setManualSaving(true);
    setManualFeedback(null);
    try {
      const isQualitative = manualSubjectSpec.evalType === 'QUALITATIVE';
      const entry = isQualitative
        ? {
            subjectCode: manualSubjectCode,
            dgtx: manualQualDgtx ? [manualQualDgtx] : [],
            gkVal: manualQualGk || null,
            ckVal: manualQualCk || null,
            teacherNote: manualNote.trim() || undefined,
          }
        : {
            subjectCode: manualSubjectCode,
            dgtx: parseDgtxScores(manualDgtxText),
            gkVal: manualGk.trim() || null,
            ckVal: manualCk.trim() || null,
            teacherNote: manualNote.trim() || undefined,
          };

      const res = await submitManualScoreEntry({
        studentId: student.id,
        academicYear,
        semester: manualSemester,
        sourcePriority: 'TEACHER_MANUAL',
        entries: [entry],
      });

      const pendingNote =
        res.verificationStatus === 'PENDING_VERIFY'
          ? ' — đang ở trạng thái "Chờ thầy cô đối chiếu".'
          : ' — đã xác thực trực tiếp vào học bạ.';

      setManualFeedback({
        tone: 'success',
        text: `Đã lưu điểm môn ${manualSubjectSpec.displayName} (${manualSemester})${pendingNote}`,
      });
      setStatusBanner({
        tone: res.verificationStatus === 'PENDING_VERIFY' ? 'warning' : 'success',
        text: `Đã cập nhật điểm môn ${manualSubjectSpec.displayName} (${manualSemester})${pendingNote}`,
      });
      await onRefresh?.();
    } catch (err) {
      setManualFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Chưa thể lưu điểm. Vui lòng kiểm tra lại.',
      });
    } finally {
      setManualSaving(false);
    }
  }

  const renderScoreToken = (raw: string | null | undefined, key: string | number) => {
    if (!raw) return <span key={key} className="text-slate-300 font-mono">—</span>;
    const num = parseVnScore(raw);
    return (
      <span
        key={key}
        className={`font-mono tabular-nums ${getNumericScoreColorClass(num)}`}
        title={
          num !== null && num < 5.0
            ? 'Điểm dưới 5.0 — Nhờ GV Trả bài Nhân Trí kèm bù'
            : undefined
        }
      >
        {raw}
      </span>
    );
  };

  const renderQualToken = (val: string | null | undefined, key?: string | number) => {
    if (!val) return <span key={key} className="text-slate-300">—</span>;
    const isFail = val === 'CĐ';
    return (
      <span
        key={key}
        className={`font-bold ${isFail ? 'text-red-700' : 'text-emerald-700'}`}
      >
        {val}
      </span>
    );
  };

  const studentInitials = student.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const rankStyle = getRankVisualStyle(circular22Summary.academicRank);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      {/* 1. Navy Student Identity Banner — Chuẩn App Trường & Nhân Trí */}
      <div className="bg-gradient-to-br from-[#0F2942] to-[#164370] text-white px-4 sm:px-5 pt-4 pb-5 space-y-4">
        {/* Top bar: Title + Quick Entry CTAs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-sky-200 shrink-0" />
            <span className="text-xs sm:text-sm font-bold tracking-wide text-white truncate">
              Kết quả học tập · Nhân Trí
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openManualModalForSubject('TOAN')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition-colors cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Tự nhập điểm</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOcrModal(true)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0F2942] bg-white hover:bg-sky-50 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Nhập bằng ảnh</span>
            </button>
          </div>
        </div>

        {/* Identity Row + 2 Selectors */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {student.avatarUrl ? (
              <img
                src={student.avatarUrl}
                alt={student.fullName}
                referrerPolicy="no-referrer"
                className="w-13 h-13 rounded-full object-cover border-2 border-white/35 shrink-0"
              />
            ) : (
              <div className="w-13 h-13 rounded-full bg-white/15 border border-white/30 flex items-center justify-center text-sm font-extrabold tracking-wide shrink-0">
                {studentInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs text-sky-200 font-medium truncate">
                Học sinh lớp{' '}
                <strong className="text-white font-mono tabular-nums">
                  {student.schoolClass || student.centerClass.replace(/^Lớp\s+/i, '')}
                </strong>{' '}
                ({academicYear}) · {student.school || 'TP. Long Xuyên'}
              </p>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate mt-0.5">
                {student.fullName}
              </h2>
              <p className="text-xs text-sky-100/90 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  Nhóm Nhân Trí: <strong className="text-white">{student.centerClass}</strong>
                </span>
                <span className="opacity-50">·</span>
                <span>
                  Vào học: <strong className="text-white">{student.enrollmentTiming || 'Đầu năm'}</strong>
                </span>
                <span className="opacity-50">·</span>
                <span className="font-mono tabular-nums">Mã HS: {student.code}</span>
              </p>
            </div>
          </div>

          {/* 2 Dropdowns: Lớp & Năm học + Học kỳ */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <select
              aria-label="Chọn lớp và năm học"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#0F2942] bg-white rounded-lg border border-sky-200 focus:outline-none cursor-pointer"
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
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#0F2942] bg-white rounded-lg border border-sky-200 focus:outline-none cursor-pointer"
            >
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
              <option value="CA_NAM">Cả năm</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. Clean Sub-Bar: Sync Status & View Switcher */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {syncSummary.pendingVerifyCount > 0 ? (
            <div className="flex items-center gap-1.5 font-semibold text-amber-800">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Có {syncSummary.pendingVerifyCount} môn đang chờ thầy cô Nhân Trí đối chiếu
              </span>
            </div>
          ) : syncSummary.conflictCount > 0 ? (
            <div className="flex items-center gap-1.5 font-semibold text-amber-800">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Vừa cập nhật từ ảnh trường — Chờ GV đối soát ({syncSummary.conflictCount} môn)
              </span>
            </div>
          ) : syncSummary.ocrSyncedCount > 0 ? (
            <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Đã đồng bộ bảng điểm trường ({syncSummary.ocrSyncedCount} môn)
              </span>
            </div>
          ) : studentPendingUploads.length > 0 ? (
            <div className="flex items-center gap-1.5 font-semibold text-amber-800">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Có {studentPendingUploads.length} ảnh bảng điểm đang chờ GV đối soát
              </span>
            </div>
          ) : (
            <span className="text-slate-600">
              Chuẩn Thông tư 22/2021/TT-BGDĐT · Tự động tính TBM &amp; xếp loại học tập
            </span>
          )}
        </div>

        {/* Segmented Sub-Tab Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('GRADEBOOK')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'GRADEBOOK'
                ? 'bg-white text-[#0F2942] shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Bảng điểm trường</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('PROGRESS')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'PROGRESS'
                ? 'bg-white text-[#0F2942] shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <LineChartIcon className="w-3.5 h-3.5" />
            <span>Tiến bộ tại Nhân Trí</span>
          </button>
        </div>
      </div>

      {/* Inline Notification Banner */}
      {statusBanner && (
        <div
          className={`mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl border text-xs font-medium flex items-start justify-between gap-3 ${
            statusBanner.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusBanner.tone === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 3. Main Content Area */}
      {activeSubTab === 'GRADEBOOK' ? (
        <div className="p-4 sm:p-5 space-y-6">
          {/* Bảng 1: 8 Môn Đánh giá bằng Nhận xét kết hợp Điểm số */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-bold tracking-wide text-[#0F2942] uppercase">
                1. Đánh giá bằng nhận xét kết hợp điểm số (8 môn)
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500">
                <span className="text-emerald-700 font-semibold">≥8.0</span> ·{' '}
                <span className="text-[#0F2942] font-semibold">6.5–7.9</span> ·{' '}
                <span className="text-amber-700 font-semibold">5.0–6.4</span> ·{' '}
                <span className="text-red-700 font-bold">&lt;5.0 (cần kèm bù)</span>
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              {semesterView === 'CA_NAM' ? (
                /* Full-Year Table Mode: Môn học | HK1 | HK2 | Cả năm | Xu hướng */
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 font-semibold min-w-[140px]">Môn học</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-16">HK1</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-16">HK2</th>
                      <th className="py-2.5 px-3 font-semibold text-center w-20">Cả năm</th>
                      <th className="py-2.5 px-3 font-semibold text-right w-24">Xu hướng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fullYearRows.numeric.map((row) => {
                      const isBelow5 = row.yearOfficial !== null && row.yearOfficial < 5.0;
                      return (
                        <tr
                          key={row.spec.code}
                          className={`hover:bg-slate-50/80 ${isBelow5 ? 'bg-red-50/35' : ''}`}
                        >
                          <td className="py-3 px-3 font-semibold text-slate-900">
                            <div className="flex flex-col">
                              <span>{row.spec.displayName}</span>
                              {row.isPending && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                                  <Clock className="w-3 h-3" /> Chờ thầy cô đối chiếu
                                </span>
                              )}
                              {isBelow5 && (
                                <span className="text-[11px] font-semibold text-red-700 mt-0.5">
                                  Nhờ GV Trả bài kèm bù
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {row.hk1Official !== null ? (
                              <span className={getNumericScoreColorClass(row.hk1Official)}>
                                {row.hk1Official.toFixed(1)}
                              </span>
                            ) : row.hk1Provisional !== null ? (
                              <span
                                className="text-slate-400 text-xs"
                                title="Điểm tạm tính HK1 (chưa có CK)"
                              >
                                ~{row.hk1Provisional.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {row.hk2Official !== null ? (
                              <span className={getNumericScoreColorClass(row.hk2Official)}>
                                {row.hk2Official.toFixed(1)}
                              </span>
                            ) : row.hk2Provisional !== null ? (
                              <span
                                className="text-slate-400 text-xs"
                                title="Điểm tạm tính HK2 (chưa có CK)"
                              >
                                ~{row.hk2Provisional.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">
                            {row.yearOfficial !== null ? (
                              <span className={getNumericScoreColorClass(row.yearOfficial, true)}>
                                {row.yearOfficial.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                            {row.delta === null ? (
                              <span className="text-slate-300">—</span>
                            ) : row.delta > 0 ? (
                              <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700">
                                <ArrowUpRight className="w-3.5 h-3.5" />+{row.delta.toFixed(1)}
                              </span>
                            ) : row.delta < 0 ? (
                              <span className="inline-flex items-center gap-0.5 font-bold text-red-700">
                                <ArrowDownRight className="w-3.5 h-3.5" />
                                {row.delta.toFixed(1)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-slate-500">
                                <Minus className="w-3.5 h-3.5" />
                                0.0
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                /* Term Table Mode (HK1 / HK2): Môn học | ĐGTX | GK | CK | TBM */
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 font-semibold min-w-[138px]">Môn học</th>
                      <th className="py-2.5 px-3 font-semibold min-w-[116px]">ĐGTX</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-14">GK</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-14">CK</th>
                      <th className="py-2.5 px-3 font-semibold text-right w-18">TBM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {NUMERIC_SUBJECT_SPECS.map((spec) => {
                      const rec = scoresBySubject.get(spec.code);
                      const isExpandedConflict = expandedConflictCode === spec.code;
                      const calc = rec
                        ? calculateTermSubjectTbm(rec.dgtx, rec.gkVal, rec.ckVal)
                        : null;
                      const officialTbmNum = calc?.tbmOfficial ?? parseVietnameseScore(rec?.tbmVal);
                      const provisionalTbmNum =
                        calc?.tbmProvisional ?? parseVietnameseScore(rec?.provisionalTbm);
                      const hasLowScore =
                        (officialTbmNum !== null && officialTbmNum < 5.0) ||
                        Boolean(
                          rec &&
                            [...rec.dgtx, rec.gkVal, rec.ckVal]
                              .map(parseVnScore)
                              .some((n) => n !== null && n < 5.0),
                        );

                      const latestLogForSubject = auditLogs.find(
                        (l) =>
                          (l.studentId === student.id || l.studentCode === student.code) &&
                          l.subjectCode === spec.code,
                      );

                      return (
                        <React.Fragment key={spec.code}>
                          <tr className={`hover:bg-slate-50/80 ${hasLowScore ? 'bg-red-50/35' : ''}`}>
                            <td className="py-3 px-3 font-semibold text-slate-900">
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span>{spec.displayName}</span>
                                  {rec?.hasConflict && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedConflictCode(
                                          isExpandedConflict ? null : spec.code,
                                        )
                                      }
                                      className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer shrink-0"
                                      title="Bấm xem đối chiếu sai lệch với điểm nhập tay cũ"
                                      aria-label={`Xem sai lệch môn ${spec.displayName}`}
                                    >
                                      <Info className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {rec?.verificationStatus === 'PENDING_VERIFY' && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                                    <Clock className="w-3 h-3" /> Chờ thầy cô đối chiếu
                                  </span>
                                )}
                                {hasLowScore && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveSubTab('PROGRESS')}
                                    className="text-left text-[11px] font-semibold text-red-700 hover:underline mt-0.5 cursor-pointer"
                                  >
                                    Nhờ GV Trả bài kèm bù →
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
                              {officialTbmNum !== null ? (
                                <span
                                  className={`font-mono tabular-nums ${getNumericScoreColorClass(
                                    officialTbmNum,
                                    true,
                                  )}`}
                                >
                                  {officialTbmNum.toFixed(1)}
                                </span>
                              ) : provisionalTbmNum !== null ? (
                                <button
                                  type="button"
                                  onMouseEnter={() => setHoveredProvisionalCode(spec.code)}
                                  onMouseLeave={() => setHoveredProvisionalCode(null)}
                                  onClick={() =>
                                    setHoveredProvisionalCode(
                                      hoveredProvisionalCode === spec.code ? null : spec.code,
                                    )
                                  }
                                  className="font-mono tabular-nums text-xs text-slate-400 hover:text-[#0F2942] underline decoration-dotted cursor-pointer"
                                  title={`Điểm tạm tính (chưa có CK): ${provisionalTbmNum.toFixed(1)}`}
                                >
                                  {hoveredProvisionalCode === spec.code
                                    ? `~${provisionalTbmNum.toFixed(1)}`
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
              )}
            </div>
          </div>

          {/* Bảng 2: 4 Môn Đánh giá bằng Nhận xét (Đ / CĐ) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold tracking-wide text-[#0F2942] uppercase">
              2. Đánh giá bằng nhận xét (4 môn · Đ / CĐ)
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              {semesterView === 'CA_NAM' ? (
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 font-semibold min-w-[160px]">Môn học</th>
                      <th className="py-2.5 px-3 font-semibold text-center w-20">HK1</th>
                      <th className="py-2.5 px-3 font-semibold text-center w-20">HK2</th>
                      <th className="py-2.5 px-3 font-semibold text-right w-24">Cả năm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fullYearRows.qualitative.map((row) => (
                      <tr key={row.spec.code} className="hover:bg-slate-50/80">
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          <div>{row.spec.displayName}</div>
                          {row.isPending && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                              <Clock className="w-3 h-3" /> Chờ thầy cô đối chiếu
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">{renderQualToken(row.hk1Val)}</td>
                        <td className="py-3 px-3 text-center">{renderQualToken(row.hk2Val)}</td>
                        <td className="py-3 px-3 text-right">{renderQualToken(row.yearVal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 font-semibold min-w-[160px]">Môn học</th>
                      <th className="py-2.5 px-3 font-semibold min-w-[96px]">ĐGTX</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-14">GK</th>
                      <th className="py-2.5 px-2.5 font-semibold text-center w-14">CK</th>
                      <th className="py-2.5 px-3 font-semibold text-right w-18">TBM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {QUALITATIVE_SUBJECT_SPECS.map((spec) => {
                      const rec = scoresBySubject.get(spec.code);
                      return (
                        <tr key={spec.code} className="hover:bg-slate-50/80">
                          <td className="py-3 px-3 font-semibold text-slate-900">
                            <div>{spec.displayName}</div>
                            {rec?.verificationStatus === 'PENDING_VERIFY' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                                <Clock className="w-3 h-3" /> Chờ thầy cô đối chiếu
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {rec && rec.dgtx.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-x-2.5">
                                {rec.dgtx.map((v, i) => renderQualToken(v, i))}
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center">{renderQualToken(rec?.gkVal)}</td>
                          <td className="py-3 px-2.5 text-center">{renderQualToken(rec?.ckVal)}</td>
                          <td className="py-3 px-3 text-right">{renderQualToken(rec?.tbmVal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* 4. Khối Tổng kết Thông tư 22 & Chẩn đoán Nhân Trí */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#0F2942] shrink-0" />
                <h3 className="text-xs sm:text-sm font-bold text-[#0F2942] uppercase tracking-wide">
                  Tổng kết Thông tư 22 &amp; Chẩn đoán Nhân Trí (
                  {semesterView === 'CA_NAM'
                    ? 'Cả năm'
                    : semesterView === 'HK2'
                      ? 'Học kỳ 2'
                      : 'Học kỳ 1'}
                  )
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Công thức chuẩn Thông tư 22/2021/TT-BGDĐT
              </span>
            </div>

            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Card 1: ĐTB các môn */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  ĐTB các môn
                </p>
                <div className="flex items-baseline gap-2">
                  {circular22Summary.gpaOfficial !== null ? (
                    <span
                      className={`text-2xl font-extrabold font-mono tabular-nums ${getNumericScoreColorClass(
                        circular22Summary.gpaOfficial,
                        true,
                      )}`}
                    >
                      {circular22Summary.gpaOfficial.toFixed(1)}
                    </span>
                  ) : circular22Summary.gpaProvisional !== null ? (
                    <>
                      <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-700">
                        ~{circular22Summary.gpaProvisional.toFixed(1)}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">Tạm tính</span>
                    </>
                  ) : (
                    <span className="text-2xl font-extrabold font-mono text-slate-300">—</span>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  {circular22Summary.countedOfficialSubjects}/8 môn đã có TBM chính thức
                  {circular22Summary.below5Subjects.length > 0
                    ? ` · ${circular22Summary.below5Subjects.length} môn dưới 5.0`
                    : ''}
                </p>
              </div>

              {/* Card 2: Xếp loại Học tập Thông tư 22 */}
              <div
                className={`border rounded-xl p-4 space-y-1.5 ${rankStyle.bgClass} ${rankStyle.borderClass}`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Xếp loại Học tập (TT22)
                </p>
                <p className={`text-2xl font-extrabold tracking-tight ${rankStyle.textClass}`}>
                  {circular22Summary.academicRank}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">{rankStyle.hint}</p>
              </div>

              {/* Card 3: Điểm cần tập trung tuần này */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Điểm cần tập trung tuần này
                </p>
                {circular22Summary.focusSubjects.length > 0 ? (
                  <div className="space-y-1.5">
                    {circular22Summary.focusSubjects.slice(0, 2).map((item) => (
                      <div key={item.subjectCode} className="text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{item.subjectName}</span>
                          {item.score !== null && (
                            <span
                              className={`font-mono tabular-nums ${getNumericScoreColorClass(
                                item.score,
                                true,
                              )}`}
                            >
                              {item.score.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">{item.reason}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-800 font-medium">
                    Các môn đang đạt phong độ ổn định. Tiếp tục giữ nhịp soạn bài &amp; trả bài tại Nhân Trí.
                  </p>
                )}
              </div>
            </div>

            {/* Action Strip: Self Entry + AI OCR + Zalo Cô Mẫn */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/80">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openManualModalForSubject('TOAN')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2942] bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer transition-colors"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Tự nhập điểm mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowOcrModal(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0F2942] hover:bg-[#164370] rounded-xl cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Chụp ảnh bảng điểm trường (AI OCR)</span>
                </button>
              </div>
              <a
                href={ZALO_CO_MAN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-sky-700" />
                <span>Nhắn Zalo Cô Mẫn (0383.88.45.75)</span>
              </a>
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
                  className="text-xs font-bold text-[#0F2942] hover:underline cursor-pointer shrink-0"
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
                          {alert.suggestedExamTitle ||
                            alert.suggestedPrepTitle ||
                            'Đã đưa vào lịch kèm bù Tổ Trả bài'}
                        </p>
                      </div>
                      {matchedExam && onStartExam && viewerRole !== 'STAFF' && (
                        <button
                          type="button"
                          onClick={() => onStartExam(matchedExam)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-[#0F2942] hover:bg-[#164370] rounded-lg shrink-0 cursor-pointer"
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
        /* 5. Tab phụ: Tiến bộ tại Nhân Trí (Biểu đồ đối chiếu + Bài luyện kèm bù) */
        <div className="p-4 sm:p-5 space-y-6">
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
                  stroke="#0F2942"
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
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0F2942] hover:bg-[#164370] rounded-lg cursor-pointer"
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
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2942] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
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

      {/* MODAL 1: Tự nhập điểm mới (Self-Entry -> PENDING_VERIFY cho PH/HS, VERIFIED cho GV) */}
      {showManualModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tự nhập điểm mới"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="bg-[#0F2942] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">Tự nhập điểm mới · {student.fullName}</h3>
                <p className="text-xs text-sky-200 mt-0.5">
                  Năm học {academicYear} · Công thức Thông tư 22 tính TBM tự động
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Đóng cửa sổ nhập điểm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveManualEntry(e)} className="p-5 space-y-4">
              {viewerRole !== 'STAFF' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Điểm phụ huynh/học sinh tự nhập sẽ hiển thị nhãn{' '}
                    <strong>&ldquo;Chờ thầy cô đối chiếu&rdquo;</strong> cho đến khi giáo viên Nhân Trí xác nhận 1 chạm.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Học kỳ</span>
                  <select
                    value={manualSemester}
                    onChange={(e) => {
                      const sem = e.target.value as SchoolScoreSemester;
                      setManualSemester(sem);
                      loadManualSubjectIntoForm(manualSubjectCode, sem);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-semibold"
                  >
                    <option value="HK1">Học kỳ 1</option>
                    <option value="HK2">Học kỳ 2</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Môn học</span>
                  <select
                    value={manualSubjectCode}
                    onChange={(e) =>
                      loadManualSubjectIntoForm(e.target.value as SchoolSubjectCode, manualSemester)
                    }
                    className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-semibold"
                  >
                    <optgroup label="8 Môn tính điểm số">
                      {NUMERIC_SUBJECT_SPECS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.displayName}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="4 Môn nhận xét (Đ / CĐ)">
                      {QUALITATIVE_SUBJECT_SPECS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.displayName}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              </div>

              {manualSubjectSpec.evalType === 'NUMERIC' ? (
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">
                      Điểm Đánh giá thường xuyên (ĐGTX — cách nhau bằng dấu cách, hỗ trợ 8,5 hoặc 8.5)
                    </span>
                    <input
                      type="text"
                      value={manualDgtxText}
                      onChange={(e) => setManualDgtxText(e.target.value)}
                      placeholder="VD: 8.5 9 10 8"
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm text-slate-900"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">Giữa kỳ (GK · hệ số 2)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualGk}
                        onChange={(e) => setManualGk(e.target.value)}
                        placeholder="VD: 8.5"
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm text-slate-900"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">Cuối kỳ (CK · hệ số 3)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualCk}
                        onChange={(e) => setManualCk(e.target.value)}
                        placeholder="VD: 9.0"
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm text-slate-900"
                      />
                    </label>
                  </div>

                  {/* Live Circular 22 TBM Preview */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">
                      TBM dự kiến theo Thông tư 22:
                    </span>
                    {manualLiveCalc?.tbmOfficial !== null && manualLiveCalc?.tbmOfficial !== undefined ? (
                      <span
                        className={`text-base font-mono tabular-nums ${getNumericScoreColorClass(
                          manualLiveCalc.tbmOfficial,
                          true,
                        )}`}
                      >
                        {manualLiveCalc.tbmOfficial.toFixed(1)} (Chính thức)
                      </span>
                    ) : manualLiveCalc?.tbmProvisional !== null &&
                      manualLiveCalc?.tbmProvisional !== undefined ? (
                      <span className="text-sm font-mono tabular-nums text-slate-700 font-bold">
                        ~{manualLiveCalc.tbmProvisional.toFixed(1)} (Tạm tính · thiếu CK)
                      </span>
                    ) : (
                      <span className="font-mono text-slate-400">—</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">ĐGTX</span>
                    <select
                      value={manualQualDgtx}
                      onChange={(e) => setManualQualDgtx(e.target.value as '' | 'Đ' | 'CĐ')}
                      className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-semibold"
                    >
                      <option value="">—</option>
                      <option value="Đ">Đ (Đạt)</option>
                      <option value="CĐ">CĐ (Chưa đạt)</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">Giữa kỳ</span>
                    <select
                      value={manualQualGk}
                      onChange={(e) => setManualQualGk(e.target.value as '' | 'Đ' | 'CĐ')}
                      className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-semibold"
                    >
                      <option value="">—</option>
                      <option value="Đ">Đ (Đạt)</option>
                      <option value="CĐ">CĐ (Chưa đạt)</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">Cuối kỳ / TBM</span>
                    <select
                      value={manualQualCk}
                      onChange={(e) => setManualQualCk(e.target.value as '' | 'Đ' | 'CĐ')}
                      className="w-full min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-semibold"
                    >
                      <option value="">—</option>
                      <option value="Đ">Đ (Đạt)</option>
                      <option value="CĐ">CĐ (Chưa đạt)</option>
                    </select>
                  </label>
                </div>
              )}

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Ghi chú thêm (không bắt buộc)</span>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="VD: Đã đối chiếu trên VnEdu ngày hôm nay"
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </label>

              {manualFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium ${
                    manualFeedback.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {manualFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={manualSaving}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0F2942] hover:bg-[#164370] disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{manualSaving ? 'Đang lưu...' : 'Lưu điểm vào học bạ'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Chụp / Tải ảnh bảng điểm trường (AI OCR Đối chiếu 2 cột Side-by-Side) */}
      {showOcrModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Nhập điểm bằng ảnh bảng điểm trường"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-[#0F2942] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">
                  Nhập bảng điểm từ ảnh chụp App Trường (Đối chiếu 2 cột)
                </h3>
                <p className="text-xs text-sky-200 mt-0.5">
                  Chụp hoặc tải ảnh màn hình VnEdu / SMAS · Kiểm tra lại từng ô trước khi lưu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOcrModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Đóng cửa sổ AI OCR"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5">
              <SchoolScoreOcrWorkspace
                fixedStudent={student}
                defaultAcademicYear={academicYear}
                defaultSemester={semesterView === 'HK2' ? 'HK2' : 'HK1'}
                viewerRole={viewerRole}
                onSaved={async () => {
                  await onRefresh?.();
                }}
                onNotify={(msg) =>
                  setStatusBanner({
                    tone: viewerRole === 'STAFF' ? 'success' : 'warning',
                    text: msg,
                  })
                }
                onClose={() => setShowOcrModal(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
