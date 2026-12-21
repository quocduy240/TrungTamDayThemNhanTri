import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ClipboardList,
  Clock,
  Download,
  Info,
  Minus,
  Printer,
} from 'lucide-react';
import type {
  SchoolScoreAuditLog,
  SchoolScoreRecord,
  SchoolSubjectCode,
  Student,
} from '../types';
import {
  NUMERIC_SUBJECT_SPECS,
  parseVnScore,
  QUALITATIVE_SUBJECT_SPECS,
  type SchoolSubjectSpec,
} from '../lib/schoolGradebookEngine';
import {
  calculateTermSubjectTbm,
  calculateYearSubjectTbm,
  parseVietnameseScore,
} from '../utils/gradeCalculator';
import {
  printGradebookReportCard,
  renderGradebookReportPng,
  triggerGradebookPngDownload,
  type GradebookReportExportPayload,
} from '../lib/gradebookReportPngExporter';

export interface StudentGradebookReportCardProps {
  student: Student;
  academicYear: string;
  onChangeAcademicYear: (year: string) => void;
  semesterView: 'HK1' | 'HK2' | 'CA_NAM';
  onChangeSemesterView: (view: 'HK1' | 'HK2' | 'CA_NAM') => void;
  studentSchoolScores: SchoolScoreRecord[];
  auditLogs?: SchoolScoreAuditLog[];
  academicRank?: string;
  gpaText?: string;
  onRequestRemedial?: () => void;
}

const REFERENCE_NUMERIC_ORDER: SchoolSubjectCode[] = [
  'TOAN',
  'VAN',
  'SU_DIA',
  'KHTN',
  'TIN',
  'ANH',
  'GDCD',
  'CONG_NGHE',
];

const REFERENCE_QUAL_ORDER: SchoolSubjectCode[] = [
  'GDTC',
  'NGHE_THUAT',
  'DIA_PHUONG',
  'TRAI_NGHIEM',
];

function formatCompactScore(num: number | null): string {
  if (num === null) return '';
  return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, '');
}

const StudentAvatarPortrait: React.FC<{ student: Student }> = ({ student }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (student.avatarUrl && !imgFailed) {
    return (
      <img
        src={student.avatarUrl}
        alt={student.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-14 h-14 rounded-full object-cover border-2 border-white bg-white shadow-xs shrink-0"
      />
    );
  }

  return (
    <div
      className="w-14 h-14 rounded-full bg-white border-2 border-white shadow-xs overflow-hidden shrink-0 flex items-center justify-center"
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <rect width="64" height="64" fill="#F0F9FF" />
        <ellipse cx="32" cy="60" rx="22" ry="17" fill="#64748B" />
        <polygon points="22,44 42,44 32,55" fill="#EF4444" />
        <rect x="27" y="38" width="10" height="8" rx="3" fill="#FCD5B5" />
        <ellipse cx="32" cy="27" rx="11.5" ry="13.5" fill="#FDE2CC" />
        <path
          d="M20 25 C20 13, 44 13, 44 25 C41 19, 36 18, 32 18 C27 18, 23 20, 20 25 Z"
          fill="#6B4423"
        />
        <circle cx="27.5" cy="27" r="3.6" fill="none" stroke="#334155" strokeWidth="1.5" />
        <circle cx="36.5" cy="27" r="3.6" fill="none" stroke="#334155" strokeWidth="1.5" />
        <line x1="31.1" y1="27" x2="32.9" y2="27" stroke="#334155" strokeWidth="1.5" />
        <circle cx="27.5" cy="27" r="1.1" fill="#1E293B" />
        <circle cx="36.5" cy="27" r="1.1" fill="#1E293B" />
        <path
          d="M28.5 33.5 Q32 36.2 35.5 33.5"
          fill="none"
          stroke="#C2410C"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

export const StudentGradebookReportCard: React.FC<StudentGradebookReportCardProps> = ({
  student,
  academicYear,
  onChangeAcademicYear,
  semesterView,
  onChangeSemesterView,
  studentSchoolScores,
  auditLogs = [],
  academicRank,
  gpaText,
  onRequestRemedial,
}) => {
  const [expandedConflictCode, setExpandedConflictCode] = useState<SchoolSubjectCode | null>(null);
  const [hoveredProvisionalCode, setHoveredProvisionalCode] = useState<SchoolSubjectCode | null>(null);
  const [exportStatus, setExportStatus] = useState<string>('');

  const classLabel = useMemo(
    () => student.schoolClass || student.centerClass.replace(/^Lớp\s+/i, '') || `Khối ${student.grade}`,
    [student.schoolClass, student.centerClass, student.grade],
  );

  const orderedNumericSpecs = useMemo<SchoolSubjectSpec[]>(() => {
    const map = new Map(NUMERIC_SUBJECT_SPECS.map((s) => [s.code, s]));
    return REFERENCE_NUMERIC_ORDER.map((c) => map.get(c)).filter(
      (s): s is SchoolSubjectSpec => Boolean(s),
    );
  }, []);

  const orderedQualSpecs = useMemo<SchoolSubjectSpec[]>(() => {
    const map = new Map(QUALITATIVE_SUBJECT_SPECS.map((s) => [s.code, s]));
    return REFERENCE_QUAL_ORDER.map((c) => map.get(c)).filter(
      (s): s is SchoolSubjectSpec => Boolean(s),
    );
  }, []);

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

  const fullYearRows = useMemo(() => {
    const numeric = orderedNumericSpecs.map((spec) => {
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

    const qualitative = orderedQualSpecs.map((spec) => {
      const hk1 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK1');
      const hk2 = studentSchoolScores.find((r) => r.subjectCode === spec.code && r.semester === 'HK2');
      const hk1Val = hk1?.tbmVal || hk1?.ckVal || hk1?.gkVal || null;
      const hk2Val = hk2?.tbmVal || hk2?.ckVal || hk2?.gkVal || null;
      const yearVal = hk2Val || hk1Val || null;
      const isPending =
        hk1?.verificationStatus === 'PENDING_VERIFY' || hk2?.verificationStatus === 'PENDING_VERIFY';
      return { spec, hk1Val, hk2Val, yearVal, isPending };
    });

    return { numeric, qualitative };
  }, [orderedNumericSpecs, orderedQualSpecs, studentSchoolScores]);

  const buildExportPayload = (): GradebookReportExportPayload => {
    const semesterLabel =
      semesterView === 'CA_NAM' ? 'Cả năm' : semesterView === 'HK2' ? 'Học kỳ 2' : 'Học kỳ 1';

    if (semesterView === 'CA_NAM') {
      return {
        studentName: student.fullName,
        studentCode: student.code,
        classLabel,
        schoolName: student.school || 'TP. Long Xuyên',
        centerClass: student.centerClass,
        academicYear,
        semesterLabel,
        academicRank,
        gpaText,
        numericRows: fullYearRows.numeric.map((r) => ({
          code: r.spec.code,
          displayName: r.spec.displayName,
          dgtx: [
            r.hk1Official !== null ? `HK1: ${formatCompactScore(r.hk1Official)}` : '',
            r.hk2Official !== null ? `HK2: ${formatCompactScore(r.hk2Official)}` : '',
          ].filter(Boolean),
          gk: formatCompactScore(r.hk1Official),
          ck: formatCompactScore(r.hk2Official),
          tbm: formatCompactScore(r.yearOfficial),
        })),
        qualitativeRows: fullYearRows.qualitative.map((r) => ({
          code: r.spec.code,
          displayName: r.spec.displayName,
          dgtx: [],
          gk: r.hk1Val || '',
          ck: r.hk2Val || '',
          tbm: r.yearVal || '',
        })),
      };
    }

    return {
      studentName: student.fullName,
      studentCode: student.code,
      classLabel,
      schoolName: student.school || 'TP. Long Xuyên',
      centerClass: student.centerClass,
      academicYear,
      semesterLabel,
      academicRank,
      gpaText,
      numericRows: orderedNumericSpecs.map((spec) => {
        const rec = scoresBySubject.get(spec.code);
        const calc = rec ? calculateTermSubjectTbm(rec.dgtx, rec.gkVal, rec.ckVal) : null;
        const officialTbm = calc?.tbmOfficial ?? parseVietnameseScore(rec?.tbmVal);
        return {
          code: spec.code,
          displayName: spec.displayName,
          dgtx: (rec?.dgtx || []).map((v) => {
            const n = parseVnScore(v);
            return n !== null ? formatCompactScore(n) : v;
          }),
          gk: formatCompactScore(parseVnScore(rec?.gkVal)),
          ck: formatCompactScore(parseVnScore(rec?.ckVal)),
          tbm: formatCompactScore(officialTbm),
        };
      }),
      qualitativeRows: orderedQualSpecs.map((spec) => {
        const rec = scoresBySubject.get(spec.code);
        return {
          code: spec.code,
          displayName: spec.displayName,
          dgtx: rec?.dgtx || [],
          gk: rec?.gkVal || '',
          ck: rec?.ckVal || '',
          tbm: rec?.tbmVal || '',
        };
      }),
    };
  };

  const handleDownloadPng = () => {
    try {
      const payload = buildExportPayload();
      const dataUrl = renderGradebookReportPng(payload);
      const safeCode = (student.code || 'HS').replace(/[^a-zA-Z0-9_-]/g, '');
      triggerGradebookPngDownload(dataUrl, `BaoCaoDiem_${safeCode}_${semesterView}_${academicYear}.png`);
      setExportStatus('Đã tải ảnh báo cáo điểm PNG chuẩn gửi Zalo.');
      setTimeout(() => setExportStatus(''), 3500);
    } catch {
      setExportStatus('Không thể tạo ảnh báo cáo lúc này, vui lòng thử lại.');
    }
  };

  const handlePrintSheet = () => {
    printGradebookReportCard(buildExportPayload());
  };

  const renderDgtxToken = (raw: string, idx: number) => {
    const num = parseVnScore(raw);
    const label = num !== null ? formatCompactScore(num) : raw;
    const isLow = num !== null && num < 5.0;
    return (
      <span
        key={idx}
        title={isLow ? `Điểm dưới trung bình (${label})` : `ĐGTX: ${label}`}
        className={`tabular-nums ${
          isLow ? 'text-red-600 font-semibold' : 'text-slate-800 font-medium'
        }`}
      >
        {label}
      </span>
    );
  };

  const renderBoldScore = (raw: string | null | undefined) => {
    const num = parseVnScore(raw);
    if (num === null) return null;
    const isLow = num < 5.0;
    const label = formatCompactScore(num);
    return (
      <span
        title={isLow ? `Điểm dưới trung bình (${label})` : label}
        className={`tabular-nums font-bold ${isLow ? 'text-red-600' : 'text-slate-900'}`}
      >
        {label}
      </span>
    );
  };

  const renderQualMark = (val: string | null | undefined, bold = false, key?: number) => {
    if (!val) return null;
    const isFail = val === 'CĐ';
    return (
      <span
        key={key}
        title={isFail ? 'Chưa đạt' : 'Đạt'}
        className={`${bold ? 'font-bold' : 'font-medium'} ${
          isFail ? 'text-red-600 font-bold' : 'text-slate-900'
        }`}
      >
        {val}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Reference-Matched Vibrant Blue Student Identity Banner */}
      <div className="bg-gradient-to-r from-[#0284EB] to-[#0074DF] text-white rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <StudentAvatarPortrait student={student} />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-sky-100 truncate">
                Học sinh lớp <span className="tabular-nums font-semibold text-white">{classLabel}</span> ({academicYear})
              </p>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate mt-0.5">
                {student.fullName}
              </h2>
              <p className="text-[11px] sm:text-xs text-sky-100/90 mt-0.5 truncate">
                {student.school || 'TP. Long Xuyên'} · {student.centerClass} · Mã HS:{' '}
                <span className="font-mono tabular-nums">{student.code}</span>
              </p>
            </div>
          </div>

          {/* Export & Print Controls (Real Working Handlers) */}
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0066CC] bg-white hover:bg-sky-50 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải ảnh báo cáo</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSheet}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In phiếu điểm</span>
            </button>
          </div>
        </div>
      </div>

      {exportStatus && (
        <p className="text-xs font-medium text-emerald-700 px-1">{exportStatus}</p>
      )}

      {/* 2. Two Clean Stacked Selectors Matching Reference Screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="relative">
          <select
            aria-label="Chọn lớp và năm học"
            value={academicYear}
            onChange={(e) => onChangeAcademicYear(e.target.value)}
            className="w-full appearance-none min-h-[46px] pl-4 pr-10 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl hover:border-slate-300 focus:outline-none focus:border-[#0284EB] transition-colors cursor-pointer tabular-nums"
          >
            <option value="2026-2027">
              {classLabel} (2026-2027)
            </option>
            <option value="2025-2026">
              {classLabel} (2025-2026)
            </option>
          </select>
          <ChevronDown
            className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>

        <div className="relative">
          <select
            aria-label="Chọn học kỳ"
            value={semesterView}
            onChange={(e) => onChangeSemesterView(e.target.value as 'HK1' | 'HK2' | 'CA_NAM')}
            className="w-full appearance-none min-h-[46px] pl-4 pr-10 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl hover:border-slate-300 focus:outline-none focus:border-[#0284EB] transition-colors cursor-pointer"
          >
            <option value="HK1">Học kỳ 1</option>
            <option value="HK2">Học kỳ 2</option>
            <option value="CA_NAM">Cả năm</option>
          </select>
          <ChevronDown
            className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* 3. Section 1: ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] sm:text-sm font-extrabold tracking-tight text-slate-900 uppercase">
            Đánh giá bằng nhận xét kết hợp điểm số
          </h3>
          <p className="text-xs text-slate-500">
            Điểm <span className="text-red-600 font-semibold">&lt; 5.0</span> hiển thị màu đỏ cần chú ý kèm bù
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {semesterView === 'CA_NAM' ? (
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FBF0EB] text-slate-900 border-b border-slate-200">
                  <th className="py-3 px-3.5 text-center font-bold border-r border-slate-200/80 min-w-[140px]">
                    Môn học
                  </th>
                  <th className="py-3 px-2.5 text-center font-bold border-r border-slate-200/80 w-20">
                    HK1
                  </th>
                  <th className="py-3 px-2.5 text-center font-bold border-r border-slate-200/80 w-20">
                    HK2
                  </th>
                  <th className="py-3 px-2.5 text-center font-bold border-r border-slate-200/80 w-24">
                    Cả năm
                  </th>
                  <th className="py-3 px-3 text-center font-bold w-24">Xu hướng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {fullYearRows.numeric.map((row) => {
                  const isBelow5 = row.yearOfficial !== null && row.yearOfficial < 5.0;
                  return (
                    <tr key={row.spec.code} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3.5 font-bold text-slate-900 border-r border-slate-200/80">
                        <div>{row.spec.displayName}</div>
                        {row.isPending && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                            <Clock className="w-3 h-3" /> Chờ đối chiếu
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-center border-r border-slate-200/80 tabular-nums">
                        {row.hk1Official !== null ? (
                          <span
                            className={`font-semibold ${
                              row.hk1Official < 5.0 ? 'text-red-600' : 'text-slate-800'
                            }`}
                          >
                            {formatCompactScore(row.hk1Official)}
                          </span>
                        ) : row.hk1Provisional !== null ? (
                          <span className="text-slate-400 text-xs" title="Điểm tạm tính HK1">
                            ~{formatCompactScore(row.hk1Provisional)}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-2.5 text-center border-r border-slate-200/80 tabular-nums">
                        {row.hk2Official !== null ? (
                          <span
                            className={`font-semibold ${
                              row.hk2Official < 5.0 ? 'text-red-600' : 'text-slate-800'
                            }`}
                          >
                            {formatCompactScore(row.hk2Official)}
                          </span>
                        ) : row.hk2Provisional !== null ? (
                          <span className="text-slate-400 text-xs" title="Điểm tạm tính HK2">
                            ~{formatCompactScore(row.hk2Provisional)}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-2.5 text-center border-r border-slate-200/80 tabular-nums">
                        {row.yearOfficial !== null ? (
                          <span
                            className={`font-bold ${isBelow5 ? 'text-red-600' : 'text-slate-900'}`}
                          >
                            {formatCompactScore(row.yearOfficial)}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums text-xs">
                        {row.delta === null ? null : row.delta > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700">
                            <ArrowUpRight className="w-3.5 h-3.5" />+{row.delta.toFixed(1)}
                          </span>
                        ) : row.delta < 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-bold text-red-600">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            {row.delta.toFixed(1)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 font-medium text-slate-500">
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
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FBF0EB] text-slate-900 border-b border-slate-200">
                  <th className="py-3 px-3.5 text-center font-bold border-r border-slate-200/80 w-[34%] min-w-[132px]">
                    Môn học
                  </th>
                  <th className="py-3 px-3 text-center font-bold border-r border-slate-200/80 w-[30%] min-w-[100px]">
                    ĐGTX
                  </th>
                  <th className="py-3 px-2 text-center font-bold border-r border-slate-200/80 w-[12%] min-w-[48px]">
                    GK
                  </th>
                  <th className="py-3 px-2 text-center font-bold border-r border-slate-200/80 w-[12%] min-w-[48px]">
                    CK
                  </th>
                  <th className="py-3 px-2 text-center font-bold w-[12%] min-w-[54px]">TBM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {orderedNumericSpecs.map((spec) => {
                  const rec = scoresBySubject.get(spec.code);
                  const isExpandedConflict = expandedConflictCode === spec.code;
                  const calc = rec ? calculateTermSubjectTbm(rec.dgtx, rec.gkVal, rec.ckVal) : null;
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
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3.5 font-bold text-slate-900 border-r border-slate-200/80">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5">
                              <span className="leading-snug">{spec.displayName}</span>
                              {rec?.hasConflict && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedConflictCode(isExpandedConflict ? null : spec.code)
                                  }
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer shrink-0"
                                  title="Bấm xem đối chiếu sai lệch điểm"
                                  aria-label={`Xem sai lệch môn ${spec.displayName}`}
                                >
                                  <Info className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            {rec?.verificationStatus === 'PENDING_VERIFY' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                                <Clock className="w-3 h-3" /> Chờ đối chiếu
                              </span>
                            )}
                            {hasLowScore && onRequestRemedial && (
                              <button
                                type="button"
                                onClick={onRequestRemedial}
                                className="text-left text-[11px] font-medium text-red-600 hover:underline mt-0.5 cursor-pointer"
                              >
                                Cần kèm bù →
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/80">
                          {rec && rec.dgtx.length > 0 ? (
                            <div className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
                              {rec.dgtx.map((val, idx) => renderDgtxToken(val, idx))}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-2 text-center border-r border-slate-200/80">
                          {renderBoldScore(rec?.gkVal)}
                        </td>
                        <td className="py-3 px-2 text-center border-r border-slate-200/80">
                          {renderBoldScore(rec?.ckVal)}
                        </td>
                        <td className="py-3 px-2 text-center">
                          {officialTbmNum !== null ? (
                            <span
                              className={`tabular-nums font-bold ${
                                officialTbmNum < 5.0 ? 'text-red-600' : 'text-slate-900'
                              }`}
                            >
                              {formatCompactScore(officialTbmNum)}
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
                              className="tabular-nums text-xs text-slate-400 hover:text-slate-800 cursor-pointer"
                              title={`TBM tạm tính (chưa có điểm CK): ${formatCompactScore(provisionalTbmNum)}`}
                            >
                              {hoveredProvisionalCode === spec.code
                                ? `~${formatCompactScore(provisionalTbmNum)}`
                                : ''}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                      {isExpandedConflict && rec?.hasConflict && (
                        <tr className="bg-amber-50/70">
                          <td colSpan={5} className="px-4 py-2.5 text-xs text-amber-950 space-y-1">
                            <p className="font-bold">
                              Điểm vừa cập nhật từ ảnh bảng điểm trường (đang chờ GV đối soát):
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

      {/* 4. Blue Clipboard Divider + Section 2: ĐÁNH GIÁ BẰNG NHẬN XÉT */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center gap-2 text-[#0B69C7]">
          <ClipboardList className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="text-sm sm:text-[15px] font-extrabold tracking-tight uppercase">
            Bảng điểm
          </span>
        </div>

        <h3 className="text-[13px] sm:text-sm font-extrabold tracking-tight text-slate-900 uppercase">
          Đánh giá bằng nhận xét
        </h3>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {semesterView === 'CA_NAM' ? (
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FBF0EB] text-slate-900 border-b border-slate-200">
                  <th className="py-3 px-3.5 text-center font-bold border-r border-slate-200/80 min-w-[160px]">
                    Môn học
                  </th>
                  <th className="py-3 px-3 text-center font-bold border-r border-slate-200/80 w-24">
                    HK1
                  </th>
                  <th className="py-3 px-3 text-center font-bold border-r border-slate-200/80 w-24">
                    HK2
                  </th>
                  <th className="py-3 px-3 text-center font-bold w-24">Cả năm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {fullYearRows.qualitative.map((row) => (
                  <tr key={row.spec.code} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3.5 font-bold text-slate-900 border-r border-slate-200/80">
                      <div>{row.spec.displayName}</div>
                      {row.isPending && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                          <Clock className="w-3 h-3" /> Chờ đối chiếu
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center border-r border-slate-200/80">
                      {renderQualMark(row.hk1Val, true)}
                    </td>
                    <td className="py-3 px-3 text-center border-r border-slate-200/80">
                      {renderQualMark(row.hk2Val, true)}
                    </td>
                    <td className="py-3 px-3 text-center">{renderQualMark(row.yearVal, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FBF0EB] text-slate-900 border-b border-slate-200">
                  <th className="py-3 px-3.5 text-center font-bold border-r border-slate-200/80 w-[34%] min-w-[148px]">
                    Môn học
                  </th>
                  <th className="py-3 px-3 text-center font-bold border-r border-slate-200/80 w-[30%] min-w-[96px]">
                    ĐGTX
                  </th>
                  <th className="py-3 px-2 text-center font-bold border-r border-slate-200/80 w-[12%] min-w-[48px]">
                    GK
                  </th>
                  <th className="py-3 px-2 text-center font-bold border-r border-slate-200/80 w-[12%] min-w-[48px]">
                    CK
                  </th>
                  <th className="py-3 px-2 text-center font-bold w-[12%] min-w-[54px]">TBM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {orderedQualSpecs.map((spec) => {
                  const rec = scoresBySubject.get(spec.code);
                  return (
                    <tr key={spec.code} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3.5 font-bold text-slate-900 border-r border-slate-200/80">
                        <div className="leading-snug">{spec.displayName}</div>
                        {rec?.verificationStatus === 'PENDING_VERIFY' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mt-0.5">
                            <Clock className="w-3 h-3" /> Chờ đối chiếu
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center border-r border-slate-200/80">
                        {rec && rec.dgtx.length > 0 ? (
                          <div className="inline-flex flex-wrap items-center justify-center gap-x-2">
                            {rec.dgtx.map((v, i) => renderQualMark(v, false, i))}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-2 text-center border-r border-slate-200/80">
                        {renderQualMark(rec?.gkVal, true)}
                      </td>
                      <td className="py-3 px-2 text-center border-r border-slate-200/80">
                        {renderQualMark(rec?.ckVal, true)}
                      </td>
                      <td className="py-3 px-2 text-center">
                        {renderQualMark(rec?.tbmVal, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
