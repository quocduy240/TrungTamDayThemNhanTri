import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Save,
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
  parseVnScore,
  SCHOOL_SUBJECT_CATALOG,
  SCHOOL_SUBJECT_MAP,
  type ParsedExcelSheetInput,
} from '../lib/schoolGradebookEngine';
import {
  importExcelGradebookSheets,
  reconcileSchoolScoreRecord,
  saveSchoolGradebookBatch,
  updateInterventionAlertStatus,
  type WorkspacePayload,
} from '../lib/api';
import { SchoolGradebookAppView } from './SchoolGradebookAppView';

interface SchoolScoresBackendHubProps {
  workspace: WorkspacePayload;
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type HubViewMode = 'CLASS_EXCEL_GRID' | 'STUDENT_PROFILE' | 'CONFLICTS' | 'INTERVENTIONS';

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

  // Excel 1-touch import state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 3-Column Side-by-Side Reconciliation Modal state
  const [reconcileTarget, setReconcileTarget] = useState<SchoolScoreRecord | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [manualOverrideMode, setManualOverrideMode] = useState(false);
  const [overrideDgtx, setOverrideDgtx] = useState<string>('');
  const [overrideGk, setOverrideGk] = useState<string>('');
  const [overrideCk, setOverrideCk] = useState<string>('');
  const [assignToTraBai, setAssignToTraBai] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [updatingAlertId, setUpdatingAlertId] = useState<string | null>(null);

  const conflictRecords = useMemo(
    () => schoolScores.filter((s) => s.hasConflict),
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

      const res = await saveSchoolGradebookBatch({ entries });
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

  async function handleImportExcelFile(file: File) {
    setImportingExcel(true);
    setErrorMsg('');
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
      const res = await importExcelGradebookSheets({
        sheets,
        academicYear,
        semester,
      });
      await onRefresh();
      onNotify(res.summary);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xlsx.',
      );
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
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
      {/* 1. Top Action Bar: Conflict Alert + Closed-Loop Intervention Queue + 1-Touch Excel Import */}
      <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-950">
            Đồng bộ Học bạ Trường Chính quy (Thông tư 22/2021) &amp; Đối soát Sai lệch
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Ưu tiên điểm thật từ ảnh app trường · Lưu vết audit log · Tự động kích hoạt kèm bù khi điểm &lt; 5.0 hoặc tụt ≥ 1.5 điểm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('CONFLICTS')}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              conflictRecords.length + pendingUploads.length > 0
                ? 'bg-red-50 text-red-800 border-red-300 hover:bg-red-100'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">{conflictRecords.length + pendingUploads.length}</span>
            <span>Sai lệch / Ảnh chờ đối soát</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('INTERVENTIONS')}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              openInterventions.length > 0
                ? 'bg-violet-50 text-violet-900 border-violet-300 hover:bg-violet-100'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">{openInterventions.length}</span>
            <span>Học sinh &lt; 5.0 cần xếp ca kèm bù</span>
          </button>

          <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>{importingExcel ? 'Đang nạp Excel...' : 'Import Excel 1 chạm (.xlsx)'}</span>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={importingExcel}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportExcelFile(file);
              }}
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadSampleExcel}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-blue-900 rounded-lg cursor-pointer whitespace-nowrap"
            title="Tải file Excel mẫu đúng cấu trúc sổ điểm Nhân Trí 2026-2027"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Mẫu Excel</span>
          </button>
        </div>
      </div>

      {/* 2. Mode Switcher Bar */}
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('CLASS_EXCEL_GRID')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              viewMode === 'CLASS_EXCEL_GRID'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Bảng lớp kiểu Excel
          </button>
          <button
            type="button"
            onClick={() => setViewMode('STUDENT_PROFILE')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              viewMode === 'STUDENT_PROFILE'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Hồ sơ Học bạ 1 học sinh
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CONFLICTS')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              viewMode === 'CONFLICTS'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Đối soát sai lệch ({conflictRecords.length + pendingUploads.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('INTERVENTIONS')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              viewMode === 'INTERVENTIONS'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Hàng đợi kèm bù ({openInterventions.length})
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

            <button
              type="button"
              disabled={savingBatch || classStudents.length === 0}
              onClick={() => void handleSaveClassGrid()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{savingBatch ? 'Đang lưu bảng điểm...' : `Lưu bảng điểm ${selectedClass}`}</span>
            </button>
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
                          <p className="text-[11px] truncate max-w-[130px]">{st.school || ''}</p>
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

      {/* VIEW 2: SINGLE STUDENT FULL 2-TABLE SCHOOL APP PROFILE + AUDIT LOGS */}
      {viewMode === 'STUDENT_PROFILE' && focusedStudent && (
        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Chọn học sinh:</span>
              <select
                value={focusedStudent.id}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
              >
                {workspace.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.centerClass} · {st.schoolClass || st.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <SchoolGradebookAppView
            student={focusedStudent}
            schoolScores={schoolScores}
            centerPracticeScores={workspace.centerPracticeScores || []}
            legacyScores={workspace.scores || []}
            auditLogs={auditLogs}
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

      {/* VIEW 3: CONFLICTS & PENDING MANUAL REVIEW QUEUE */}
      {viewMode === 'CONFLICTS' && (
        <div className="p-5 space-y-5">
          {conflictRecords.length === 0 && pendingUploads.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-700" />
              <p className="font-bold">Tuyệt vời! Hiện không có sai lệch điểm trường nào cần đối soát.</p>
              <p className="text-emerald-800">
                Khi học sinh hoặc phụ huynh tải ảnh bảng điểm trường có điểm khác bản nhập tay cũ, hệ thống sẽ tự động báo tại đây kèm ảnh gốc R2.
              </p>
            </div>
          ) : (
            <>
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
