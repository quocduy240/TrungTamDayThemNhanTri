import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  Save,
  Search,
  ShieldAlert,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolSubjectCode,
  Student,
} from '../types';
import {
  calculateCircular22Tbm,
  DEFAULT_ACADEMIC_YEAR,
  NUMERIC_SUBJECT_SPECS,
  parseVnScore,
  QUALITATIVE_SUBJECT_SPECS,
  SCHOOL_SUBJECT_CATALOG,
  SCHOOL_SUBJECT_MAP,
  type ParsedExcelSheetInput,
} from '../lib/schoolGradebookEngine';
import {
  importAdminExcelScoresTwoStep,
  reconcileSchoolScoreRecord,
  resolveGradebookUploadSession,
  saveAdminScoresGrid,
  submitManualScoreEntry,
  updateInterventionAlertStatus,
  verifyPendingScoreRecord,
  type ExcelTwoStepResponse,
  type WorkspacePayload,
} from '../lib/api';
import {
  calculateTermSubjectTbm,
  parseDgtxScores,
  summarizeStudentCircular22,
} from '../utils/gradeCalculator';
import { SchoolGradebookAppView } from './SchoolGradebookAppView';
import { SchoolScoreOcrWorkspace } from './SchoolScoreOcrWorkspace';

interface SchoolScoresBackendHubProps {
  workspace: WorkspacePayload;
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type HubViewMode =
  | 'CLASS_EXCEL_GRID'
  | 'STUDENT_PROFILE'
  | 'EXCEL_IMPORT'
  | 'OCR_SCAN'
  | 'CONFLICTS'
  | 'INTERVENTIONS';

interface GridDraftRow {
  dgtx: [string, string, string, string];
  gkVal: string;
  ckVal: string;
}

export const SchoolScoresBackendHub: React.FC<SchoolScoresBackendHubProps> = ({
  workspace,
  selectedStudentId,
  onSelectStudentId,
  onRefresh,
  onNotify,
}) => {
  const schoolScores = workspace.schoolScores || [];
  const auditLogs = workspace.schoolScoreAuditLogs || [];
  const uploadSessions = workspace.gradebookUploadSessions || [];
  const interventionAlerts = workspace.interventionAlerts || [];
  const pendingUploads = (workspace.pendingGradebookUploads || []).filter(
    (p) => p.status === 'NEEDS_MANUAL_REVIEW',
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of workspace.students) {
      if (s.centerClass) set.add(s.centerClass);
    }
    const list = Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
    return list.length > 0 ? list : ['Lớp 6A1'];
  }, [workspace.students]);

  const [viewMode, setViewMode] = useState<HubViewMode>('CLASS_EXCEL_GRID');
  const [selectedClass, setSelectedClass] = useState<string>(classOptions[0] || 'Lớp 6A1');
  const [selectedSubject, setSelectedSubject] = useState<SchoolSubjectCode>('TOAN');
  const [semester, setSemester] = useState<SchoolScoreSemester>('HK1');
  const [academicYear, setAcademicYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);

  // Excel-like grid draft state
  const [drafts, setDrafts] = useState<Record<string, GridDraftRow>>({});
  const [savingBatch, setSavingBatch] = useState(false);

  // Excel 2-step import (Preview -> Commit) state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [stagedExcelFileName, setStagedExcelFileName] = useState('');
  const [stagedExcelSheets, setStagedExcelSheets] = useState<ParsedExcelSheetInput[]>([]);
  const [excelPreview, setExcelPreview] = useState<ExcelTwoStepResponse | null>(null);
  const [committingExcel, setCommittingExcel] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Sub-tab 2: Manual Student Entry + 1-click Verify Queue state
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [manualDrafts, setManualDrafts] = useState<
    Record<string, { dgtxText: string; gkVal: string; ckVal: string; commentVal: string; teacherNote: string }>
  >({});
  const [savingStudentManual, setSavingStudentManual] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // 3-Column Side-by-Side Reconciliation Modal state
  const [reconcileTarget, setReconcileTarget] = useState<SchoolScoreRecord | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [manualOverrideMode, setManualOverrideMode] = useState(false);
  const [overrideDgtx, setOverrideDgtx] = useState<string>('');
  const [overrideGk, setOverrideGk] = useState<string>('');
  const [overrideCk, setOverrideCk] = useState<string>('');
  const [assignToTraBai, setAssignToTraBai] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [resolvingSessionId, setResolvingSessionId] = useState<string | null>(null);
  const [updatingAlertId, setUpdatingAlertId] = useState<string | null>(null);

  const conflictRecords = useMemo(
    () => schoolScores.filter((s) => s.hasConflict),
    [schoolScores],
  );

  const discrepancySessions = useMemo(
    () => uploadSessions.filter((s) => s.status === 'HAS_DISCREPANCIES'),
    [uploadSessions],
  );

  const pendingVerifyRecords = useMemo(
    () => schoolScores.filter((s) => s.verificationStatus === 'PENDING_VERIFY'),
    [schoolScores],
  );

  const openInterventions = useMemo(
    () => interventionAlerts.filter((a) => a.status !== 'COMPLETED'),
    [interventionAlerts],
  );

  const classStudents = useMemo(
    () =>
      workspace.students
        .filter((s) => s.centerClass === selectedClass)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')),
    [workspace.students, selectedClass],
  );

  const focusedStudent = useMemo(
    () =>
      workspace.students.find((s) => s.id === selectedStudentId) ||
      classStudents[0] ||
      workspace.students[0],
    [workspace.students, selectedStudentId, classStudents],
  );

  const subjectSpec = SCHOOL_SUBJECT_MAP[selectedSubject];

  function getRowDraft(student: Student): GridDraftRow {
    const key = `${student.id}:${selectedSubject}:${semester}:${academicYear}`;
    if (drafts[key]) return drafts[key];
    const existing = schoolScores.find(
      (r) =>
        (r.studentId === student.id || r.studentCode === student.code) &&
        r.subjectCode === selectedSubject &&
        r.semester === semester &&
        r.academicYear === academicYear,
    );
    return {
      dgtx: [
        existing?.dgtx[0] || '',
        existing?.dgtx[1] || '',
        existing?.dgtx[2] || '',
        existing?.dgtx[3] || '',
      ],
      gkVal: existing?.gkVal || '',
      ckVal: existing?.ckVal || '',
    };
  }

  function updateRowCell(
    student: Student,
    field: 'd0' | 'd1' | 'd2' | 'd3' | 'gk' | 'ck',
    value: string,
  ) {
    const key = `${student.id}:${selectedSubject}:${semester}:${academicYear}`;
    const curr = getRowDraft(student);
    const next: GridDraftRow = {
      dgtx: [...curr.dgtx] as [string, string, string, string],
      gkVal: curr.gkVal,
      ckVal: curr.ckVal,
    };
    if (field === 'd0') next.dgtx[0] = value;
    else if (field === 'd1') next.dgtx[1] = value;
    else if (field === 'd2') next.dgtx[2] = value;
    else if (field === 'd3') next.dgtx[3] = value;
    else if (field === 'gk') next.gkVal = value;
    else next.ckVal = value;

    setDrafts((prev) => ({ ...prev, [key]: next }));
  }

  function handleGridKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
  ) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextEl = document.getElementById(`sg-cell-${rowIndex + 1}-${colIndex}`);
      nextEl?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevEl = document.getElementById(`sg-cell-${rowIndex - 1}-${colIndex}`);
      prevEl?.focus();
    }
  }

  async function handleSaveClassGrid() {
    setSavingBatch(true);
    setErrorMsg('');
    try {
      const entries = classStudents
        .map((st) => {
          const row = getRowDraft(st);
          const dgtxClean = row.dgtx.map((v) => v.trim()).filter(Boolean);
          const gk = row.gkVal.trim() || null;
          const ck = row.ckVal.trim() || null;
          if (dgtxClean.length === 0 && !gk && !ck) return null;
          return {
            studentId: st.id,
            academicYear,
            semester,
            subjectCode: selectedSubject,
            dgtx: dgtxClean,
            gkVal: gk,
            ckVal: ck,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (entries.length === 0) {
        setErrorMsg('Chưa có ô điểm nào được nhập cho lớp này.');
        return;
      }

      const res = await saveAdminScoresGrid({ entries });
      setDrafts({});
      await onRefresh();
      const alertInfo =
        res.interventionsCreated.length > 0
          ? ` · Tự động tạo ${res.interventionsCreated.length} cảnh báo kèm bù (< 5.0 / tụt điểm).`
          : '';
      onNotify(
        `Đã lưu bảng điểm ${subjectSpec.displayName} (${selectedClass} · ${semester}) cho ${res.savedCount} học sinh${alertInfo}`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu bảng điểm lớp.');
    } finally {
      setSavingBatch(false);
    }
  }

  function handleExportClassExcel() {
    const wb = XLSX.utils.book_new();
    const header1: string[] = ['STT', 'Họ và tên', 'Lớp trường', 'Trường', 'Vào học'];
    const header2: string[] = ['', '', '', '', ''];
    for (const sub of NUMERIC_SUBJECT_SPECS) {
      header1.push(sub.excelHeader, '', '', '', '', '', '');
      header2.push('ĐGTX1', 'ĐGTX2', 'ĐGTX3', 'ĐGTX4', 'GK', 'CK', 'TBM');
    }
    header1.push('ĐTB Chung', 'Xếp loại (TT22)');
    header2.push(semester, semester);

    const dataRows = classStudents.map((st, idx) => {
      const stYearScores = schoolScores.filter(
        (r) =>
          (r.studentId === st.id || r.studentCode === st.code) &&
          r.academicYear === academicYear,
      );
      const summary = summarizeStudentCircular22(stYearScores, semester);
      const row: Array<string | number> = [
        idx + 1,
        st.fullName,
        st.schoolClass || '',
        st.school || '',
        st.enrollmentTiming || 'Đầu năm',
      ];
      for (const sub of NUMERIC_SUBJECT_SPECS) {
        const rec = stYearScores.find(
          (r) => r.subjectCode === sub.code && r.semester === semester,
        );
        row.push(
          rec?.dgtx[0] || '',
          rec?.dgtx[1] || '',
          rec?.dgtx[2] || '',
          rec?.dgtx[3] || '',
          rec?.gkVal || '',
          rec?.ckVal || '',
          rec?.tbmVal || '',
        );
      }
      row.push(summary.gpaOfficial !== null ? summary.gpaOfficial.toFixed(1) : '', summary.academicRank);
      return row;
    });

    const ws = XLSX.utils.aoa_to_sheet([header1, header2, ...dataRows]);
    const sheetTitle = selectedClass.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'LOP_NHAN_TRI';
    XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
    XLSX.writeFile(wb, `Bang_diem_${sheetTitle.replace(/\s+/g, '_')}_${semester}_${academicYear}.xlsx`);
    onNotify(`Đã xuất sổ điểm lớp ${selectedClass} (${semester} · ${academicYear}) chuẩn mẫu Nhân Trí.`);
  }

  async function handlePreviewExcelFile(file: File) {
    setImportingExcel(true);
    setErrorMsg('');
    setExcelPreview(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheets: ParsedExcelSheetInput[] = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json<Array<string | number | null>>(ws, {
          header: 1,
          defval: '',
          raw: false,
        });
        return { sheetName: name, rows };
      });
      setStagedExcelFileName(file.name);
      setStagedExcelSheets(sheets);
      const previewRes = await importAdminExcelScoresTwoStep({
        mode: 'preview',
        sheets,
        academicYear,
        semester,
      });
      setExcelPreview(previewRes);
      setViewMode('EXCEL_IMPORT');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xlsx / .csv.',
      );
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  }

  async function handleCommitExcelImport() {
    if (stagedExcelSheets.length === 0) return;
    setCommittingExcel(true);
    setErrorMsg('');
    try {
      const res = await importAdminExcelScoresTwoStep({
        mode: 'commit',
        sheets: stagedExcelSheets,
        academicYear,
        semester,
      });
      setExcelPreview(null);
      setStagedExcelSheets([]);
      setStagedExcelFileName('');
      await onRefresh();
      onNotify(
        res.summary ||
          `Đã nạp đồng loạt ${res.importedRows || 0} bản ghi điểm (${res.studentsMatched} HS khớp, ${res.studentsCreated} HS mới).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể ghi dữ liệu Excel vào hệ thống.');
    } finally {
      setCommittingExcel(false);
    }
  }

  function getManualSubjectDraft(student: Student, code: SchoolSubjectCode) {
    const k = `${student.id}:${code}:${semester}:${academicYear}`;
    if (manualDrafts[k]) return manualDrafts[k];
    const existing = schoolScores.find(
      (r) =>
        (r.studentId === student.id || r.studentCode === student.code) &&
        r.subjectCode === code &&
        r.semester === semester &&
        r.academicYear === academicYear,
    );
    return {
      dgtxText: existing?.dgtx?.join(' ') || '',
      gkVal: existing?.gkVal || '',
      ckVal: existing?.ckVal || '',
      commentVal: existing?.tbmVal || existing?.ckVal || existing?.gkVal || existing?.dgtx?.[0] || '',
      teacherNote: existing?.teacherNote || '',
    };
  }

  function updateManualSubjectDraft(
    student: Student,
    code: SchoolSubjectCode,
    patch: Partial<{ dgtxText: string; gkVal: string; ckVal: string; commentVal: string; teacherNote: string }>,
  ) {
    const k = `${student.id}:${code}:${semester}:${academicYear}`;
    const curr = getManualSubjectDraft(student, code);
    setManualDrafts((prev) => ({ ...prev, [k]: { ...curr, ...patch } }));
  }

  async function handleSaveSingleStudentManual(student: Student) {
    setSavingStudentManual(true);
    setErrorMsg('');
    try {
      const entries = SCHOOL_SUBJECT_CATALOG.map((spec) => {
        const d = getManualSubjectDraft(student, spec.code);
        if (spec.evalType === 'QUALITATIVE') {
          const val = d.commentVal.trim();
          if (!val && !d.teacherNote.trim()) return null;
          return {
            subjectCode: spec.code,
            dgtx: val ? [val] : [],
            gkVal: val || null,
            ckVal: val || null,
            teacherNote: d.teacherNote.trim(),
          };
        }
        const dgtxNums = parseDgtxScores(d.dgtxText);
        const gk = d.gkVal.trim() || null;
        const ck = d.ckVal.trim() || null;
        if (dgtxNums.length === 0 && !gk && !ck && !d.teacherNote.trim()) return null;
        return {
          subjectCode: spec.code,
          dgtx: dgtxNums,
          gkVal: gk,
          ckVal: ck,
          teacherNote: d.teacherNote.trim(),
        };
      }).filter((x): x is NonNullable<typeof x> => x !== null);

      if (entries.length === 0) {
        setErrorMsg('Chưa nhập điểm cho môn nào.');
        return;
      }

      const res = await submitManualScoreEntry({
        studentId: student.id,
        academicYear,
        semester,
        entries,
      });
      setManualDrafts({});
      await onRefresh();
      onNotify(
        `Đã lưu toàn bộ ${res.savedCount} môn học cho ${student.fullName} (${semester} · ${academicYear}) ở trạng thái Đã xác thực (VERIFIED).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu điểm học sinh.');
    } finally {
      setSavingStudentManual(false);
    }
  }

  async function handleQuickVerifyScore(scoreId: string, studentName: string, subjectName: string) {
    setVerifyingId(scoreId);
    setErrorMsg('');
    try {
      await verifyPendingScoreRecord(scoreId);
      await onRefresh();
      onNotify(`Đã duyệt 1 chạm điểm môn ${subjectName} của ${studentName} (VERIFIED).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể duyệt điểm.');
    } finally {
      setVerifyingId(null);
    }
  }

  function handleDownloadSampleExcel() {
    const wb = XLSX.utils.book_new();
    const header1 = [
      'STT',
      'Họ và tên',
      'Lớp',
      'Trường',
      'MÔN TOÁN',
      '',
      '',
      '',
      'MÔN VĂN',
      '',
      '',
      '',
      'MÔN ANH',
      '',
      '',
      '',
      'MÔN KHTN',
      '',
      '',
      '',
    ];
    const header2 = [
      '',
      '',
      '',
      '',
      'ĐGTX1',
      'ĐGTX2',
      'GK',
      'CK',
      'ĐGTX1',
      'ĐGTX2',
      'GK',
      'CK',
      'ĐGTX1',
      'ĐGTX2',
      'GK',
      'CK',
      'ĐGTX1',
      'ĐGTX2',
      'GK',
      'CK',
    ];
    const sheet6A1 = XLSX.utils.aoa_to_sheet([
      header1,
      header2,
      [1, 'Vũ Minh Hoàng', '6A10', 'LTK', '8,0', '7,5', '7,0', '8,5', '7,5', '8,0', '7,5', '', '5,5', '4,5', '4,5', '', '8,0', '8,5', '8,0', ''],
    ]);
    const sheet9A1 = XLSX.utils.aoa_to_sheet([
      header1,
      header2,
      [1, 'Nguyễn Mai Anh', '9A5', 'NT', '9,0', '9,5', '8,8', '9,2', '8,5', '8,0', '8,3', '8,5', '9,0', '9,2', '9,0', '9,5', '8,5', '9,0', '8,8', '9,0'],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet6A1, 'LỚP 6A1');
    XLSX.utils.book_append_sheet(wb, sheet9A1, 'LỚP 9A1');
    XLSX.writeFile(wb, `Theo_doi_diem_cac_Mon_NhanTri_${academicYear}.xlsx`);
  }

  function openReconcileModal(rec: SchoolScoreRecord) {
    setReconcileTarget(rec);
    setZoomScale(1);
    setManualOverrideMode(false);
    setOverrideDgtx(rec.dgtx.join(' '));
    setOverrideGk(rec.gkVal || '');
    setOverrideCk(rec.ckVal || '');
    const hasLow =
      rec.evalType === 'NUMERIC' &&
      [...rec.dgtx, rec.gkVal, rec.ckVal]
        .map(parseVnScore)
        .some((n) => n !== null && n < 5.0);
    setAssignToTraBai(hasLow);
  }

  async function submitReconcile(action: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE') {
    if (!reconcileTarget) return;
    setReconciling(true);
    setErrorMsg('');
    try {
      const dgtxArr = overrideDgtx
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await reconcileSchoolScoreRecord(reconcileTarget.id, {
        action,
        dgtx: action === 'MANUAL_OVERRIDE' ? dgtxArr : undefined,
        gkVal: action === 'MANUAL_OVERRIDE' ? overrideGk.trim() || null : undefined,
        ckVal: action === 'MANUAL_OVERRIDE' ? overrideCk.trim() || null : undefined,
        assignToTraBai,
      });
      setReconcileTarget(null);
      await onRefresh();
      onNotify(
        action === 'CONFIRM_SCHOOL_OCR'
          ? `Đã xác nhận điểm thật theo ảnh trường cho ${reconcileTarget.studentName} (${SCHOOL_SUBJECT_MAP[reconcileTarget.subjectCode]?.displayName}).`
          : `Đã cập nhật lại điểm thủ công sau khi đối soát cho ${reconcileTarget.studentName}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể hoàn tất đối soát.');
    } finally {
      setReconciling(false);
    }
  }

  async function handleResolveUploadSession(
    sessionId: string,
    action: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION',
  ) {
    setResolvingSessionId(sessionId);
    setErrorMsg('');
    try {
      const res = await resolveGradebookUploadSession(sessionId, { action });
      await onRefresh();
      onNotify(
        action === 'ACCEPT_NEW_SESSION'
          ? `Đã chấp nhận dữ liệu Phiên #${res.session.sessionNumber} cho ${res.session.studentName} và cập nhật học bạ.`
          : `Đã giữ nguyên điểm phiên trước cho ${res.session.studentName} và đóng cảnh báo Phiên #${res.session.sessionNumber}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý phiên đối soát.');
    } finally {
      setResolvingSessionId(null);
    }
  }

  async function handleUpdateIntervention(
    alertId: string,
    status: 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED',
  ) {
    setUpdatingAlertId(alertId);
    try {
      await updateInterventionAlertStatus(alertId, { status });
      await onRefresh();
      onNotify(
        status === 'ASSIGNED_TO_TRA_BAI'
          ? 'Đã chuyển lịch kèm bù cho Tổ Giáo viên Trả bài.'
          : 'Đã xác nhận hoàn thành kèm bù cho học sinh.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái kèm bù.');
    } finally {
      setUpdatingAlertId(null);
    }
  }

  const targetAuditLog = useMemo(() => {
    if (!reconcileTarget) return null;
    return (
      auditLogs.find((l) => l.schoolScoreId === reconcileTarget.id) ||
      auditLogs.find(
        (l) =>
          l.studentCode === reconcileTarget.studentCode &&
          l.subjectCode === reconcileTarget.subjectCode &&
          l.semester === reconcileTarget.semester,
      ) ||
      null
    );
  }, [reconcileTarget, auditLogs]);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* 1. Top Action Bar: Pending Verify + Conflict Alert + Closed-Loop Intervention Queue */}
      <div className="px-5 py-4 bg-[#0F2942] text-white border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold tracking-tight">
            Quản lý Điểm &amp; Học bạ Online Chuẩn Thông tư 22/2021/TT-BGDĐT
          </h2>
          <p className="text-xs text-sky-200 mt-0.5">
            4 chế độ nhập điểm đồng bộ (Lưới lớp · Từng học sinh · Excel 2 bước · Quét ảnh AI OCR) · Tự tính TBM &amp; Xếp loại Tốt/Khá/Đạt/Chưa đạt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingVerifyRecords.length > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('STUDENT_PROFILE')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-lg bg-amber-400 text-[#0F2942] hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span className="font-mono tabular-nums">{pendingVerifyRecords.length}</span>
              <span>Điểm HS chờ duyệt</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setViewMode('CONFLICTS')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              conflictRecords.length + pendingUploads.length + discrepancySessions.length > 0
                ? 'bg-rose-500/20 text-rose-100 border-rose-300/40 hover:bg-rose-500/30'
                : 'bg-white/10 text-white border-white/20 hover:bg-white/15'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">
              {conflictRecords.length + pendingUploads.length + discrepancySessions.length}
            </span>
            <span>Sai lệch</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('INTERVENTIONS')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              openInterventions.length > 0
                ? 'bg-amber-500/25 text-amber-100 border-amber-300/40 hover:bg-amber-500/35'
                : 'bg-white/10 text-white border-white/20 hover:bg-white/15'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">{openInterventions.length}</span>
            <span>Kèm bù &lt; 5.0</span>
          </button>
        </div>
      </div>

      {/* 2. Mode Switcher Bar: 4 Primary Input Sub-tabs */}
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('CLASS_EXCEL_GRID')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'CLASS_EXCEL_GRID'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>1. Nhập theo Danh sách Lớp</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('STUDENT_PROFILE')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'STUDENT_PROFILE'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>2. Nhập tay 1 HS &amp; Duyệt ({pendingVerifyRecords.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('EXCEL_IMPORT')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'EXCEL_IMPORT'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>3. Nhập Excel đồng loạt</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('OCR_SCAN')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'OCR_SCAN'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>4. Chụp ảnh App Trường (AI OCR)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="min-h-[36px] px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold text-slate-800"
          >
            <option value="2026-2027">Năm học 2026-2027</option>
            <option value="2025-2026">Năm học 2025-2026</option>
          </select>
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value as SchoolScoreSemester)}
            className="min-h-[36px] px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold text-slate-800"
          >
            <option value="HK1">Học kỳ 1</option>
            <option value="HK2">Học kỳ 2</option>
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-5 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: EXCEL-STYLE CLASS GRID */}
      {viewMode === 'CLASS_EXCEL_GRID' && (
        <div className="p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-600">Lớp trung tâm:</span>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                >
                  {classOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-600">Môn (12 môn TT 22):</span>
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value as SchoolSubjectCode)}
                  className="min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-blue-950"
                >
                  {SCHOOL_SUBJECT_CATALOG.map((sub) => (
                    <option key={sub.code} value={sub.code}>
                      {sub.displayName} ({sub.evalType === 'NUMERIC' ? 'Điểm số' : 'Đ/CĐ'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={classStudents.length === 0}
                onClick={handleExportClassExcel}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2942] bg-white border border-slate-300 hover:border-[#0F2942] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Xuất Excel mẫu Nhân Trí</span>
              </button>
              <button
                type="button"
                disabled={savingBatch || classStudents.length === 0}
                onClick={() => void handleSaveClassGrid()}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0F2942] hover:bg-blue-900 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{savingBatch ? 'Đang lưu toàn bộ lớp...' : `Lưu toàn bộ lớp (${selectedClass})`}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 font-semibold min-w-[170px]">Học sinh (bấm xem Học bạ)</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[90px]">Lớp · Trường</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">ĐGTX 1</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">ĐGTX 2</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">ĐGTX 3</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">ĐGTX 4</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">GK (×2)</th>
                  <th className="py-2.5 px-2 font-semibold text-center w-20">CK (×3)</th>
                  <th className="py-2.5 px-3 font-semibold text-right w-20">ĐTB (TT22)</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[115px]">Nguồn / Đối soát</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      Chưa có học sinh trong lớp {selectedClass}. Hãy chọn lớp khác hoặc Import Excel 1 chạm.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((st, rowIdx) => {
                    const row = getRowDraft(st);
                    const existing = schoolScores.find(
                      (r) =>
                        (r.studentId === st.id || r.studentCode === st.code) &&
                        r.subjectCode === selectedSubject &&
                        r.semester === semester &&
                        r.academicYear === academicYear,
                    );
                    const calc = calculateCircular22Tbm(
                      row.dgtx,
                      row.gkVal,
                      row.ckVal,
                      subjectSpec.evalType,
                    );
                    const tbmNum = parseVnScore(calc.tbmVal || calc.provisionalTbm);
                    const placeholder = subjectSpec.evalType === 'QUALITATIVE' ? 'Đ/CĐ' : '0.0';

                    const cells: Array<{
                      field: 'd0' | 'd1' | 'd2' | 'd3' | 'gk' | 'ck';
                      value: string;
                    }> = [
                      { field: 'd0', value: row.dgtx[0] },
                      { field: 'd1', value: row.dgtx[1] },
                      { field: 'd2', value: row.dgtx[2] },
                      { field: 'd3', value: row.dgtx[3] },
                      { field: 'gk', value: row.gkVal },
                      { field: 'ck', value: row.ckVal },
                    ];

                    return (
                      <tr
                        key={st.id}
                        className={`hover:bg-slate-50 ${existing?.hasConflict ? 'bg-amber-50/50' : ''}`}
                      >
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectStudentId(st.id);
                              setViewMode('STUDENT_PROFILE');
                            }}
                            className="text-left font-bold text-blue-950 hover:underline cursor-pointer"
                          >
                            {st.fullName}
                          </button>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500">{st.code}</p>
                        </td>
                        <td className="py-2 px-2.5 text-slate-600">
                          <span className="font-semibold text-slate-800">{st.schoolClass || '—'}</span>
                          <p className="text-[11px] truncate max-w-[130px]">
                            {st.school || ''} · <span className="text-blue-800 font-semibold">{st.enrollmentTiming || 'Đầu năm'}</span>
                          </p>
                        </td>
                        {cells.map((cell, colIdx) => {
                          const num = subjectSpec.evalType === 'NUMERIC' ? parseVnScore(cell.value) : null;
                          const isLow = num !== null && num < 5.0;
                          return (
                            <td key={cell.field} className="py-1.5 px-1.5 text-center">
                              <input
                                id={`sg-cell-${rowIdx}-${colIdx}`}
                                type="text"
                                inputMode={subjectSpec.evalType === 'NUMERIC' ? 'decimal' : 'text'}
                                value={cell.value}
                                placeholder={placeholder}
                                onChange={(e) => updateRowCell(st, cell.field, e.target.value)}
                                onKeyDown={(e) => handleGridKeyDown(e, rowIdx, colIdx)}
                                className={`w-full min-h-[34px] px-1.5 text-center font-mono tabular-nums text-xs border rounded-md focus:outline-none focus:border-blue-900 ${
                                  isLow
                                    ? 'border-red-400 bg-red-50 text-red-700 font-extrabold'
                                    : 'border-slate-200 bg-white text-slate-900'
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {calc.tbmVal ? (
                            <span
                              className={`font-extrabold ${
                                tbmNum !== null && tbmNum < 5.0 ? 'text-red-700' : 'text-blue-950'
                              }`}
                            >
                              {calc.tbmVal}
                            </span>
                          ) : calc.provisionalTbm ? (
                            <span className="text-slate-500" title="Điểm tạm tính (chưa có CK)">
                              ~{calc.provisionalTbm}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {existing?.hasConflict ? (
                            <button
                              type="button"
                              onClick={() => openReconcileModal(existing)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Đối soát ảnh</span>
                            </button>
                          ) : existing ? (
                            <span className="text-[11px] text-slate-500">
                              {existing.sourcePriority === 'SCHOOL_OCR'
                                ? 'Ảnh trường (OCR)'
                                : existing.sourcePriority === 'EXCEL_IMPORT'
                                  ? 'Excel'
                                  : 'Nhập tay'}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Chưa có</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Mẹo nhập nhanh: hỗ trợ cả dấu phẩy (`7,5`) và dấu chấm (`7.5`), bấm <strong>Tab</strong> để qua cột tiếp theo hoặc <strong>Enter / Mũi tên lên-xuống</strong> để xuống học sinh kế tiếp như Excel.
          </p>
        </div>
      )}

      {/* VIEW 2: MANUAL ENTRY FOR 1 STUDENT (ALL 8 NUMERIC + 4 COMMENT) + PENDING_VERIFY APPROVAL QUEUE */}
      {viewMode === 'STUDENT_PROFILE' && focusedStudent && (
        <div className="p-5 space-y-6">
          {/* Pending Verification Queue (Student/Parent self-entries awaiting 1-click teacher verification) */}
          {pendingVerifyRecords.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/80 overflow-hidden">
              <div className="px-4 py-3 bg-amber-100/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                  <UserCheck className="w-4 h-4 text-amber-800" />
                  <span>Hàng đợi điểm Học sinh / Phụ huynh tự nhập — Chờ thầy cô đối chiếu ({pendingVerifyRecords.length})</span>
                </div>
              </div>
              <div className="divide-y divide-amber-200/70">
                {pendingVerifyRecords.slice(0, 20).map((rec) => {
                  const subName = SCHOOL_SUBJECT_MAP[rec.subjectCode]?.displayName || rec.subjectCode;
                  return (
                    <div key={rec.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-extrabold text-slate-900">
                          {rec.studentName} <span className="font-mono text-slate-500">({rec.centerClass} · {rec.schoolClass || rec.studentCode})</span> —{' '}
                          <span className="text-[#0F2942]">{subName} ({rec.semester})</span>
                        </p>
                        <p className="text-[11px] text-slate-700 font-mono mt-0.5">
                          ĐGTX: [{rec.dgtx.join(' ') || '—'}] · GK: {rec.gkVal || '—'} · CK: {rec.ckVal || '—'} · TBM: <strong>{rec.tbmVal || '—'}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={verifyingId === rec.id}
                        onClick={() => void handleQuickVerifyScore(rec.id, rec.studentName, subName)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-60 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{verifyingId === rec.id ? 'Đang duyệt...' : 'Duyệt 1 chạm'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Search & Student Picker */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs flex-1 min-w-[260px]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearchQuery}
                  onChange={(e) => setStudentSearchQuery(e.target.value)}
                  placeholder="Tìm tên hoặc mã HS..."
                  className="pl-8 pr-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 w-44"
                />
              </div>
              <select
                value={focusedStudent.id}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-slate-900 flex-1 min-w-[220px]"
              >
                {workspace.students
                  .filter((st) => {
                    const q = studentSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      st.fullName.toLowerCase().includes(q) ||
                      st.code.toLowerCase().includes(q) ||
                      st.centerClass.toLowerCase().includes(q)
                    );
                  })
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.centerClass} · {st.schoolClass || st.code} · {st.enrollmentTiming || 'Đầu năm'})
                    </option>
                  ))}
              </select>
            </div>
            <button
              type="button"
              disabled={savingStudentManual}
              onClick={() => void handleSaveSingleStudentManual(focusedStudent)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingStudentManual ? 'Đang lưu...' : `Lưu điểm ${focusedStudent.fullName} (${semester})`}</span>
            </button>
          </div>

          {/* Fast All-in-One 8 Numeric + 4 Comment Form for Focused Student */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 bg-[#0F2942] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold">
                Nhập nhanh đủ 8 môn điểm số + 4 môn nhận xét — {focusedStudent.fullName} ({semester} · {academicYear})
              </div>
              {(() => {
                const stYearScores = schoolScores.filter(
                  (r) =>
                    (r.studentId === focusedStudent.id || r.studentCode === focusedStudent.code) &&
                    r.academicYear === academicYear,
                );
                const liveSummary = summarizeStudentCircular22(stYearScores, semester);
                return (
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-white/15">
                      ĐTB: {liveSummary.gpaOfficial !== null ? liveSummary.gpaOfficial.toFixed(1) : '—'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-[#0F2942]">
                      Xếp loại TT22: {liveSummary.academicRank}
                    </span>
                  </div>
                );
              })()}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] uppercase">
                    <th className="py-2 px-3 text-left font-bold">Môn học</th>
                    <th className="py-2 px-2 text-left font-bold">ĐGTX (VD: 10 8.5)</th>
                    <th className="py-2 px-2 text-center font-bold w-16">GK</th>
                    <th className="py-2 px-2 text-center font-bold w-16">CK</th>
                    <th className="py-2 px-2 text-center font-bold w-16">TBM</th>
                    <th className="py-2 px-3 text-left font-bold">Ghi chú điểm yếu / Kèm bù</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {NUMERIC_SUBJECT_SPECS.map((spec) => {
                    const d = getManualSubjectDraft(focusedStudent, spec.code);
                    const calc = calculateTermSubjectTbm(parseDgtxScores(d.dgtxText), d.gkVal, d.ckVal);
                    return (
                      <tr key={spec.code} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">{spec.displayName}</td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={d.dgtxText}
                            onChange={(e) => updateManualSubjectDraft(focusedStudent, spec.code, { dgtxText: e.target.value })}
                            placeholder="VD: 9.0 8.5"
                            className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono text-slate-900"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={d.gkVal}
                            onChange={(e) => updateManualSubjectDraft(focusedStudent, spec.code, { gkVal: e.target.value })}
                            placeholder="—"
                            className="w-full rounded-lg border border-slate-300 px-1.5 py-1 text-center text-xs font-mono font-bold text-slate-900"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={d.ckVal}
                            onChange={(e) => updateManualSubjectDraft(focusedStudent, spec.code, { ckVal: e.target.value })}
                            placeholder="—"
                            className="w-full rounded-lg border border-slate-300 px-1.5 py-1 text-center text-xs font-mono font-bold text-slate-900"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono font-extrabold">
                          {calc.tbmOfficial !== null ? (
                            <span className={calc.tbmOfficial < 5 ? 'text-rose-700' : 'text-[#0F2942]'}>
                              {calc.tbmOfficial.toFixed(1)}
                            </span>
                          ) : calc.tbmProvisional !== null ? (
                            <span className="text-slate-400">~{calc.tbmProvisional.toFixed(1)}</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={d.teacherNote}
                            onChange={(e) => updateManualSubjectDraft(focusedStudent, spec.code, { teacherNote: e.target.value })}
                            placeholder="VD: Cần ôn hình học không gian..."
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="p-3.5 border-t border-slate-200 bg-slate-50 grid grid-cols-2 md:grid-cols-4 gap-2.5">
              {QUALITATIVE_SUBJECT_SPECS.map((spec) => {
                const d = getManualSubjectDraft(focusedStudent, spec.code);
                return (
                  <div key={spec.code} className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-1">
                    <p className="text-[11px] font-bold text-slate-800 truncate">{spec.displayName}</p>
                    <select
                      value={d.commentVal}
                      onChange={(e) => updateManualSubjectDraft(focusedStudent, spec.code, { commentVal: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                    >
                      <option value="">Chưa đánh giá</option>
                      <option value="Đ">Đ (Đạt)</option>
                      <option value="CĐ">CĐ (Chưa đạt)</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          <SchoolGradebookAppView
            student={focusedStudent}
            schoolScores={schoolScores}
            centerPracticeScores={workspace.centerPracticeScores || []}
            legacyScores={workspace.scores || []}
            auditLogs={auditLogs}
            uploadSessions={uploadSessions}
            interventionAlerts={interventionAlerts}
            pendingUploads={pendingUploads}
            exams={workspace.exams || []}
            teacherResources={workspace.teacherResources || []}
            viewerRole="STAFF"
            onRefresh={onRefresh}
          />

          {/* Audit Log History for this student */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-800">
              <History className="w-4 h-4 text-blue-900" />
              <span>Nhật ký đối soát &amp; Lịch sử thay đổi điểm ({focusedStudent.fullName})</span>
            </div>
            <div className="divide-y divide-slate-100">
              {auditLogs.filter(
                (l) => l.studentId === focusedStudent.id || l.studentCode === focusedStudent.code,
              ).length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  Chưa có bản ghi chênh lệch hoặc chỉnh sửa điểm nào cho học sinh này.
                </p>
              ) : (
                auditLogs
                  .filter(
                    (l) =>
                      l.studentId === focusedStudent.id || l.studentCode === focusedStudent.code,
                  )
                  .slice(0, 15)
                  .map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900">
                          {SCHOOL_SUBJECT_MAP[log.subjectCode]?.displayName || log.subjectCode} ·{' '}
                          {log.semester}
                        </p>
                        <p className="text-slate-600 font-mono tabular-nums text-[11px]">
                          Cũ ({log.oldSource}): ĐGTX [{log.oldPayload.dgtx.join(' ') || '—'}] · GK{' '}
                          {log.oldPayload.gkVal || '—'} · CK {log.oldPayload.ckVal || '—'} → Mới (
                          {log.newSource}): ĐGTX [{log.newPayload.dgtx.join(' ') || '—'}] · GK{' '}
                          {log.newPayload.gkVal || '—'} · CK {log.newPayload.ckVal || '—'}
                        </p>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                        {log.resolvedBy ? `Đã duyệt: ${log.resolvedBy}` : 'Chờ đối soát'} ·{' '}
                        {log.createdAt.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: 2-STEP EXCEL / CSV BULK IMPORT (PREVIEW -> COMMIT) */}
      {viewMode === 'EXCEL_IMPORT' && (
        <div className="p-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[#0F2942]">
                Nhập đồng loạt từ File Excel Sổ điểm Trung tâm (.xlsx / .csv) — Quy trình 2 bước an toàn
              </h3>
              <p className="text-xs text-slate-600">
                Tự động đọc nhiều sheet cùng lúc (<code>LỚP 6A1</code> → <code>LỚP 9A1</code>), ánh xạ 117 cột về 8 môn chuẩn, chuyển dấu phẩy <code>8,5</code> → <code>8.5</code> và kiểm tra lỗi trước khi ghi dữ liệu.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold text-white bg-[#0F2942] hover:bg-blue-900 rounded-xl cursor-pointer">
                <FileSpreadsheet className="w-4 h-4" />
                <span>{importingExcel ? 'Đang phân tích file...' : 'Bước 1: Chọn file Excel / CSV'}</span>
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={importingExcel}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handlePreviewExcelFile(file);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={handleDownloadSampleExcel}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2942] bg-white border border-slate-300 hover:border-[#0F2942] rounded-xl cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Tải mẫu Excel Nhân Trí</span>
              </button>
            </div>
          </div>

          {excelPreview && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <p className="font-extrabold text-emerald-950 text-sm">
                    Xem trước file: {stagedExcelFileName} ({excelPreview.academicYear} · {excelPreview.semester})
                  </p>
                  <p className="text-emerald-900">
                    Phát hiện <strong>{excelPreview.totalSheets || 0} sheet lớp</strong> ·{' '}
                    <strong>{excelPreview.totalScoreEntries || 0} bảng điểm môn</strong> ·{' '}
                    <strong>{excelPreview.studentsMatched} học sinh cập nhật</strong> ·{' '}
                    <strong>{excelPreview.studentsCreated} học sinh tạo mới</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExcelPreview(null);
                      setStagedExcelSheets([]);
                      setStagedExcelFileName('');
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={committingExcel || (excelPreview.totalScoreEntries || 0) === 0}
                    onClick={() => void handleCommitExcelImport()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{committingExcel ? 'Đang ghi dữ liệu...' : 'Bước 2: Xác nhận Ghi Dữ liệu (Commit)'}</span>
                  </button>
                </div>
              </div>

              {excelPreview.warnings && excelPreview.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                  <p className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Cảnh báo định dạng phát hiện khi kiểm tra ({excelPreview.warnings.length}):
                  </p>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {excelPreview.warnings.slice(0, 8).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(excelPreview.sheets || []).map((sh) => (
                  <div key={sh.sheetName} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#0F2942]">
                        Sheet: {sh.sheetName} → {sh.inferredCenterClass}
                      </span>
                      <span className="font-mono text-slate-600">
                        {sh.scoreEntriesCount} môn · {sh.studentsMatched} cũ / {sh.studentsNew} mới
                      </span>
                    </div>
                    <div className="p-3.5 space-y-2 text-xs">
                      <div className="flex flex-wrap gap-1">
                        {sh.detectedSubjects.map((sub) => (
                          <span
                            key={sub.code}
                            className="px-2 py-0.5 rounded bg-blue-50 text-[#0F2942] border border-blue-200 text-[11px] font-bold"
                          >
                            {sub.name}
                          </span>
                        ))}
                      </div>
                      {sh.sampleRows.length > 0 && (
                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg">
                          {sh.sampleRows.map((row, idx) => (
                            <div key={idx} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-slate-800 truncate">
                                {row.studentName} ({row.schoolClass})
                              </span>
                              <span
                                className={`shrink-0 px-1.5 py-0.5 rounded font-bold ${
                                  row.status === 'MATCHED'
                                    ? 'bg-emerald-50 text-emerald-800'
                                    : 'bg-blue-50 text-blue-800'
                                }`}
                              >
                                {row.status === 'MATCHED' ? 'Cập nhật' : 'Tạo mới'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: AI OCR 2-COLUMN VERIFICATION WORKSPACE */}
      {viewMode === 'OCR_SCAN' && (
        <div className="p-5">
          <SchoolScoreOcrWorkspace
            students={workspace.students}
            existingScores={schoolScores}
            previousSessions={uploadSessions}
            defaultAcademicYear={academicYear}
            defaultSemester={semester}
            viewerRole="STAFF"
            onSaved={onRefresh}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* VIEW 3: CONFLICTS & CROSS-SESSION DISCREPANCY REVIEW QUEUE */}
      {viewMode === 'CONFLICTS' && (
        <div className="p-5 space-y-6">
          {conflictRecords.length === 0 &&
          pendingUploads.length === 0 &&
          discrepancySessions.length === 0 &&
          uploadSessions.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-700" />
              <p className="font-bold">Tuyệt vời! Hiện không có sai lệch điểm trường nào cần đối soát.</p>
              <p className="text-emerald-800">
                Khi học sinh hoặc phụ huynh tải ảnh bảng điểm có sửa hoặc thiếu điểm so với phiên trước, hệ thống sẽ tự động báo tại đây kèm bảng so sánh Trước → Sau và ảnh gốc R2.
              </p>
            </div>
          ) : (
            <>
              {/* Cross-Session Discrepancy Review Queue */}
              {discrepancySessions.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-rose-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-700" />
                    Phát hiện sai lệch giữa các phiên tải bảng điểm ({discrepancySessions.length} phiên chờ đối soát)
                  </h3>
                  <div className="space-y-4">
                    {discrepancySessions.map((sess) => {
                      const flaggedDiffs = sess.subjectDiffs.filter(
                        (d) => d.status === 'VALUE_MODIFIED' || d.status === 'VALUE_REMOVED',
                      );
                      return (
                        <div
                          key={sess.id}
                          className="rounded-xl border-2 border-rose-200 bg-white overflow-hidden"
                        >
                          <div className="px-4 py-3 bg-rose-50/80 border-b border-rose-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="space-y-0.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-rose-900 font-mono tabular-nums">
                                  Phiên #{sess.sessionNumber}
                                </span>
                                <span className="text-rose-300">·</span>
                                <span className="font-extrabold text-slate-950">{sess.studentName}</span>
                                <span className="text-slate-500">({sess.centerClass})</span>
                                <span className="text-rose-300">·</span>
                                <span className="font-bold text-[#0F2942]">
                                  {sess.semester} ({sess.academicYear})
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600">
                                Người tải: <strong>{sess.uploadedBy}</strong> · Nguồn: {sess.ocrProvider} · Lúc{' '}
                                <span className="font-mono tabular-nums">
                                  {sess.createdAt.slice(0, 16).replace('T', ' ')}
                                </span>
                                {sess.identityWarning ? ` · Cảnh báo danh tính: ${sess.identityWarning}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={resolvingSessionId === sess.id}
                                onClick={() => void handleResolveUploadSession(sess.id, 'ACCEPT_NEW_SESSION')}
                                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Chấp nhận phiên mới</span>
                              </button>
                              <button
                                type="button"
                                disabled={resolvingSessionId === sess.id}
                                onClick={() => void handleResolveUploadSession(sess.id, 'KEEP_PREVIOUS_SESSION')}
                                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Giữ nguyên phiên cũ</span>
                              </button>
                            </div>
                          </div>

                          <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                            {/* Evidence Screenshots */}
                            {sess.evidenceImageUrls.length > 0 && (
                              <div className="lg:col-span-4 space-y-2">
                                <p className="text-[11px] font-bold text-slate-600">
                                  Ảnh chứng từ Phiên #{sess.sessionNumber} ({sess.evidenceImageUrls.length})
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                  {sess.evidenceImageUrls.map((imgUrl, idx) => (
                                    <a
                                      key={idx}
                                      href={imgUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block rounded-lg border border-slate-200 overflow-hidden bg-slate-100 aspect-[3/4]"
                                    >
                                      <img
                                        src={imgUrl}
                                        alt={`Ảnh bảng điểm phiên ${sess.sessionNumber} - ${idx + 1}`}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-contain"
                                      />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Side-by-side Previous vs New Session Diff Table */}
                            <div className={sess.evidenceImageUrls.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'}>
                              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                <table className="w-full text-xs border-collapse">
                                  <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                                      <th className="py-2 px-3 text-left font-bold">Môn học</th>
                                      <th className="py-2 px-3 text-left font-bold">Phiên trước (đang bảo vệ)</th>
                                      <th className="py-2 px-3 text-left font-bold text-rose-800">Phiên #{sess.sessionNumber} mới tải</th>
                                      <th className="py-2 px-3 text-left font-bold">Loại sai lệch</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                                    {flaggedDiffs.map((d) => (
                                      <tr key={d.subjectCode} className="bg-rose-50/40">
                                        <td className="py-2 px-3 font-sans font-bold text-slate-900">
                                          {d.subjectName}
                                        </td>
                                        <td className="py-2 px-3 text-slate-600">
                                          ĐGTX [{d.previousSnapshot?.dgtx.join(' ') || '—'}] · GK {d.previousSnapshot?.gkVal || '—'} · CK {d.previousSnapshot?.ckVal || '—'}
                                        </td>
                                        <td className="py-2 px-3 font-extrabold text-rose-800">
                                          ĐGTX [{d.incomingSnapshot.dgtx.join(' ') || '—'}] · GK {d.incomingSnapshot.gkVal || '—'} · CK {d.incomingSnapshot.ckVal || '—'}
                                        </td>
                                        <td className="py-2 px-3 font-sans text-[11px] font-bold text-rose-700">
                                          {d.status === 'VALUE_REMOVED' ? 'Thiếu/Xóa điểm cũ' : 'Sửa đổi điểm cũ'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {conflictRecords.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-red-900">
                    Sai lệch giữa Điểm nhập tay cũ và Ảnh bảng điểm trường ({conflictRecords.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    {conflictRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-slate-950">{rec.studentName}</span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">{rec.centerClass}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-bold text-blue-950">
                              {SCHOOL_SUBJECT_MAP[rec.subjectCode]?.displayName || rec.subjectCode} ({rec.semester})
                            </span>
                          </div>
                          <p className="text-xs font-medium text-amber-900">
                            {rec.conflictSummary || 'Điểm trên ảnh trường khác với bản nhập tay cũ.'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500">
                            Đang ưu tiên ảnh trường: ĐGTX [{rec.dgtx.join(' ') || '—'}] · GK {rec.gkVal || '—'} · CK {rec.ckVal || '—'} · TBM {rec.tbmVal || '—'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openReconcileModal(rec)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Eye className="w-4 h-4" />
                          <span>Mở Đối soát 3 Cột</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pendingUploads.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Ảnh bảng điểm mờ / cần Giáo viên nhập đối chiếu trực tiếp ({pendingUploads.length})
                  </h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {pendingUploads.map((item) => (
                      <div
                        key={item.id}
                        className="border border-amber-200 bg-amber-50/40 rounded-xl p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-white">
                          <img
                            src={item.evidenceImageUrl}
                            alt={`Bảng điểm ${item.studentName}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div>
                          <p className="font-bold text-slate-950">{item.studentName}</p>
                          <p className="text-slate-600">
                            {item.academicYear} · {item.semester} · Tin cậy:{' '}
                            <span className="font-mono tabular-nums">
                              {Math.round(item.confidenceOverall * 100)}%
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectStudentId(item.studentId);
                            setViewMode('CLASS_EXCEL_GRID');
                          }}
                          className="w-full min-h-[36px] px-3 py-1.5 font-bold text-blue-950 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          Mở bảng lớp để nhập đối chiếu
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {uploadSessions.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0F2942] flex items-center gap-1.5">
                    <History className="w-4 h-4 text-blue-700" />
                    Lịch sử các phiên tải ảnh bảng điểm gần đây ({uploadSessions.length})
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                          <th className="py-2 px-3 text-left font-bold">Phiên</th>
                          <th className="py-2 px-3 text-left font-bold">Học sinh</th>
                          <th className="py-2 px-3 text-left font-bold">Kỳ · Năm học</th>
                          <th className="py-2 px-3 text-left font-bold">Biến động so với phiên trước</th>
                          <th className="py-2 px-3 text-left font-bold">Trạng thái</th>
                          <th className="py-2 px-3 text-right font-bold">Thời gian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uploadSessions.slice(0, 20).map((sess) => (
                          <tr key={sess.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono tabular-nums font-extrabold text-[#0F2942]">
                              #{sess.sessionNumber}
                            </td>
                            <td className="py-2 px-3 font-bold text-slate-900">
                              {sess.studentName}{' '}
                              <span className="text-slate-500 font-normal">({sess.centerClass})</span>
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                              {sess.semester} · {sess.academicYear}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-700 font-mono tabular-nums">
                              Mới {sess.addedCount} · Bổ sung {sess.progressiveCount} · Sửa {sess.modifiedCount} · Thiếu {sess.removedCount}
                            </td>
                            <td className="py-2 px-3 font-bold text-[11px]">
                              {sess.status === 'HAS_DISCREPANCIES' ? (
                                <span className="text-rose-700">Chờ đối soát sai lệch</span>
                              ) : sess.status === 'KEEP_PREVIOUS' ? (
                                <span className="text-amber-800">Giữ phiên cũ ({sess.resolvedBy})</span>
                              ) : sess.status === 'RESOLVED' ? (
                                <span className="text-emerald-700">Đã duyệt phiên mới ({sess.resolvedBy})</span>
                              ) : (
                                <span className="text-emerald-700">Khớp hợp lệ</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-[11px] text-slate-500">
                              {sess.createdAt.slice(0, 16).replace('T', ' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* VIEW 4: CLOSED-LOOP INTERVENTION QUEUE (< 5.0 OR DROP >= 1.5) */}
      {viewMode === 'INTERVENTIONS' && (
        <div className="p-5 space-y-4">
          {interventionAlerts.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Hiện chưa có học sinh nào kích hoạt cảnh báo kèm bù (điểm &lt; 5.0 hoặc giảm ≥ 1.5 điểm).
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {interventionAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudentId(alert.studentId);
                          setViewMode('STUDENT_PROFILE');
                        }}
                        className="font-bold text-blue-950 hover:underline cursor-pointer"
                      >
                        {alert.studentName}
                      </button>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{alert.centerClass}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-bold text-slate-900">
                        {SCHOOL_SUBJECT_MAP[alert.subjectCode]?.displayName || alert.subjectCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono tabular-nums font-extrabold text-red-700">
                        {alert.triggerScore.toFixed(1)} điểm (
                        {alert.triggerReason === 'BELOW_5' ? 'Dưới 5.0' : 'Tụt ≥ 1.5 điểm'})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{alert.note}</p>
                    {(alert.suggestedExamTitle || alert.suggestedPrepTitle) && (
                      <p className="text-[11px] text-emerald-800 font-medium">
                        Đã gắn vào Checklist HS:{' '}
                        {alert.suggestedExamTitle || alert.suggestedPrepTitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {alert.status === 'OPEN' && (
                      <button
                        type="button"
                        disabled={updatingAlertId === alert.id}
                        onClick={() => void handleUpdateIntervention(alert.id, 'ASSIGNED_TO_TRA_BAI')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Giao Tổ Trả bài</span>
                      </button>
                    )}
                    {alert.status !== 'COMPLETED' ? (
                      <button
                        type="button"
                        disabled={updatingAlertId === alert.id}
                        onClick={() => void handleUpdateIntervention(alert.id, 'COMPLETED')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Hoàn thành kèm bù</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700">
                        Đã hoàn thành kèm bù
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3-COLUMN SIDE-BY-SIDE RECONCILIATION MODAL */}
      {reconcileTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Đối soát sai lệch điểm trường"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-[#0F2D52] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-blue-200 font-semibold">
                  Đối soát 3 Cột · Ưu tiên Điểm thật tại Trường
                </p>
                <h3 className="text-base font-bold truncate">
                  {reconcileTarget.studentName} ({reconcileTarget.centerClass}) —{' '}
                  {SCHOOL_SUBJECT_MAP[reconcileTarget.subjectCode]?.displayName || reconcileTarget.subjectCode}{' '}
                  ({reconcileTarget.semester})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReconcileTarget(null)}
                className="p-2 text-blue-200 hover:text-white rounded-lg cursor-pointer"
                aria-label="Đóng cửa sổ đối soát"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal 3-Column Body */}
            <div className="flex-1 overflow-y-auto p-5 grid lg:grid-cols-12 gap-5">
              {/* CỘT TRÁI (5 cols): Ảnh gốc R2 có Zoom */}
              <div className="lg:col-span-5 flex flex-col space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">1. Ảnh chụp bảng điểm thật (R2)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setZoomScale((z) => Math.max(1, Math.round((z - 0.5) * 10) / 10))}
                      className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                      aria-label="Thu nhỏ ảnh"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono tabular-nums text-[11px] px-1.5 text-slate-600">
                      {Math.round(zoomScale * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoomScale((z) => Math.min(2.5, Math.round((z + 0.5) * 10) / 10))}
                      className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                      aria-label="Phóng to ảnh"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 min-h-[280px] max-h-[460px] overflow-auto border border-slate-200 rounded-xl bg-slate-100 flex items-center justify-center p-2">
                  {reconcileTarget.evidenceImageUrl ? (
                    <img
                      src={reconcileTarget.evidenceImageUrl}
                      alt={`Ảnh bảng điểm ${reconcileTarget.studentName}`}
                      referrerPolicy="no-referrer"
                      style={{
                        transform: `scale(${zoomScale})`,
                        transformOrigin: 'top center',
                      }}
                      className="max-w-full rounded-lg transition-transform duration-150"
                    />
                  ) : (
                    <div className="text-center text-xs text-slate-500 p-6">
                      Không có ảnh đính kèm (đồng bộ qua văn bản đối chiếu).
                    </div>
                  )}
                </div>
              </div>

              {/* CỘT GIỮA (4 cols): Bảng so sánh chi tiết Cũ vs Ảnh trường */}
              <div className="lg:col-span-4 space-y-3">
                <p className="text-xs font-bold text-slate-800">
                  2. So sánh Điểm nhập tay cũ vs. Điểm ảnh trường AI đọc
                </p>
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3 font-semibold">Cột điểm</th>
                        <th className="py-2 px-3 font-semibold">Bản cũ</th>
                        <th className="py-2 px-3 font-semibold text-blue-950">Ảnh trường</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {[
                        {
                          label: 'ĐGTX',
                          oldVal: targetAuditLog?.oldPayload.dgtx.join(' ') || '—',
                          newVal: reconcileTarget.dgtx.join(' ') || '—',
                        },
                        {
                          label: 'Giữa kỳ (GK)',
                          oldVal: targetAuditLog?.oldPayload.gkVal || '—',
                          newVal: reconcileTarget.gkVal || '—',
                        },
                        {
                          label: 'Cuối kỳ (CK)',
                          oldVal: targetAuditLog?.oldPayload.ckVal || '—',
                          newVal: reconcileTarget.ckVal || '—',
                        },
                        {
                          label: 'TBM (TT 22)',
                          oldVal: targetAuditLog?.oldPayload.tbmVal || '—',
                          newVal: reconcileTarget.tbmVal || reconcileTarget.provisionalTbm || '—',
                        },
                      ].map((row) => {
                        const changed = row.oldVal !== row.newVal;
                        return (
                          <tr key={row.label} className={changed ? 'bg-amber-50/80' : ''}>
                            <td className="py-2.5 px-3 font-sans font-semibold text-slate-800">
                              {row.label}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 line-through decoration-slate-400">
                              {row.oldVal}
                            </td>
                            <td className="py-2.5 px-3 font-extrabold text-blue-950">
                              {row.newVal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {reconcileTarget.conflictSummary && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    <p className="font-bold">Tóm tắt sai lệch:</p>
                    <p className="mt-0.5">{reconcileTarget.conflictSummary}</p>
                  </div>
                )}

                {manualOverrideMode && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <p className="font-bold text-slate-900">Chỉnh sửa thủ công chính xác theo ảnh:</p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        ĐGTX (cách nhau bằng dấu cách, VD: 8 6.5 7)
                      </label>
                      <input
                        type="text"
                        value={overrideDgtx}
                        onChange={(e) => setOverrideDgtx(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 font-mono border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Giữa kỳ (GK)
                        </label>
                        <input
                          type="text"
                          value={overrideGk}
                          onChange={(e) => setOverrideGk(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Cuối kỳ (CK)
                        </label>
                        <input
                          type="text"
                          value={overrideCk}
                          onChange={(e) => setOverrideCk(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* CỘT PHẢI (3 cols): Quyết định xử lý nhanh & Giao kèm bù */}
              <div className="lg:col-span-3 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-slate-800">3. Xử lý nhanh</p>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-violet-50/70 border border-violet-200 text-xs text-violet-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignToTraBai}
                      onChange={(e) => setAssignToTraBai(e.target.checked)}
                      className="mt-0.5 rounded border-violet-400"
                    />
                    <span>
                      <strong>Giao bài kèm bù cho Tổ Trả bài</strong> và gắn đề ôn tập vào Checklist học sinh ngay sau khi duyệt.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={reconciling}
                    onClick={() => void submitReconcile('CONFIRM_SCHOOL_OCR')}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Xác nhận đúng theo ảnh trường</span>
                  </button>

                  {!manualOverrideMode ? (
                    <button
                      type="button"
                      onClick={() => setManualOverrideMode(true)}
                      className="w-full min-h-[42px] px-4 py-2 text-xs font-bold text-slate-800 bg-white border border-slate-300 hover:border-blue-900 rounded-xl cursor-pointer"
                    >
                      Sửa lại thủ công (nếu ảnh mờ)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={reconciling}
                      onClick={() => void submitReconcile('MANUAL_OVERRIDE')}
                      className="w-full min-h-[44px] px-4 py-2.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer"
                    >
                      Lưu điểm đã sửa thủ công
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                  <p className="font-semibold text-slate-800">Bảo toàn dữ liệu đối soát</p>
                  <p>
                    Bản ghi nhập tay cũ vẫn được lưu vĩnh viễn trong nhật ký <strong>score_audit_logs</strong> để đối chiếu bất cứ lúc nào.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
