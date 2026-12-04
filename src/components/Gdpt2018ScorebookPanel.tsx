import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ScoreRecord, Student } from '../types';
import { apiRequest, isApiConflictError, type WorkspacePayload } from '../lib/api';
import { neutralizeSpreadsheetCell } from '../lib/securityGuards';
import {
  buildBatchUpsertItemsForRow,
  buildEnrollmentConfigUpsertItem,
  buildStudentFullTranscript,
  calculateSemesterSummary,
  CURRENT_ACADEMIC_YEAR,
  extractStudentSubjectSemesterRow,
  getEnrolledCurriculumForStudent,
  getGradeCurriculum,
  getStudentEnrollmentConfig,
  isGdptEligibleStudent,
  normalizeGdptGradeLevel,
  SUBJECTS_23,
  validateThptElectiveSelection,
  type GdptBatchUpsertItem,
  type GdptGradeLevel,
  type GdptPassStatus,
  type GdptSemesterInputRow,
} from '../lib/gdpt2018ScoreEngine';

interface Gdpt2018BackendScorebookPanelProps {
  workspace: WorkspacePayload;
  selectedStudentId: string;
  onSelectStudentId: (studentId: string) => void;
  onRefresh: () => Promise<void>;
}

export const Gdpt2018BackendScorebookPanel: React.FC<Gdpt2018BackendScorebookPanelProps> = ({
  workspace,
  selectedStudentId,
  onSelectStudentId,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'BULK_CLASS' | 'SINGLE_STUDENT' | 'TRANSCRIPT_CURRICULUM'>(
    'BULK_CLASS',
  );
  const [academicYear, setAcademicYear] = useState<string>(CURRENT_ACADEMIC_YEAR);
  const [semester, setSemester] = useState<1 | 2>(1);

  const allGrades: GdptGradeLevel[] = [6, 7, 8, 9, 10, 11, 12];
  const gdptEligibleStudents = useMemo(
    () => workspace.students.filter((st) => isGdptEligibleStudent(st)),
    [workspace.students],
  );

  const selectedStudent = useMemo(
    () =>
      gdptEligibleStudents.find((s) => s.id === selectedStudentId) ||
      gdptEligibleStudents[0] ||
      null,
    [gdptEligibleStudents, selectedStudentId],
  );

  const [selectedGrade, setSelectedGrade] = useState<GdptGradeLevel>(() =>
    selectedStudent ? normalizeGdptGradeLevel(selectedStudent.grade, selectedStudent.centerClass) : 6,
  );
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');

  const gradeCurriculum = useMemo(() => getGradeCurriculum(selectedGrade), [selectedGrade]);
  const [selectedSubjectCode, setSelectedSubjectCode] = useState<string>('TOAN');

  useEffect(() => {
    if (!gradeCurriculum.some((c) => c.subjectCode === selectedSubjectCode)) {
      setSelectedSubjectCode(gradeCurriculum[0]?.subjectCode || 'TOAN');
    }
  }, [gradeCurriculum, selectedSubjectCode]);

  const activeCurriculumItem = useMemo(
    () =>
      gradeCurriculum.find((c) => c.subjectCode === selectedSubjectCode) ||
      gradeCurriculum[0],
    [gradeCurriculum, selectedSubjectCode],
  );

  const classOptionsForGrade = useMemo(() => {
    const classes = new Set<string>();
    for (const st of gdptEligibleStudents) {
      const g = normalizeGdptGradeLevel(st.grade, st.centerClass);
      if (g === selectedGrade && st.centerClass) {
        classes.add(st.centerClass);
      }
    }
    return Array.from(classes).sort();
  }, [gdptEligibleStudents, selectedGrade]);

  const studentsInBulkScope = useMemo(() => {
    return gdptEligibleStudents.filter((st) => {
      const g = normalizeGdptGradeLevel(st.grade, st.centerClass);
      if (g !== selectedGrade) return false;
      if (selectedClassFilter !== 'ALL' && st.centerClass !== selectedClassFilter) return false;
      return true;
    });
  }, [gdptEligibleStudents, selectedGrade, selectedClassFilter]);

  const [bulkDrafts, setBulkDrafts] = useState<Record<string, GdptSemesterInputRow>>({});
  const [savingBulk, setSavingBulk] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; conflict?: boolean } | null>(null);

  useEffect(() => {
    if (!activeCurriculumItem) return;
    const nextDrafts: Record<string, GdptSemesterInputRow> = {};
    for (const st of studentsInBulkScope) {
      nextDrafts[st.id] = extractStudentSubjectSemesterRow(
        st,
        activeCurriculumItem.subjectCode,
        semester,
        workspace.scores,
        academicYear,
      );
    }
    setBulkDrafts(nextDrafts);
  }, [studentsInBulkScope, activeCurriculumItem, semester, workspace.scores, academicYear]);

  const [singleDrafts, setSingleDrafts] = useState<Record<string, GdptSemesterInputRow>>({});
  const [electiveDraft, setElectiveDraft] = useState<string[]>([]);
  const [studyTopicDraft, setStudyTopicDraft] = useState<string[]>([]);
  const [optionalDraft, setOptionalDraft] = useState<string[]>([]);
  const [exemptedDraft, setExemptedDraft] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedStudent) return;
    const cfg = getStudentEnrollmentConfig(selectedStudent, workspace.scores, academicYear);
    setElectiveDraft(cfg.electiveCodes);
    setStudyTopicDraft(cfg.studyTopicCodes);
    setOptionalDraft(cfg.optionalCodes);
    setExemptedDraft(cfg.exemptedCodes);

    const enrolled = getEnrolledCurriculumForStudent(selectedStudent, workspace.scores, academicYear);
    const next: Record<string, GdptSemesterInputRow> = {};
    for (const item of enrolled) {
      next[item.subjectCode] = extractStudentSubjectSemesterRow(
        selectedStudent,
        item.subjectCode,
        semester,
        workspace.scores,
        academicYear,
      );
    }
    setSingleDrafts(next);
  }, [selectedStudent, semester, workspace.scores, academicYear]);

  async function submitBatchItems(items: GdptBatchUpsertItem[], successText: string) {
    setSavingBulk(true);
    setNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (typeof workspace.stateVersion === 'number' && workspace.stateVersion >= 1) {
        headers['X-Expected-Version'] = String(workspace.stateVersion);
      }
      await apiRequest('/api/v1/gdpt/score-entries/batch', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          rows: items,
          academicYear,
          expectedVersion: workspace.stateVersion,
        }),
      });
      await onRefresh();
      setNotice({ ok: true, text: successText });
    } catch (err: unknown) {
      const conflict = isApiConflictError(err);
      setNotice({
        ok: false,
        conflict,
        text: err instanceof Error ? err.message : 'Không thể lưu bảng điểm GDPT 2018.',
      });
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleSaveBulkClassSubject() {
    if (!activeCurriculumItem || studentsInBulkScope.length === 0) return;
    const allItems: GdptBatchUpsertItem[] = [];
    for (const st of studentsInBulkScope) {
      const row = bulkDrafts[st.id];
      if (!row) continue;
      allItems.push(...buildBatchUpsertItemsForRow(st, row, academicYear));
    }
    await submitBatchItems(
      allItems,
      `Đã lưu bảng điểm hàng loạt môn ${activeCurriculumItem.subjectName} (HK${semester} · Khối ${selectedGrade}) cho ${studentsInBulkScope.length} học sinh lên Cloudflare D1.`,
    );
  }

  async function handleSaveSingleStudentEnrollmentAndScores() {
    if (!selectedStudent) return;
    const gradeLevel = normalizeGdptGradeLevel(selectedStudent.grade, selectedStudent.centerClass);
    if (gradeLevel >= 10) {
      const check = validateThptElectiveSelection(gradeLevel, electiveDraft, studyTopicDraft);
      if (!check.valid) {
        setNotice({ ok: false, text: check.errors.join(' ') });
        return;
      }
    }

    const cfgItem = buildEnrollmentConfigUpsertItem(selectedStudent, {
      studentId: selectedStudent.id,
      academicYear,
      gradeLevel,
      electiveCodes: electiveDraft,
      studyTopicCodes: studyTopicDraft,
      optionalCodes: optionalDraft,
      exemptedCodes: exemptedDraft,
    });

    const allItems: GdptBatchUpsertItem[] = [cfgItem];
    for (const code of Object.keys(singleDrafts)) {
      const row = singleDrafts[code];
      if (!row) continue;
      allItems.push(
        ...buildBatchUpsertItemsForRow(
          selectedStudent,
          {
            ...row,
            hasStudyTopic: gradeLevel >= 10 && studyTopicDraft.includes(code),
            isExempted: exemptedDraft.includes(code),
          },
          academicYear,
        ),
      );
    }

    await submitBatchItems(
      allItems,
      `Đã lưu Tổ hợp môn học & Bảng điểm HK${semester} của học sinh ${selectedStudent.fullName} (${selectedStudent.centerClass}) lên Cloudflare D1.`,
    );
  }

  function updateBulkScoreCell(
    studentId: string,
    field: 'TX' | 'CD' | 'GK' | 'CK' | 'COMMENT',
    value: string,
    txIdx = 0,
  ) {
    setBulkDrafts((prev) => {
      const current = prev[studentId];
      if (!current) return prev;
      const copy: GdptSemesterInputRow = {
        ...current,
        txScores: [...current.txScores],
        txPass: [...current.txPass],
      };
      if (field === 'COMMENT') {
        copy.teacherComment = value;
      } else if (copy.evaluationType === 'SCORE') {
        const parsed =
          value.trim() === ''
            ? null
            : Math.max(0, Math.min(10, Math.round(Number(value) * 10) / 10));
        const safeNum = parsed !== null && Number.isFinite(parsed) ? parsed : null;
        if (field === 'TX') copy.txScores[txIdx] = safeNum;
        if (field === 'CD') copy.chuyenDeScore = safeNum;
        if (field === 'GK') copy.gkScore = safeNum;
        if (field === 'CK') copy.ckScore = safeNum;
      } else {
        const passVal: GdptPassStatus | null =
          value === 'DAT' ? 'DAT' : value === 'CHUA_DAT' ? 'CHUA_DAT' : null;
        if (field === 'TX') copy.txPass[txIdx] = passVal;
        if (field === 'CD') copy.chuyenDePass = passVal;
        if (field === 'GK') copy.gkPass = passVal;
        if (field === 'CK') copy.ckPass = passVal;
      }
      return { ...prev, [studentId]: copy };
    });
  }

  function updateSingleStudentCell(
    subjectCode: string,
    field: 'TX' | 'CD' | 'GK' | 'CK' | 'COMMENT',
    value: string,
    txIdx = 0,
  ) {
    setSingleDrafts((prev) => {
      const current = prev[subjectCode];
      if (!current) return prev;
      const copy: GdptSemesterInputRow = {
        ...current,
        txScores: [...current.txScores],
        txPass: [...current.txPass],
      };
      if (field === 'COMMENT') {
        copy.teacherComment = value;
      } else if (copy.evaluationType === 'SCORE') {
        const parsed =
          value.trim() === ''
            ? null
            : Math.max(0, Math.min(10, Math.round(Number(value) * 10) / 10));
        const safeNum = parsed !== null && Number.isFinite(parsed) ? parsed : null;
        if (field === 'TX') copy.txScores[txIdx] = safeNum;
        if (field === 'CD') copy.chuyenDeScore = safeNum;
        if (field === 'GK') copy.gkScore = safeNum;
        if (field === 'CK') copy.ckScore = safeNum;
      } else {
        const passVal: GdptPassStatus | null =
          value === 'DAT' ? 'DAT' : value === 'CHUA_DAT' ? 'CHUA_DAT' : null;
        if (field === 'TX') copy.txPass[txIdx] = passVal;
        if (field === 'CD') copy.chuyenDePass = passVal;
        if (field === 'GK') copy.gkPass = passVal;
        if (field === 'CK') copy.ckPass = passVal;
      }
      return { ...prev, [subjectCode]: copy };
    });
  }

  function handleSetAllPassForBulkSubject() {
    if (!activeCurriculumItem || activeCurriculumItem.evaluationType !== 'PASS_FAIL') return;
    setBulkDrafts((prev) => {
      const next = { ...prev };
      for (const st of studentsInBulkScope) {
        const row = next[st.id];
        if (!row) continue;
        next[st.id] = {
          ...row,
          txPass: [
            'DAT',
            'DAT',
            row.requiredTxCount >= 3 ? 'DAT' : null,
            row.requiredTxCount >= 4 ? 'DAT' : null,
          ],
          chuyenDePass: row.hasStudyTopic ? 'DAT' : null,
          gkPass: 'DAT',
          ckPass: 'DAT',
          teacherComment: row.teacherComment || 'Hoàn thành tốt nội dung môn học.',
        };
      }
      return next;
    });
  }

  const selectedStudentTranscript = useMemo(() => {
    if (!selectedStudent) return null;
    return buildStudentFullTranscript(selectedStudent, workspace.scores, academicYear);
  }, [selectedStudent, workspace.scores, academicYear]);

  const selectedStudentGrade = selectedStudent
    ? normalizeGdptGradeLevel(selectedStudent.grade, selectedStudent.centerClass)
    : 6;

  async function handleExportBulkExcel() {
    if (!activeCurriculumItem || studentsInBulkScope.length === 0) return;
    try {
      const XLSX = await import('xlsx');
      const isScore = activeCurriculumItem.evaluationType === 'SCORE';
      const rows = studentsInBulkScope.map((st, idx) => {
        const row = bulkDrafts[st.id];
        const summary = row ? calculateSemesterSummary(row) : null;
        const base: Record<string, string | number> = {
          STT: idx + 1,
          'Mã HS': neutralizeSpreadsheetCell(st.code),
          'Họ và tên': neutralizeSpreadsheetCell(st.fullName),
          'Lớp TT': neutralizeSpreadsheetCell(st.centerClass),
        };
        if (isScore) {
          for (let i = 0; i < activeCurriculumItem.requiredTxCount; i++) {
            const val = row?.txScores[i];
            base[`ĐĐGtx ${i + 1}`] = typeof val === 'number' ? val : '';
          }
          if (selectedGrade >= 10 && row?.hasStudyTopic) {
            base['Chuyên đề HT'] = typeof row?.chuyenDeScore === 'number' ? row.chuyenDeScore : '';
          }
          base['ĐĐGgk (HS2)'] = typeof row?.gkScore === 'number' ? row.gkScore : '';
          base['ĐĐGck (HS3)'] = typeof row?.ckScore === 'number' ? row.ckScore : '';
          base[`ĐTBmhk${semester}`] =
            typeof summary?.avgScore === 'number' ? summary.avgScore : '';
        } else {
          for (let i = 0; i < activeCurriculumItem.requiredTxCount; i++) {
            const val = row?.txPass[i];
            base[`ĐĐGtx ${i + 1}`] = val === 'DAT' ? 'Đạt' : val === 'CHUA_DAT' ? 'Chưa đạt' : '';
          }
          base['ĐĐGgk'] =
            row?.gkPass === 'DAT' ? 'Đạt' : row?.gkPass === 'CHUA_DAT' ? 'Chưa đạt' : '';
          base['ĐĐGck'] =
            row?.ckPass === 'DAT' ? 'Đạt' : row?.ckPass === 'CHUA_DAT' ? 'Chưa đạt' : '';
          base[`KQ HK${semester}`] =
            summary?.passStatus === 'DAT'
              ? 'Đạt'
              : summary?.passStatus === 'CHUA_DAT'
                ? 'Chưa đạt'
                : '';
        }
        base['Nhận xét giáo viên'] = neutralizeSpreadsheetCell(row?.teacherComment || '');
        return base;
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 15 },
        { wch: 26 },
        { wch: 12 },
        { wch: 11 },
        { wch: 11 },
        { wch: 11 },
        { wch: 11 },
        { wch: 13 },
        { wch: 13 },
        { wch: 13 },
        { wch: 30 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `K${selectedGrade}_${activeCurriculumItem.subjectCode}_HK${semester}`);
      const safeFile = `SoDiem_TT22_K${selectedGrade}_${activeCurriculumItem.subjectCode}_HK${semester}_${academicYear}.xlsx`;
      XLSX.writeFile(wb, safeFile);
      setNotice({
        ok: true,
        text: `Đã xuất file Excel chuẩn Thông tư 22: ${safeFile} (${rows.length} học sinh).`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể xuất file Excel bảng điểm.',
      });
    }
  }

  return (
    <div className="bg-white border-2 border-blue-900/15 rounded-2xl p-5 shadow-sm space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-950 mb-1.5">
            <GraduationCap className="w-3.5 h-3.5 text-blue-900" />
            <span>CHUẨN GDPT 2018 · THÔNG TƯ 32/2018, 13/2022 &amp; THÔNG TƯ 22/2021/TT-BGDĐT</span>
          </div>
          <h2 className="text-lg font-extrabold text-slate-950">
            Hệ thống Quản lý 23 Môn học &amp; Sổ điểm Điện tử Khối 6 – 12 (THCS &amp; THPT)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Tự động phân bổ số cột ĐĐGtx (2 / 3 / 4 cột theo số tiết 35–140 tiết/năm), tách biệt môn Tính điểm (0.0–10.0) &amp; môn Nhận xét (Đạt/Chưa đạt), hỗ trợ 4 môn lựa chọn + 3 chuyên đề THPT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('BULK_CLASS')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'BULK_CLASS'
                ? 'bg-blue-900 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>1. Nhập điểm Hàng loạt (Theo Lớp &amp; Môn)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SINGLE_STUDENT')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'SINGLE_STUDENT'
                ? 'bg-blue-900 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>2. Nhập theo Học sinh &amp; Tổ hợp THPT</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('TRANSCRIPT_CURRICULUM')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'TRANSCRIPT_CURRICULUM'
                ? 'bg-blue-900 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>3. Học bạ Tổng hợp &amp; Khung 23 Môn</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            notice.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notice.conflict && (
              <button
                type="button"
                onClick={async () => {
                  await onRefresh();
                  setNotice({
                    ok: true,
                    text: 'Đã tải dữ liệu sổ điểm phiên bản mới nhất. Thầy cô có thể kiểm tra và lưu lại.',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900 text-white hover:bg-red-800 text-[11px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tải dữ liệu mới nhất</span>
              </button>
            )}
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {subTab === 'BULK_CLASS' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Năm học
              </label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-950"
              >
                <option value="2025-2026">Năm học 2025-2026</option>
                <option value="2026-2027">Năm học 2026-2027</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Khối lớp (THCS 6–9 / THPT 10–12)
              </label>
              <select
                value={selectedGrade}
                onChange={(e) => {
                  setSelectedGrade(Number(e.target.value) as GdptGradeLevel);
                  setSelectedClassFilter('ALL');
                }}
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-950"
              >
                {allGrades.map((g) => (
                  <option key={g} value={g}>
                    Khối {g} ({g <= 9 ? 'Cấp THCS - 12 môn bắt buộc' : 'Cấp THPT - 8 bắt buộc + 4 tự chọn'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Lớp học tại Trung tâm
              </label>
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-950"
              >
                <option value="ALL">
                  Tất cả lớp Khối {selectedGrade} ({studentsInBulkScope.length} HS)
                </option>
                {classOptionsForGrade.map((cls) => (
                  <option key={cls} value={cls}>
                    Lớp {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Môn học theo Khối {selectedGrade} ({gradeCurriculum.length} môn)
              </label>
              <select
                value={selectedSubjectCode}
                onChange={(e) => setSelectedSubjectCode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-blue-900/40 rounded-lg bg-white text-blue-950"
              >
                {gradeCurriculum.map((item) => (
                  <option key={item.subjectCode} value={item.subjectCode}>
                    [{item.subjectCode}] {item.subjectName} (
                    {item.evaluationType === 'SCORE' ? 'Tính điểm' : 'Đạt/Chưa đạt'} ·{' '}
                    {item.requiredTxCount} ĐĐGtx)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Học kì nhập điểm
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSemester(1)}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                    semester === 1
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Học kì I (HK1)
                </button>
                <button
                  type="button"
                  onClick={() => setSemester(2)}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                    semester === 2
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Học kì II (HK2)
                </button>
              </div>
            </div>
          </div>

          {activeCurriculumItem && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-blue-950 text-sm">
                  Môn: {activeCurriculumItem.subjectName} ({activeCurriculumItem.subjectCode})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                    activeCurriculumItem.requirementType === 'MANDATORY'
                      ? 'bg-blue-900 text-white'
                      : activeCurriculumItem.requirementType === 'ELECTIVE_GROUP'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {activeCurriculumItem.requirementType === 'MANDATORY'
                    ? 'Môn Bắt buộc (MANDATORY)'
                    : activeCurriculumItem.requirementType === 'ELECTIVE_GROUP'
                      ? 'Nhóm Lựa chọn THPT 4/9 môn (ELECTIVE_GROUP)'
                      : 'Môn Tự chọn (OPTIONAL)'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-blue-200 font-semibold text-slate-800">
                  Thời lượng: <strong>{activeCurriculumItem.periodsPerYear} tiết/năm</strong> →{' '}
                  <strong>{activeCurriculumItem.requiredTxCount} cột ĐĐGtx / học kì</strong>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-bold ${
                    activeCurriculumItem.evaluationType === 'SCORE'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-purple-100 text-purple-900 border border-purple-300'
                  }`}
                >
                  {activeCurriculumItem.evaluationType === 'SCORE'
                    ? 'Đánh giá bằng Điểm số (0.0 – 10.0) + Nhận xét'
                    : 'Đánh giá bằng Nhận xét (Đạt / Chưa đạt — Không nhập số)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeCurriculumItem.evaluationType === 'PASS_FAIL' && (
                  <button
                    type="button"
                    onClick={handleSetAllPassForBulkSubject}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-900 text-white hover:bg-purple-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Đặt nhanh Tất cả Đạt (Đ)</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={studentsInBulkScope.length === 0}
                  onClick={() => void handleExportBulkExcel()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-white text-blue-950 border border-blue-300 hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Xuất Excel TT22</span>
                </button>
                <button
                  type="button"
                  disabled={savingBulk || studentsInBulkScope.length === 0}
                  onClick={handleSaveBulkClassSubject}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {savingBulk
                      ? 'Đang lưu lên Cloudflare D1...'
                      : `Lưu Bảng điểm Lớp (${studentsInBulkScope.length} HS)`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {studentsInBulkScope.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs text-slate-600">
              Hiện chưa có học sinh nào thuộc <strong>Khối {selectedGrade}</strong> trong danh sách. Hãy chọn Khối lớp khác hoặc thêm học sinh ở tab Học sinh &amp; Điểm danh.
            </div>
          ) : (
            <>
              {/* Smartphone Stacked Card Grading View (< 768px) */}
              <div className="md:hidden space-y-3">
                {studentsInBulkScope.map((st, rowIdx) => {
                  const row = bulkDrafts[st.id];
                  if (!row || !activeCurriculumItem) return null;
                  const summary = calculateSemesterSummary(row);

                  return (
                    <div
                      key={`mob-${st.id}`}
                      className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-slate-500">
                            <span>#{rowIdx + 1}</span>
                            <span>·</span>
                            <span className="font-semibold text-blue-900">{st.centerClass}</span>
                            <span>·</span>
                            <span className="truncate">{st.code}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-950 mt-0.5 truncate">
                            {st.fullName}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-[10px] font-semibold uppercase text-slate-500">
                            ĐTB HK{semester}
                          </span>
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            <span
                              className={`font-mono-num text-base font-extrabold ${
                                summary.avgScore === null
                                  ? 'text-slate-400'
                                  : summary.avgScore >= 8
                                    ? 'text-emerald-700'
                                    : summary.avgScore >= 5
                                      ? 'text-blue-900'
                                      : 'text-red-700'
                              }`}
                            >
                              {summary.avgScore !== null ? summary.avgScore.toFixed(1) : '—'}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                summary.passStatus === 'DAT'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : summary.passStatus === 'CHUA_DAT'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {summary.passStatus === 'DAT'
                                ? 'Đạt (Đ)'
                                : summary.passStatus === 'CHUA_DAT'
                                  ? 'Chưa đạt'
                                  : '—'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: activeCurriculumItem.requiredTxCount }).map(
                          (_, txIdx) => (
                            <label key={txIdx} className="block">
                              <span className="block text-[10px] font-bold text-blue-950 mb-1">
                                ĐĐGtx {txIdx + 1} (HS1)
                              </span>
                              {activeCurriculumItem.evaluationType === 'SCORE' ? (
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="0.1"
                                  min={0}
                                  max={10}
                                  placeholder="—"
                                  value={row.txScores[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateBulkScoreCell(st.id, 'TX', e.target.value, txIdx)
                                  }
                                  className="w-full min-h-[42px] px-2.5 text-center font-mono-num font-bold text-sm text-slate-950 border border-slate-300 rounded-lg focus:border-blue-900 focus:outline-none"
                                />
                              ) : (
                                <select
                                  value={row.txPass[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateBulkScoreCell(st.id, 'TX', e.target.value, txIdx)
                                  }
                                  className="w-full min-h-[42px] px-2 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                                >
                                  <option value="">--</option>
                                  <option value="DAT">Đạt (Đ)</option>
                                  <option value="CHUA_DAT">Chưa đạt</option>
                                </select>
                              )}
                            </label>
                          ),
                        )}

                        {selectedGrade >= 10 && row.hasStudyTopic && (
                          <label className="block">
                            <span className="block text-[10px] font-bold text-amber-900 mb-1">
                              Chuyên đề (HS1)
                            </span>
                            {activeCurriculumItem.evaluationType === 'SCORE' ? (
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.1"
                                min={0}
                                max={10}
                                placeholder="CĐ"
                                value={row.chuyenDeScore ?? ''}
                                onChange={(e) => updateBulkScoreCell(st.id, 'CD', e.target.value)}
                                className="w-full min-h-[42px] px-2.5 text-center font-mono-num font-bold text-sm text-amber-950 border border-amber-300 rounded-lg bg-amber-50/40"
                              />
                            ) : (
                              <select
                                value={row.chuyenDePass ?? ''}
                                onChange={(e) => updateBulkScoreCell(st.id, 'CD', e.target.value)}
                                className="w-full min-h-[42px] px-2 text-xs font-bold border border-amber-300 rounded-lg bg-white"
                              >
                                <option value="">--</option>
                                <option value="DAT">Đạt (Đ)</option>
                                <option value="CHUA_DAT">Chưa đạt</option>
                              </select>
                            )}
                          </label>
                        )}

                        <label className="block">
                          <span className="block text-[10px] font-bold text-indigo-900 mb-1">
                            Giữa kì (HS2)
                          </span>
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="GK"
                              value={row.gkScore ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'GK', e.target.value)}
                              className="w-full min-h-[42px] px-2.5 text-center font-mono-num font-bold text-sm text-indigo-950 border border-indigo-300 rounded-lg bg-indigo-50/30"
                            />
                          ) : (
                            <select
                              value={row.gkPass ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'GK', e.target.value)}
                              className="w-full min-h-[42px] px-2 text-xs font-bold border border-indigo-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt (Đ)</option>
                              <option value="CHUA_DAT">Chưa đạt</option>
                            </select>
                          )}
                        </label>

                        <label className="block">
                          <span className="block text-[10px] font-bold text-emerald-900 mb-1">
                            Cuối kì (HS3)
                          </span>
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="CK"
                              value={row.ckScore ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'CK', e.target.value)}
                              className="w-full min-h-[42px] px-2.5 text-center font-mono-num font-bold text-sm text-emerald-950 border border-emerald-300 rounded-lg bg-emerald-50/30"
                            />
                          ) : (
                            <select
                              value={row.ckPass ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'CK', e.target.value)}
                              className="w-full min-h-[42px] px-2 text-xs font-bold border border-emerald-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt (Đ)</option>
                              <option value="CHUA_DAT">Chưa đạt</option>
                            </select>
                          )}
                        </label>
                      </div>

                      <input
                        type="text"
                        placeholder="Nhận xét năng lực, phẩm chất..."
                        value={row.teacherComment}
                        onChange={(e) => updateBulkScoreCell(st.id, 'COMMENT', e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Tablet & Desktop High-Density Spreadsheet Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto scroll-touch border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">#</th>
                      <th className="py-2.5 px-3 font-bold">Mã HS</th>
                      <th className="py-2.5 px-3 font-bold min-w-[160px]">Họ và tên Học sinh</th>
                      <th className="py-2.5 px-2 font-bold text-center">Lớp</th>
                    {Array.from({ length: activeCurriculumItem?.requiredTxCount || 3 }).map(
                      (_, idx) => (
                        <th
                          key={idx}
                          className="py-2.5 px-2 font-bold text-center bg-blue-50/60 text-blue-950"
                        >
                          ĐĐGtx {idx + 1}
                          <div className="text-[10px] font-normal text-slate-500">Hệ số 1</div>
                        </th>
                      ),
                    )}
                    {selectedGrade >= 10 && (
                      <th className="py-2.5 px-2 font-bold text-center bg-amber-50/70 text-amber-950">
                        Chuyên đề
                        <div className="text-[10px] font-normal text-amber-800">CĐ · HS 1</div>
                      </th>
                    )}
                    <th className="py-2.5 px-2 font-bold text-center bg-indigo-50/60 text-indigo-950">
                      Giữa kì (GK)
                      <div className="text-[10px] font-normal text-indigo-700">Hệ số 2</div>
                    </th>
                    <th className="py-2.5 px-2 font-bold text-center bg-emerald-50/60 text-emerald-950">
                      Cuối kì (CK)
                      <div className="text-[10px] font-normal text-emerald-700">Hệ số 3</div>
                    </th>
                    <th className="py-2.5 px-3 font-extrabold text-center bg-slate-200/70 text-slate-950">
                      ĐTB HK{semester}
                      <div className="text-[10px] font-normal text-slate-600">TT 22/2021</div>
                    </th>
                    <th className="py-2.5 px-3 font-bold min-w-[180px]">
                      Nhận xét của Giáo viên
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {studentsInBulkScope.map((st, rowIdx) => {
                    const row = bulkDrafts[st.id];
                    if (!row || !activeCurriculumItem) return null;
                    const summary = calculateSemesterSummary(row);

                    return (
                      <tr key={st.id} className="hover:bg-slate-50/80">
                        <td className="py-2 px-3 font-mono-num text-slate-500">{rowIdx + 1}</td>
                        <td className="py-2 px-3 font-mono-num font-semibold text-slate-700 whitespace-nowrap">
                          {st.code}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-950">{st.fullName}</td>
                        <td className="py-2 px-2 text-center font-semibold text-blue-900">
                          {st.centerClass}
                        </td>

                        {Array.from({ length: activeCurriculumItem.requiredTxCount }).map(
                          (_, txIdx) => (
                            <td key={txIdx} className="py-1.5 px-1.5 text-center">
                              {activeCurriculumItem.evaluationType === 'SCORE' ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  max={10}
                                  placeholder="—"
                                  value={row.txScores[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateBulkScoreCell(st.id, 'TX', e.target.value, txIdx)
                                  }
                                  className="w-16 px-2 py-1.5 text-center font-mono-num font-bold text-slate-950 border border-slate-300 rounded-lg focus:border-blue-900 focus:outline-none"
                                />
                              ) : (
                                <select
                                  value={row.txPass[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateBulkScoreCell(st.id, 'TX', e.target.value, txIdx)
                                  }
                                  className="w-24 px-1.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                                >
                                  <option value="">--</option>
                                  <option value="DAT">Đạt (Đ)</option>
                                  <option value="CHUA_DAT">Chưa đạt</option>
                                </select>
                              )}
                            </td>
                          ),
                        )}

                        {selectedGrade >= 10 && (
                          <td className="py-1.5 px-1.5 text-center bg-amber-50/20">
                            {!row.hasStudyTopic ? (
                              <span className="text-[11px] text-slate-400">Không ĐK</span>
                            ) : activeCurriculumItem.evaluationType === 'SCORE' ? (
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={10}
                                placeholder="CĐ"
                                value={row.chuyenDeScore ?? ''}
                                onChange={(e) => updateBulkScoreCell(st.id, 'CD', e.target.value)}
                                className="w-16 px-2 py-1.5 text-center font-mono-num font-bold text-amber-950 border border-amber-300 rounded-lg bg-amber-50/40"
                              />
                            ) : (
                              <select
                                value={row.chuyenDePass ?? ''}
                                onChange={(e) => updateBulkScoreCell(st.id, 'CD', e.target.value)}
                                className="w-24 px-1.5 py-1.5 text-xs font-bold border border-amber-300 rounded-lg bg-white"
                              >
                                <option value="">--</option>
                                <option value="DAT">Đạt (Đ)</option>
                                <option value="CHUA_DAT">Chưa đạt</option>
                              </select>
                            )}
                          </td>
                        )}

                        <td className="py-1.5 px-1.5 text-center">
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="GK"
                              value={row.gkScore ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'GK', e.target.value)}
                              className="w-16 px-2 py-1.5 text-center font-mono-num font-bold text-indigo-950 border border-indigo-300 rounded-lg bg-indigo-50/30"
                            />
                          ) : (
                            <select
                              value={row.gkPass ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'GK', e.target.value)}
                              className="w-24 px-1.5 py-1.5 text-xs font-bold border border-indigo-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt (Đ)</option>
                              <option value="CHUA_DAT">Chưa đạt</option>
                            </select>
                          )}
                        </td>

                        <td className="py-1.5 px-1.5 text-center">
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="CK"
                              value={row.ckScore ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'CK', e.target.value)}
                              className="w-16 px-2 py-1.5 text-center font-mono-num font-bold text-emerald-950 border border-emerald-300 rounded-lg bg-emerald-50/30"
                            />
                          ) : (
                            <select
                              value={row.ckPass ?? ''}
                              onChange={(e) => updateBulkScoreCell(st.id, 'CK', e.target.value)}
                              className="w-24 px-1.5 py-1.5 text-xs font-bold border border-emerald-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt (Đ)</option>
                              <option value="CHUA_DAT">Chưa đạt</option>
                            </select>
                          )}
                        </td>

                        <td className="py-2 px-3 text-center font-mono-num bg-slate-50">
                          {activeCurriculumItem.evaluationType === 'SCORE' ? (
                            summary.avgScore !== null ? (
                              <div className="inline-flex flex-col items-center">
                                <span
                                  className={`text-sm font-extrabold ${
                                    summary.avgScore >= 8
                                      ? 'text-emerald-700'
                                      : summary.avgScore >= 5
                                        ? 'text-blue-900'
                                        : 'text-red-700'
                                  }`}
                                >
                                  {summary.avgScore.toFixed(1)}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  {summary.isComplete ? 'Đủ cột' : 'Tạm tính'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )
                          ) : summary.passStatus ? (
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                summary.passStatus === 'DAT'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {summary.passStatus === 'DAT' ? 'Đạt (Đ)' : 'Chưa đạt'}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            placeholder="Nhận xét năng lực, phẩm chất..."
                            value={row.teacherComment}
                            onChange={(e) =>
                              updateBulkScoreCell(st.id, 'COMMENT', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      )}

      {subTab === 'SINGLE_STUDENT' && selectedStudent && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Chọn Học sinh
                </label>
                <select
                  value={selectedStudent.id}
                  onChange={(e) => onSelectStudentId(e.target.value)}
                  className="px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-950"
                >
                  {gdptEligibleStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.code} · Lớp {st.centerClass} · Khối{' '}
                      {normalizeGdptGradeLevel(st.grade, st.centerClass)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Học kì
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSemester(1)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      semester === 1
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Học kì I (HK1)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSemester(2)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      semester === 2
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Học kì II (HK2)
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={savingBulk}
              onClick={handleSaveSingleStudentEnrollmentAndScores}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-50 cursor-pointer shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingBulk
                  ? 'Đang lưu...'
                  : `Lưu Tổ hợp Môn & Bảng điểm HK${semester} của ${selectedStudent.fullName}`}
              </span>
            </button>
          </div>

          {selectedStudentGrade >= 10 && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-amber-950 uppercase">
                    Cấu hình Tổ hợp Môn học THPT (Khối {selectedStudentGrade} · Thông tư 13/2022/TT-BGDĐT)
                  </h3>
                  <p className="text-[11px] text-amber-900">
                    Ngoài 8 môn bắt buộc (Toán, Ngữ văn, Ngoại ngữ 1, Lịch sử, GDQPAN, HĐTN, GDTC, GDĐP), học sinh THPT bắt buộc chọn đúng <strong>4 môn lựa chọn</strong> và tối đa <strong>3 cụm chuyên đề học tập</strong>.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                    electiveDraft.length === 4
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-red-100 text-red-800 border border-red-300'
                  }`}
                >
                  Đã chọn {electiveDraft.length}/4 môn lựa chọn · {studyTopicDraft.length}/3 chuyên đề
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-2">
                {getGradeCurriculum(selectedStudentGrade)
                  .filter((c) => c.requirementType === 'ELECTIVE_GROUP')
                  .map((item) => {
                    const checked = electiveDraft.includes(item.subjectCode);
                    return (
                      <label
                        key={item.subjectCode}
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'bg-white border-blue-900 font-bold text-blue-950 shadow-xs'
                            : 'bg-white/60 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...electiveDraft, item.subjectCode]
                                : electiveDraft.filter((c) => c !== item.subjectCode);
                              setElectiveDraft(next);
                              if (e.target.checked && !singleDrafts[item.subjectCode]) {
                                setSingleDrafts((prev) => ({
                                  ...prev,
                                  [item.subjectCode]: extractStudentSubjectSemesterRow(
                                    selectedStudent,
                                    item.subjectCode,
                                    semester,
                                    workspace.scores,
                                    academicYear,
                                  ),
                                }));
                              }
                            }}
                          />
                          <span>
                            {item.subjectName} ({item.subjectCode})
                          </span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {item.evaluationType === 'SCORE' ? 'Tính điểm' : 'Nhận xét'}
                        </span>
                      </label>
                    );
                  })}
              </div>

              <div className="pt-2 border-t border-amber-200/80">
                <p className="text-[11px] font-bold text-amber-950 mb-1.5">
                  Đánh dấu các môn có học Cụm chuyên đề học tập (Tối đa 3 môn · thêm 1 cột ĐĐGchuyên_đề hệ số 1):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {getGradeCurriculum(selectedStudentGrade)
                    .filter(
                      (c) =>
                        c.requirementType === 'MANDATORY' ||
                        electiveDraft.includes(c.subjectCode),
                    )
                    .map((item) => {
                      const active = studyTopicDraft.includes(item.subjectCode);
                      return (
                        <button
                          key={item.subjectCode}
                          type="button"
                          onClick={() => {
                            setStudyTopicDraft((prev) =>
                              prev.includes(item.subjectCode)
                                ? prev.filter((c) => c !== item.subjectCode)
                                : prev.length < 3
                                  ? [...prev, item.subjectCode]
                                  : prev,
                            );
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-amber-900 text-white border-amber-900'
                              : 'bg-white text-slate-700 border-amber-300'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}Chuyên đề {item.subjectName}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Mã môn</th>
                  <th className="py-2.5 px-3 font-bold min-w-[170px]">Môn học (Khối {selectedStudentGrade})</th>
                  <th className="py-2.5 px-2 font-bold text-center">Số tiết / ĐĐGtx</th>
                  <th className="py-2.5 px-2 font-bold text-center bg-blue-50/60">TX 1</th>
                  <th className="py-2.5 px-2 font-bold text-center bg-blue-50/60">TX 2</th>
                  <th className="py-2.5 px-2 font-bold text-center bg-blue-50/60">TX 3</th>
                  <th className="py-2.5 px-2 font-bold text-center bg-blue-50/60">TX 4</th>
                  {selectedStudentGrade >= 10 && (
                    <th className="py-2.5 px-2 font-bold text-center bg-amber-50/70">CĐ (HS1)</th>
                  )}
                  <th className="py-2.5 px-2 font-bold text-center bg-indigo-50/60">GK (HS2)</th>
                  <th className="py-2.5 px-2 font-bold text-center bg-emerald-50/60">CK (HS3)</th>
                  <th className="py-2.5 px-3 font-extrabold text-center bg-slate-200/70">
                    ĐTB HK{semester}
                  </th>
                  <th className="py-2.5 px-3 font-bold min-w-[160px]">Nhận xét bộ môn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {getGradeCurriculum(selectedStudentGrade)
                  .filter(
                    (c) =>
                      c.requirementType === 'MANDATORY' ||
                      (selectedStudentGrade >= 10 && electiveDraft.includes(c.subjectCode)) ||
                      optionalDraft.includes(c.subjectCode),
                  )
                  .map((item) => {
                    const row =
                      singleDrafts[item.subjectCode] ||
                      extractStudentSubjectSemesterRow(
                        selectedStudent,
                        item.subjectCode,
                        semester,
                        workspace.scores,
                        academicYear,
                      );
                    const hasTopic =
                      selectedStudentGrade >= 10 && studyTopicDraft.includes(item.subjectCode);
                    const summary = calculateSemesterSummary({ ...row, hasStudyTopic: hasTopic });

                    return (
                      <tr key={item.subjectCode} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono-num font-bold text-slate-600">
                          {item.subjectCode}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-950">{item.subjectName}</div>
                          <div className="text-[10px] text-slate-500">
                            {item.requirementType === 'MANDATORY' ? 'Bắt buộc' : 'Lựa chọn THPT'} ·{' '}
                            {item.evaluationType === 'SCORE' ? 'Tính điểm' : 'Đạt/Chưa đạt'}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-mono-num text-[11px] text-slate-600">
                          {item.periodsPerYear}t · <strong>{item.requiredTxCount} TX</strong>
                        </td>

                        {[0, 1, 2, 3].map((txIdx) => {
                          const enabled = txIdx < item.requiredTxCount;
                          if (!enabled) {
                            return (
                              <td
                                key={txIdx}
                                className="py-1.5 px-1.5 text-center bg-slate-50 text-slate-300"
                              >
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={txIdx} className="py-1.5 px-1.5 text-center">
                              {item.evaluationType === 'SCORE' ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  max={10}
                                  placeholder="—"
                                  value={row.txScores[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateSingleStudentCell(
                                      item.subjectCode,
                                      'TX',
                                      e.target.value,
                                      txIdx,
                                    )
                                  }
                                  className="w-14 px-1.5 py-1 text-center font-mono-num font-bold border border-slate-300 rounded-lg"
                                />
                              ) : (
                                <select
                                  value={row.txPass[txIdx] ?? ''}
                                  onChange={(e) =>
                                    updateSingleStudentCell(
                                      item.subjectCode,
                                      'TX',
                                      e.target.value,
                                      txIdx,
                                    )
                                  }
                                  className="w-20 px-1 py-1 text-[11px] font-bold border border-slate-300 rounded-lg bg-white"
                                >
                                  <option value="">--</option>
                                  <option value="DAT">Đạt</option>
                                  <option value="CHUA_DAT">CĐ</option>
                                </select>
                              )}
                            </td>
                          );
                        })}

                        {selectedStudentGrade >= 10 && (
                          <td className="py-1.5 px-1.5 text-center bg-amber-50/20">
                            {!hasTopic ? (
                              <span className="text-slate-300">—</span>
                            ) : item.evaluationType === 'SCORE' ? (
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={10}
                                placeholder="CĐ"
                                value={row.chuyenDeScore ?? ''}
                                onChange={(e) =>
                                  updateSingleStudentCell(item.subjectCode, 'CD', e.target.value)
                                }
                                className="w-14 px-1.5 py-1 text-center font-mono-num font-bold border border-amber-300 rounded-lg"
                              />
                            ) : (
                              <select
                                value={row.chuyenDePass ?? ''}
                                onChange={(e) =>
                                  updateSingleStudentCell(item.subjectCode, 'CD', e.target.value)
                                }
                                className="w-20 px-1 py-1 text-[11px] font-bold border border-amber-300 rounded-lg bg-white"
                              >
                                <option value="">--</option>
                                <option value="DAT">Đạt</option>
                                <option value="CHUA_DAT">CĐ</option>
                              </select>
                            )}
                          </td>
                        )}

                        <td className="py-1.5 px-1.5 text-center">
                          {item.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="GK"
                              value={row.gkScore ?? ''}
                              onChange={(e) =>
                                updateSingleStudentCell(item.subjectCode, 'GK', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 text-center font-mono-num font-bold border border-indigo-300 rounded-lg"
                            />
                          ) : (
                            <select
                              value={row.gkPass ?? ''}
                              onChange={(e) =>
                                updateSingleStudentCell(item.subjectCode, 'GK', e.target.value)
                              }
                              className="w-20 px-1 py-1 text-[11px] font-bold border border-indigo-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt</option>
                              <option value="CHUA_DAT">CĐ</option>
                            </select>
                          )}
                        </td>

                        <td className="py-1.5 px-1.5 text-center">
                          {item.evaluationType === 'SCORE' ? (
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={10}
                              placeholder="CK"
                              value={row.ckScore ?? ''}
                              onChange={(e) =>
                                updateSingleStudentCell(item.subjectCode, 'CK', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 text-center font-mono-num font-bold border border-emerald-300 rounded-lg"
                            />
                          ) : (
                            <select
                              value={row.ckPass ?? ''}
                              onChange={(e) =>
                                updateSingleStudentCell(item.subjectCode, 'CK', e.target.value)
                              }
                              className="w-20 px-1 py-1 text-[11px] font-bold border border-emerald-300 rounded-lg bg-white"
                            >
                              <option value="">--</option>
                              <option value="DAT">Đạt</option>
                              <option value="CHUA_DAT">CĐ</option>
                            </select>
                          )}
                        </td>

                        <td className="py-2 px-3 text-center font-mono-num font-extrabold bg-slate-50">
                          {item.evaluationType === 'SCORE' ? (
                            summary.avgScore !== null ? (
                              <span className="text-blue-950">{summary.avgScore.toFixed(1)}</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )
                          ) : summary.passStatus ? (
                            <span
                              className={
                                summary.passStatus === 'DAT'
                                  ? 'text-emerald-700'
                                  : 'text-red-700'
                              }
                            >
                              {summary.passStatus === 'DAT' ? 'Đạt' : 'Chưa đạt'}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            placeholder="Nhận xét..."
                            value={row.teacherComment}
                            onChange={(e) =>
                              updateSingleStudentCell(item.subjectCode, 'COMMENT', e.target.value)
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg"
                          />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'TRANSCRIPT_CURRICULUM' && (
        <div className="space-y-6">
          {selectedStudent && selectedStudentTranscript && (
            <GdptStudentTranscriptCard
              transcript={selectedStudentTranscript}
              students={gdptEligibleStudents}
              onSelectStudentId={onSelectStudentId}
              allowStudentSwitcher={true}
            />
          )}

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Danh mục 23 Môn học Chuẩn GDPT 2018 &amp; Ma trận Số cột ĐĐGtx (Khối 6 – 12)
                </h3>
                <p className="text-xs text-slate-600">
                  35 tiết/năm → 2 ĐĐGtx/HK · Trên 35 đến 70 tiết/năm → 3 ĐĐGtx/HK · Trên 70 tiết/năm → 4 ĐĐGtx/HK (Điều 6, Thông tư 22/2021/TT-BGDĐT)
                </p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 font-bold">#</th>
                    <th className="py-2 px-3 font-bold">Mã môn (`code`)</th>
                    <th className="py-2 px-3 font-bold">Tên môn học chuẩn</th>
                    <th className="py-2 px-3 font-bold">Cơ chế đánh giá (`evaluation_type`)</th>
                    <th className="py-2 px-3 font-bold">Ghi chú nghiệp vụ (Khối 6–12)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {SUBJECTS_23.map((s) => (
                    <tr key={s.code} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono-num text-slate-500">{s.id}</td>
                      <td className="py-2 px-3 font-mono-num font-bold text-blue-950">{s.code}</td>
                      <td className="py-2 px-3 font-bold text-slate-950">{s.name}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            s.evaluationType === 'SCORE'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-purple-100 text-purple-900'
                          }`}
                        >
                          {s.evaluationType} (
                          {s.evaluationType === 'SCORE'
                            ? 'Điểm số 0.0–10.0'
                            : 'Nhận xét Đạt/Chưa đạt'}
                          )
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{s.businessNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const GdptStudentTranscriptCard: React.FC<{
  transcript: ReturnType<typeof buildStudentFullTranscript>;
  students?: Student[];
  onSelectStudentId?: (id: string) => void;
  allowStudentSwitcher?: boolean;
  compactHeader?: boolean;
}> = ({
  transcript,
  students,
  onSelectStudentId,
  allowStudentSwitcher = false,
  compactHeader = false,
}) => {
  const { student, gradeLevel, academicYear, subjects, overallStats } = transcript;
  const [semesterTab, setSemesterTab] = useState<'FULL_YEAR' | 'HK1' | 'HK2'>('FULL_YEAR');
  const [showFormula, setShowFormula] = useState(false);

  const formatTxList = (
    sub: (typeof subjects)[number],
    row: GdptSemesterInputRow,
  ): string => {
    if (sub.evaluationType === 'SCORE') {
      const vals = row.txScores
        .slice(0, sub.requiredTxCount)
        .map((v) => (typeof v === 'number' ? v.toFixed(1) : '–'));
      if (sub.hasStudyTopic && typeof row.chuyenDeScore === 'number') {
        vals.push(`CĐ ${row.chuyenDeScore.toFixed(1)}`);
      }
      return vals.join(' · ');
    }
    return row.txPass
      .slice(0, sub.requiredTxCount)
      .map((v) => (v === 'DAT' ? 'Đ' : v === 'CHUA_DAT' ? 'CĐ' : '–'))
      .join(' · ');
  };

  const formatGkCk = (
    sub: (typeof subjects)[number],
    row: GdptSemesterInputRow,
  ): string => {
    if (sub.evaluationType === 'SCORE') {
      const gk = typeof row.gkScore === 'number' ? row.gkScore.toFixed(1) : '–';
      const ck = typeof row.ckScore === 'number' ? row.ckScore.toFixed(1) : '–';
      return `${gk} / ${ck}`;
    }
    const gk = row.gkPass === 'DAT' ? 'Đ' : row.gkPass === 'CHUA_DAT' ? 'CĐ' : '–';
    const ck = row.ckPass === 'DAT' ? 'Đ' : row.ckPass === 'CHUA_DAT' ? 'CĐ' : '–';
    return `${gk} / ${ck}`;
  };

  const formatMetricCell = (
    sub: (typeof subjects)[number],
    avgScore: number | null,
    passStatus: GdptPassStatus | null,
  ): string => {
    if (sub.evaluationType === 'SCORE') {
      return typeof avgScore === 'number' ? avgScore.toFixed(1) : '—';
    }
    if (passStatus === 'DAT') return 'Đạt';
    if (passStatus === 'CHUA_DAT') return 'Chưa đạt';
    return '—';
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden space-y-4 p-4 sm:p-5">
      {/* Header identity strip */}
      {!compactHeader && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h3 className="text-base font-bold text-slate-950 tracking-tight">
                {student.fullName}
              </h3>
              <span className="font-mono-num text-xs font-semibold text-blue-900">
                {student.code}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Khối {gradeLevel} · {student.centerClass} · {student.school || 'THCS/THPT Long Xuyên'} · Năm học{' '}
              <span className="font-mono-num font-medium text-slate-800">{academicYear}</span>
            </p>
          </div>

          {allowStudentSwitcher && students && students.length > 1 && onSelectStudentId && (
            <select
              value={student.id}
              onChange={(e) => onSelectStudentId(e.target.value)}
              className="min-h-[40px] px-3 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-950 focus:outline-none focus:border-blue-900"
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} ({st.code} · {st.centerClass})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* 4-Column Academic Summary Strip (Single Elevation, Tabular Numerals) */}
      {!compactHeader && (
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-slate-50/70 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
          <div className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-slate-500">Học lực Cả năm</p>
            <p className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{overallStats.academicPerformanceFullYear || 'Đang cập nhật'}</span>
            </p>
          </div>
          <div className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-slate-500">ĐTB Học kỳ 1</p>
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-lg font-extrabold text-slate-950">
                {overallStats.hk1AvgAllScoreSubjects?.toFixed(1) ?? '—'}
              </span>
              <span className="text-xs font-medium text-slate-600">
                {overallStats.academicPerformanceHK1}
              </span>
            </div>
          </div>
          <div className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-slate-500">ĐTB Học kỳ 2</p>
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-lg font-extrabold text-slate-950">
                {overallStats.hk2AvgAllScoreSubjects?.toFixed(1) ?? '—'}
              </span>
              <span className="text-xs font-medium text-slate-600">
                {overallStats.academicPerformanceHK2}
              </span>
            </div>
          </div>
          <div className="p-3.5 space-y-1 bg-blue-50/50">
            <p className="text-[11px] font-semibold text-blue-900">ĐTB Cả năm</p>
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-lg font-extrabold text-blue-950">
                {overallStats.fullYearAvgAllScoreSubjects?.toFixed(1) ?? '—'}
              </span>
              <span className="text-xs font-medium text-blue-900">
                ({subjects.length} môn)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Semester Tab Bar + Expandable TT22 Formula Disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-lg">
          {(
            [
              { id: 'FULL_YEAR', label: 'Tổng kết Cả năm' },
              { id: 'HK1', label: 'Chi tiết HK1' },
              { id: 'HK2', label: 'Chi tiết HK2' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSemesterTab(tab.id)}
              className={`min-h-[36px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                semesterTab === tab.id
                  ? 'bg-white text-blue-950 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowFormula((v) => !v)}
          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-medium text-slate-600 hover:text-blue-900 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Công thức TT22/2021</span>
          {showFormula ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showFormula && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
          <strong className="text-slate-900">Thông tư 22/2021/TT-BGDĐT:</strong>{' '}
          <span className="font-mono-num">
            ĐTBmhk = (∑ĐĐGtx + ĐĐG_cđ + 2×ĐĐGgk + 3×ĐĐGck) / (N_tx + N_cđ + 5)
          </span>{' '}
          ·{' '}
          <span className="font-mono-num">ĐTBmcn = (ĐTBmhk1 + 2×ĐTBmhk2) / 3</span>.
        </div>
      )}

      {/* Desktop Clean 5-Column Score Table */}
      <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            {semesterTab === 'FULL_YEAR' ? (
              <tr>
                <th className="py-2.5 px-3.5 font-semibold">Môn học</th>
                <th className="py-2.5 px-3 font-semibold text-right w-24">ĐTB HK1</th>
                <th className="py-2.5 px-3 font-semibold text-right w-24">ĐTB HK2</th>
                <th className="py-2.5 px-3.5 font-bold text-right w-28 text-blue-950 bg-blue-50/40">
                  Cả năm
                </th>
                <th className="py-2.5 px-3.5 font-semibold">Nhận xét chuyên môn</th>
              </tr>
            ) : (
              <tr>
                <th className="py-2.5 px-3.5 font-semibold">Môn học</th>
                <th className="py-2.5 px-3 font-semibold text-center">
                  ĐĐGtx ({semesterTab === 'HK1' ? 'HK1' : 'HK2'})
                </th>
                <th className="py-2.5 px-3 font-semibold text-center w-28">Giữa kì / Cuối kì</th>
                <th className="py-2.5 px-3.5 font-bold text-right w-28 text-blue-950 bg-blue-50/40">
                  ĐTB {semesterTab === 'HK1' ? 'HK1' : 'HK2'}
                </th>
                <th className="py-2.5 px-3.5 font-semibold">Nhận xét</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-200">
            {subjects.map((sub) => {
              const activeSem = semesterTab === 'HK1' ? sub.hk1 : sub.hk2;
              return (
                <tr key={sub.subjectCode} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3.5">
                    <div className="font-semibold text-slate-950">{sub.subjectName}</div>
                    <div className="text-[11px] text-slate-500">
                      {sub.requirementType === 'MANDATORY' ? 'Bắt buộc' : 'Lựa chọn'} ·{' '}
                      <span className="font-mono-num">{sub.requiredTxCount}</span> cột TX
                      {sub.hasStudyTopic ? ' · Chuyên đề' : ''}
                    </div>
                  </td>

                  {semesterTab === 'FULL_YEAR' ? (
                    <>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-800">
                        {formatMetricCell(sub, sub.hk1.avgScore, sub.hk1.passStatus)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-800">
                        {formatMetricCell(sub, sub.hk2.avgScore, sub.hk2.passStatus)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num font-extrabold text-blue-950 bg-blue-50/30">
                        {formatMetricCell(sub, sub.fullYear.avgScore, sub.fullYear.passStatus)}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600 leading-relaxed">
                        {sub.fullYear.teacherComment || 'Thực hiện đầy đủ nhiệm vụ học tập.'}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-2.5 px-3 text-center font-mono-num text-slate-700">
                        {formatTxList(sub, activeSem.row)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono-num font-medium text-slate-800">
                        {formatGkCk(sub, activeSem.row)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num font-extrabold text-blue-950 bg-blue-50/30">
                        {formatMetricCell(sub, activeSem.avgScore, activeSem.passStatus)}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600 leading-relaxed">
                        {sub.fullYear.teacherComment || 'Thực hiện đầy đủ nhiệm vụ học tập.'}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Dedicated Mobile Stacked Subject Cards (Zero horizontal table overflow) */}
      <div className="md:hidden space-y-2.5">
        {subjects.map((sub) => {
          const activeSem = semesterTab === 'HK1' ? sub.hk1 : sub.hk2;
          const headlineVal =
            semesterTab === 'FULL_YEAR'
              ? formatMetricCell(sub, sub.fullYear.avgScore, sub.fullYear.passStatus)
              : formatMetricCell(sub, activeSem.avgScore, activeSem.passStatus);
          return (
            <div
              key={sub.subjectCode}
              className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-950">{sub.subjectName}</p>
                  <p className="text-[11px] text-slate-500">
                    {sub.requirementType === 'MANDATORY' ? 'Bắt buộc' : 'Lựa chọn'} ·{' '}
                    {sub.requiredTxCount} cột TX
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] font-medium text-slate-500">
                    {semesterTab === 'FULL_YEAR'
                      ? 'Cả năm'
                      : semesterTab === 'HK1'
                        ? 'ĐTB HK1'
                        : 'ĐTB HK2'}
                  </p>
                  <p className="font-mono-num text-base font-extrabold text-blue-950">
                    {headlineVal}
                  </p>
                </div>
              </div>

              {semesterTab === 'FULL_YEAR' ? (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500">HK1:</span>{' '}
                    <strong className="font-mono-num text-slate-900">
                      {formatMetricCell(sub, sub.hk1.avgScore, sub.hk1.passStatus)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">HK2:</span>{' '}
                    <strong className="font-mono-num text-slate-900">
                      {formatMetricCell(sub, sub.hk2.avgScore, sub.hk2.passStatus)}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-200 text-xs space-y-1 text-slate-700">
                  <p>
                    <span className="text-slate-500">ĐĐGtx:</span>{' '}
                    <span className="font-mono-num font-medium">
                      {formatTxList(sub, activeSem.row)}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Giữa kì / Cuối kì:</span>{' '}
                    <span className="font-mono-num font-medium">
                      {formatGkCk(sub, activeSem.row)}
                    </span>
                  </p>
                </div>
              )}

              {sub.fullYear.teacherComment && (
                <p className="text-xs text-slate-600 pt-1">{sub.fullYear.teacherComment}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const Gdpt2018FrontendTranscriptLookup: React.FC<{
  workspaceStudents?: Student[];
  workspaceScores?: ScoreRecord[];
  layoutVariant?: 'HORIZONTAL_BAR' | 'SPLIT_TWO_COL';
}> = ({ workspaceStudents = [], workspaceScores, layoutVariant = 'HORIZONTAL_BAR' }) => {
  const [query, setQuery] = useState('');
  const [verifySecret, setVerifySecret] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [fetchedStudents, setFetchedStudents] = useState<Student[]>([]);
  const [fetchedScores, setFetchedScores] = useState<ScoreRecord[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [showOtherLookupInSplit, setShowOtherLookupInSplit] = useState(false);
  const [showLookupHelp, setShowLookupHelp] = useState(false);

  const hasAuthenticatedScores = Array.isArray(workspaceScores);
  const availableStudents =
    fetchedStudents.length > 0 ? fetchedStudents : workspaceStudents;
  const availableScores =
    fetchedStudents.length > 0 ? fetchedScores : workspaceScores || [];

  useEffect(() => {
    if (availableStudents.length > 0 && !availableStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(availableStudents[0].id);
    }
  }, [availableStudents, selectedStudentId]);

  const activeStudent = useMemo(
    () =>
      availableStudents.find((s) => s.id === selectedStudentId) ||
      availableStudents[0] ||
      null,
    [availableStudents, selectedStudentId],
  );

  const isEligibleForGdpt = useMemo(
    () => Boolean(activeStudent && isGdptEligibleStudent(activeStudent)),
    [activeStudent],
  );

  const transcript = useMemo(() => {
    if (!activeStudent || !isEligibleForGdpt) return null;
    return buildStudentFullTranscript(activeStudent, availableScores, CURRENT_ACADEMIC_YEAR);
  }, [activeStudent, availableScores, isEligibleForGdpt]);

  async function handlePublicSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    const secret = verifySecret.trim();
    if (!q) return;
    setSearching(true);
    setLookupError('');
    try {
      // 1. Check in already-authenticated scoped workspaceStudents ONLY when workspaceScores was provided
      const qLower = q.toLowerCase();
      const localMatches = workspaceStudents.filter(
        (s) =>
          s.code.toLowerCase().includes(qLower) ||
          s.fullName.toLowerCase().includes(qLower) ||
          (s.parentPhone && s.parentPhone.includes(q)),
      );
      if (localMatches.length > 0 && hasAuthenticatedScores) {
        setFetchedStudents(localMatches);
        setFetchedScores(workspaceScores || []);
        setSelectedStudentId(localMatches[0].id);
        return;
      }

      // 2. Secure 2FA public transcript lookup (requires exact Student Code + 4 last phone digits or family PIN)
      const data = await apiRequest<{
        student?: Student;
        scores?: ScoreRecord[];
      }>('/api/v1/public/transcript-lookup', {
        method: 'POST',
        body: JSON.stringify({
          studentCode: q,
          verifySecret: secret,
        }),
      });

      if (!data.student) {
        throw new Error('Không tìm thấy hồ sơ học sinh khớp với Mã số học sinh đã nhập.');
      }
      setFetchedStudents([data.student]);
      setFetchedScores(data.scores || []);
      setSelectedStudentId(data.student.id);
    } catch (err: unknown) {
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Không tìm thấy hồ sơ học sinh hoặc mã xác thực (4 số cuối SĐT Phụ huynh / Mã PIN) chưa đúng.',
      );
    } finally {
      setSearching(false);
    }
  }

  // Variant 2: Split Two-Column Layout (Compact Parent / Student Portal)
  if (layoutVariant === 'SPLIT_TWO_COL') {
    return (
      <section
        id="gdpt2018-transcript-lookup"
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-blue-900">
              Học bạ Online Chuẩn GDPT 2018 · Khối 6 – 12
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight mt-0.5">
              Cổng Tra cứu Điểm số Học sinh &amp; Phụ huynh
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLookupHelp((v) => !v)}
              aria-expanded={showLookupHelp}
              aria-label="Hướng dẫn cách tra cứu điểm"
              title="Hướng dẫn cách tra cứu điểm"
              className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                showLookupHelp
                  ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                  : 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100'
              }`}
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            {activeStudent && (
              <button
                type="button"
                onClick={() => setShowOtherLookupInSplit((v) => !v)}
                className="min-h-[40px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
              >
                {showOtherLookupInSplit ? 'Ẩn khung tra mã khác' : 'Tra mã khác'}
              </button>
            )}
          </div>
        </div>

        {showLookupHelp && (
          <div className="rounded-xl bg-blue-50/75 border border-blue-200 p-4 text-xs text-slate-700 space-y-2.5 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <p className="font-extrabold text-blue-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Hướng dẫn tra cứu điểm bảo mật 2 lớp</span>
              </p>
              <button
                type="button"
                onClick={() => setShowLookupHelp(false)}
                aria-label="Thu gọn hướng dẫn"
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="grid sm:grid-cols-3 gap-2.5">
              <li className="bg-white/90 border border-blue-100 rounded-lg p-2.5">
                <span className="font-mono-num font-extrabold text-blue-900">01.</span>{' '}
                Nhập <strong>Mã học sinh</strong> (VD: <span className="font-mono-num">NT26-7A1-001</span>).
              </li>
              <li className="bg-white/90 border border-blue-100 rounded-lg p-2.5">
                <span className="font-mono-num font-extrabold text-blue-900">02.</span>{' '}
                Nhập <strong>4 số cuối SĐT Phụ huynh</strong> hoặc <strong>Mã PIN</strong> gia đình.
              </li>
              <li className="bg-white/90 border border-blue-100 rounded-lg p-2.5">
                <span className="font-mono-num font-extrabold text-blue-900">03.</span>{' '}
                Bấm <strong>Tra cứu Điểm</strong> để xem ĐĐGtx, Giữa kì, Cuối kì &amp; Tổng kết chuẩn TT22.
              </li>
            </ol>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left 4 columns: Identity Summary + KPI Stack + Verification Form */}
          <div className="lg:col-span-4 space-y-4">
            {activeStudent && transcript && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                <div>
                  <p className="font-mono-num text-xs font-semibold text-blue-900">
                    {activeStudent.code} · Khối {transcript.gradeLevel}
                  </p>
                  <h3 className="text-base font-bold text-slate-950 mt-0.5">
                    {activeStudent.fullName}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {activeStudent.centerClass} · {activeStudent.school || 'THCS/THPT Long Xuyên'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Năm học <span className="font-mono-num">{transcript.academicYear}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-200">
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">ĐTB HK1</p>
                    <p className="font-mono-num text-base font-extrabold text-slate-950 mt-0.5">
                      {transcript.overallStats.hk1AvgAllScoreSubjects?.toFixed(1) ?? '—'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {transcript.overallStats.academicPerformanceHK1}
                    </p>
                  </div>
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">ĐTB HK2</p>
                    <p className="font-mono-num text-base font-extrabold text-slate-950 mt-0.5">
                      {transcript.overallStats.hk2AvgAllScoreSubjects?.toFixed(1) ?? '—'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {transcript.overallStats.academicPerformanceHK2}
                    </p>
                  </div>
                  <div className="col-span-2 p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold text-blue-900">Tổng kết Cả năm</p>
                      <p className="text-xs font-bold text-blue-950 mt-0.5 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{transcript.overallStats.academicPerformanceFullYear}</span>
                      </p>
                    </div>
                    <span className="font-mono-num text-xl font-extrabold text-blue-950">
                      {transcript.overallStats.fullYearAvgAllScoreSubjects?.toFixed(1) ?? '—'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {(!activeStudent || showOtherLookupInSplit) && (
              <form
                onSubmit={handlePublicSearch}
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
              >
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>Xác thực tra cứu 2 lớp</span>
                </p>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Mã học sinh (VD: NT26-7A1-001)"
                    className="w-full min-h-[44px] px-3 text-xs font-semibold font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                  {!hasAuthenticatedScores && (
                    <input
                      type="password"
                      inputMode="numeric"
                      value={verifySecret}
                      onChange={(e) => setVerifySecret(e.target.value)}
                      placeholder="4 số cuối SĐT PH hoặc Mã PIN"
                      className="w-full min-h-[44px] px-3 text-xs font-semibold font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={searching}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{searching ? 'Đang tra cứu...' : 'Tra cứu Điểm'}</span>
                  </button>
                </div>
                {lookupError && (
                  <p className="text-xs text-red-700 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{lookupError}</span>
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Right 8 columns: Clean Semester-Tabbed Score Table */}
          <div className="lg:col-span-8">
            {activeStudent && !isEligibleForGdpt ? (
              <div className="p-5 rounded-xl bg-blue-50/60 border border-blue-200 text-xs text-blue-950 space-y-1.5">
                <p className="font-bold">
                  Học sinh {activeStudent.fullName} ({activeStudent.centerClass} · Khối {activeStudent.grade}) thuộc bậc Tiểu học (Cấp 1).
                </p>
                <p className="text-slate-700 leading-relaxed">
                  Bảng điểm chi tiết theo Thông tư 22/2021/TT-BGDĐT áp dụng cho bậc THCS &amp; THPT (Khối 6 – 12). Phụ huynh bậc Tiểu học vui lòng theo dõi nhận xét và điểm kiểm tra tại mục Học bạ Cấp 1.
                </p>
              </div>
            ) : transcript ? (
              <GdptStudentTranscriptCard
                transcript={transcript}
                allowStudentSwitcher={false}
                compactHeader={true}
              />
            ) : (
              <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                <GraduationCap className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-800">
                  Chưa có bảng điểm nào được hiển thị
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Nhập <strong>Mã học sinh (NT26-...)</strong> và <strong>4 số cuối SĐT Phụ huynh hoặc Mã PIN</strong> ở cột bên trái để xem chi tiết điểm ĐĐGtx, Giữa kì, Cuối kì và Tổng kết năm.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Variant 1: Clean Compact Horizontal Search Bar Layout (Wide Public Landing Page + Mobile Optimized)
  return (
    <section
      id="gdpt2018-transcript-lookup"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs"
    >
      {/* Compact Header Row with Stylized "?" Help Toggle */}
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span className="truncate">Học bạ Online Chuẩn GDPT 2018 · Khối 6 – 12</span>
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950 mt-0.5 leading-snug">
            Cổng Tra cứu Điểm số Học sinh &amp; Phụ huynh
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowLookupHelp((v) => !v)}
          aria-expanded={showLookupHelp}
          aria-label="Hướng dẫn cách tra cứu điểm"
          title="Hướng dẫn cách tra cứu điểm"
          className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            showLookupHelp
              ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
              : 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100'
          }`}
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span className="hidden xs:inline sm:inline">{showLookupHelp ? 'Ẩn hướng dẫn' : 'Hướng dẫn'}</span>
        </button>
      </div>

      {/* Collapsible Companion Guide Panel (Hidden by default for ultra-clean UI) */}
      {showLookupHelp && (
        <div className="rounded-xl bg-blue-50/75 border border-blue-200 p-4 text-xs text-slate-700 space-y-3 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-blue-950 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0" />
              <span>Cách tra cứu điểm nhanh &amp; bảo mật 2 lớp (Chuẩn Thông tư 22/2021)</span>
            </p>
            <button
              type="button"
              onClick={() => setShowLookupHelp(false)}
              aria-label="Đóng hướng dẫn"
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white/95 border border-blue-100 rounded-xl p-3 space-y-1">
              <p className="font-mono-num text-[11px] font-extrabold text-blue-900">Bước 01 · Mã học sinh</p>
              <p className="leading-relaxed">
                Nhập chính xác <strong>Mã học sinh</strong> do Trung tâm cấp (VD:{' '}
                <span className="font-mono-num font-semibold text-slate-900">NT26-7A1-001</span>).
              </p>
            </div>
            <div className="bg-white/95 border border-blue-100 rounded-xl p-3 space-y-1">
              <p className="font-mono-num text-[11px] font-extrabold text-blue-900">Bước 02 · Xác thực bảo mật</p>
              <p className="leading-relaxed">
                Nhập <strong>4 số cuối SĐT Phụ huynh</strong> đã đăng ký hoặc <strong>Mã PIN</strong> gia đình.
              </p>
            </div>
            <div className="bg-white/95 border border-blue-100 rounded-xl p-3 space-y-1">
              <p className="font-mono-num text-[11px] font-extrabold text-blue-900">Bước 03 · Xem bảng điểm</p>
              <p className="leading-relaxed">
                Bấm <strong>Tra cứu Điểm</strong> để xem chi tiết điểm ĐĐGtx, Giữa kì, Cuối kì và ĐTB từng môn.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Compact Responsive Lookup Form */}
      <form
        onSubmit={handlePublicSearch}
        className="p-2 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Mã học sinh (VD: NT26-7A1-001)"
            className="w-full min-h-[44px] pl-9 pr-3 text-sm font-medium font-mono-num bg-white border border-slate-300 rounded-lg text-slate-950 focus:border-blue-900 focus:outline-none"
          />
        </div>

        {!hasAuthenticatedScores && (
          <div className="relative sm:w-56 md:w-64 shrink-0">
            <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="password"
              inputMode="numeric"
              value={verifySecret}
              onChange={(e) => setVerifySecret(e.target.value)}
              placeholder="4 số cuối SĐT PH / PIN"
              className="w-full min-h-[44px] pl-9 pr-3 text-sm font-medium font-mono-num bg-white border border-slate-300 rounded-lg text-slate-950 focus:border-blue-900 focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={searching}
          className="min-h-[44px] px-5 rounded-lg text-sm font-bold bg-blue-900 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors shrink-0"
        >
          {searching ? 'Đang tra cứu...' : 'Tra cứu Điểm'}
        </button>
      </form>

      {lookupError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{lookupError}</span>
        </div>
      )}

      {activeStudent && !isEligibleForGdpt ? (
        <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 space-y-1">
          <p className="font-bold">
            Học sinh {activeStudent.fullName} ({activeStudent.centerClass} · Khối {activeStudent.grade}) thuộc bậc Tiểu học (Cấp 1).
          </p>
          <p className="text-slate-700 leading-relaxed">
            Bảng điểm chi tiết theo Thông tư 22/2021/TT-BGDĐT áp dụng cho bậc THCS &amp; THPT (Khối 6 – 12). Phụ huynh bậc Tiểu học vui lòng theo dõi nhận xét và điểm kiểm tra trong Cổng Phụ huynh.
          </p>
        </div>
      ) : transcript ? (
        <GdptStudentTranscriptCard
          transcript={transcript}
          allowStudentSwitcher={false}
        />
      ) : null}
    </section>
  );
};

