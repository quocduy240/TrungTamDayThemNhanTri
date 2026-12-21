import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  History,
  ImagePlus,
  Loader2,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  GradebookUploadSessionRecord,
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolSubjectCode,
  Student,
  SubjectSessionDiff,
} from '../types';
import {
  DEFAULT_ACADEMIC_YEAR,
  NUMERIC_SUBJECT_SPECS,
  QUALITATIVE_SUBJECT_SPECS,
  SCHOOL_SUBJECT_MAP,
  type ExtractedSchoolReportPayload,
} from '../lib/schoolGradebookEngine';
import {
  analyzeGradebookSessionDiff,
  getNextSessionNumber,
  type IncomingSubjectScoreEntry,
} from '../lib/gradebookSessionDiff';
import {
  mergeExtractedGradebookPayloads,
  runClientGradebookImageOcr,
  type ClientOcrProgress,
} from '../lib/schoolReportImageOcr';
import { compressImageFile } from '../lib/imageOptimizer';
import {
  commitGradebookUploadSession,
  parseSchoolScoreOcrPreview,
  type ScoreOcrParseResponse,
} from '../lib/api';
import {
  calculateTermSubjectTbm,
  parseDgtxScores,
  toAppSubjectCode,
} from '../utils/gradeCalculator';

interface EditableOcrRow {
  subjectCode: SchoolSubjectCode;
  evalType: 'NUMERIC' | 'QUALITATIVE';
  dgtxText: string;
  gkVal: string;
  ckVal: string;
  confidence?: number;
}

interface UploadedScreenshotItem {
  id: string;
  localDataUrl: string;
  evidenceImageUrl?: string;
  evidenceR2Key?: string;
  fileName: string;
  provider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'MANUAL_EDIT';
  extracted: ExtractedSchoolReportPayload & {
    detected_academic_year?: string | null;
    has_dmt_column?: boolean;
  };
}

export interface SchoolScoreOcrWorkspaceProps {
  students?: Student[];
  fixedStudent?: Student;
  existingScores?: SchoolScoreRecord[];
  previousSessions?: GradebookUploadSessionRecord[];
  defaultAcademicYear?: string;
  defaultSemester?: SchoolScoreSemester;
  viewerRole: 'STAFF' | 'STUDENT' | 'PARENT';
  onSaved?: () => Promise<void>;
  onNotify?: (msg: string) => void;
  onClose?: () => void;
}

function buildEmptyRows(): EditableOcrRow[] {
  return [
    ...NUMERIC_SUBJECT_SPECS.map((s) => ({
      subjectCode: s.code,
      evalType: 'NUMERIC' as const,
      dgtxText: '',
      gkVal: '',
      ckVal: '',
    })),
    ...QUALITATIVE_SUBJECT_SPECS.map((s) => ({
      subjectCode: s.code,
      evalType: 'QUALITATIVE' as const,
      dgtxText: '',
      gkVal: '',
      ckVal: '',
    })),
  ];
}

function parseQualMarks(text: string): Array<'Đ' | 'CĐ'> {
  return String(text || '')
    .split(/[\s,;]+/)
    .map((t) => {
      const up = t.trim().toUpperCase();
      if (up === 'CĐ' || up === 'CD') return 'CĐ';
      if (up === 'Đ' || up === 'D') return 'Đ';
      return null;
    })
    .filter((v): v is 'Đ' | 'CĐ' => v !== null)
    .slice(0, 6);
}

function parseSingleQual(text: string): 'Đ' | 'CĐ' | null {
  const up = String(text || '').trim().toUpperCase();
  if (up === 'CĐ' || up === 'CD') return 'CĐ';
  if (up === 'Đ' || up === 'D') return 'Đ';
  return null;
}

function scorePreviewToExtractedPayload(res: ScoreOcrParseResponse): ExtractedSchoolReportPayload & {
  detected_academic_year?: string | null;
} {
  const numeric_subjects: ExtractedSchoolReportPayload['numeric_subjects'] = [];
  const qualitative_subjects: ExtractedSchoolReportPayload['qualitative_subjects'] = [];

  for (const item of res.subjects || []) {
    const code = toAppSubjectCode(item.subject_code);
    if (!code) continue;
    const spec = SCHOOL_SUBJECT_MAP[code];
    if (!spec) continue;
    if (spec.evalType === 'QUALITATIVE') {
      const dgtx =
        Array.isArray(item.dgtx_marks) && item.dgtx_marks.length > 0
          ? item.dgtx_marks
          : item.comment_rating
            ? [item.comment_rating]
            : [];
      const gk = item.gk_mark ?? item.comment_rating ?? null;
      const ck = item.ck_mark ?? null;
      const tbm = item.tbm_mark ?? null;
      if (dgtx.length > 0 || gk || ck || tbm) {
        qualitative_subjects.push({ subject_code: code, dgtx, gk, ck, tbm });
      }
    } else {
      const dgtx = Array.isArray(item.tx_scores) ? item.tx_scores : [];
      if (dgtx.length > 0 || item.gk_score !== null || item.ck_score !== null) {
        numeric_subjects.push({
          subject_code: code,
          dgtx,
          gk: item.gk_score ?? null,
          ck: item.ck_score ?? null,
          tbm: item.tbm_score ?? null,
          confidence: item.confidence,
        });
      }
    }
  }

  return {
    detected_student_name: res.student_name || null,
    detected_class: res.school_class || null,
    detected_academic_year: res.school_year || null,
    detected_semester: res.semester || null,
    confidence_overall: res.confidence_overall ?? 0.9,
    numeric_subjects,
    qualitative_subjects,
  };
}

export const SchoolScoreOcrWorkspace: React.FC<SchoolScoreOcrWorkspaceProps> = ({
  students = [],
  fixedStudent,
  existingScores = [],
  previousSessions = [],
  defaultAcademicYear = DEFAULT_ACADEMIC_YEAR,
  defaultSemester = 'HK1',
  viewerRole,
  onSaved,
  onNotify,
  onClose,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    fixedStudent?.id || students[0]?.id || '',
  );
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [semester, setSemester] = useState<SchoolScoreSemester>(defaultSemester);
  const [studentSearch, setStudentSearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [screenshots, setScreenshots] = useState<UploadedScreenshotItem[]>([]);
  const [activeScreenshotIndex, setActiveScreenshotIndex] = useState(0);
  const [ocrTextInput, setOcrTextInput] = useState('');
  const [showTextBackup, setShowTextBackup] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<ClientOcrProgress | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const [detectedMeta, setDetectedMeta] = useState<{
    studentName: string | null;
    schoolClass: string | null;
    academicYear: string | null;
    hasDmtColumn: boolean;
    confidenceOverall: number;
    provider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
  }>({
    studentName: null,
    schoolClass: null,
    academicYear: null,
    hasDmtColumn: false,
    confidenceOverall: 0.9,
    provider: 'CLIENT_TESSERACT',
  });

  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [rows, setRows] = useState<EditableOcrRow[]>(() => buildEmptyRows());
  const [hasParsedData, setHasParsedData] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  const activeStudent = useMemo(() => {
    if (fixedStudent) return fixedStudent;
    return students.find((s) => s.id === selectedStudentId) || students[0];
  }, [fixedStudent, students, selectedStudentId]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.centerClass || '').toLowerCase().includes(q) ||
        (s.schoolClass || '').toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const nextSessionNumber = useMemo(() => {
    if (!activeStudent) return 1;
    return getNextSessionNumber(previousSessions, activeStudent.code, academicYear, semester);
  }, [previousSessions, activeStudent, academicYear, semester]);

  const incomingEntries = useMemo<IncomingSubjectScoreEntry[]>(() => {
    const list: IncomingSubjectScoreEntry[] = [];
    for (const r of rows) {
      if (r.evalType === 'QUALITATIVE') {
        const dgtx = parseQualMarks(r.dgtxText);
        const gk = parseSingleQual(r.gkVal);
        const ck = parseSingleQual(r.ckVal);
        if (dgtx.length === 0 && !gk && !ck) continue;
        list.push({
          subjectCode: r.subjectCode,
          dgtx,
          gkVal: gk,
          ckVal: ck,
        });
      } else {
        const dgtx = parseDgtxScores(r.dgtxText);
        const gk = r.gkVal.trim() || null;
        const ck = r.ckVal.trim() || null;
        if (dgtx.length === 0 && !gk && !ck) continue;
        list.push({
          subjectCode: r.subjectCode,
          dgtx,
          gkVal: gk,
          ckVal: ck,
        });
      }
    }
    return list;
  }, [rows]);

  // Live Cross-Session Discrepancy Analysis BEFORE saving!
  const sessionDiffPreview = useMemo(() => {
    if (!activeStudent) return null;
    return analyzeGradebookSessionDiff({
      student: activeStudent,
      academicYear,
      semester,
      existingScores,
      incomingEntries,
      detectedStudentName: detectedMeta.studentName,
      detectedClass: detectedMeta.schoolClass,
      detectedAcademicYear: detectedMeta.academicYear,
    });
  }, [activeStudent, academicYear, semester, existingScores, incomingEntries, detectedMeta]);

  const diffBySubject = useMemo(() => {
    const map = new Map<SchoolSubjectCode, SubjectSessionDiff>();
    for (const d of sessionDiffPreview?.subjectDiffs || []) {
      map.set(d.subjectCode, d);
    }
    return map;
  }, [sessionDiffPreview]);

  const existingBySubject = useMemo(() => {
    const map = new Map<SchoolSubjectCode, SchoolScoreRecord>();
    if (!activeStudent) return map;
    for (const s of existingScores) {
      if (
        (s.studentId === activeStudent.id || s.studentCode === activeStudent.code) &&
        s.academicYear === academicYear &&
        s.semester === semester
      ) {
        map.set(s.subjectCode, s);
      }
    }
    return map;
  }, [existingScores, activeStudent, academicYear, semester]);

  function applyMergedPayload(
    merged: ExtractedSchoolReportPayload & {
      detected_academic_year?: string | null;
      has_dmt_column?: boolean;
    },
    provider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT',
  ) {
    if (merged.detected_semester === 'HK1' || merged.detected_semester === 'HK2') {
      setSemester(merged.detected_semester);
    }
    if (
      merged.detected_academic_year &&
      (merged.detected_academic_year === '2026-2027' || merged.detected_academic_year === '2025-2026')
    ) {
      setAcademicYear(merged.detected_academic_year);
    }
    setDetectedMeta({
      studentName: merged.detected_student_name || null,
      schoolClass: merged.detected_class || null,
      academicYear: merged.detected_academic_year || null,
      hasDmtColumn: Boolean(merged.has_dmt_column),
      confidenceOverall: merged.confidence_overall ?? 0.85,
      provider,
    });
    setIdentityConfirmed(false);

    const nextRows = buildEmptyRows();
    for (const item of merged.numeric_subjects || []) {
      const code = toAppSubjectCode(item.subject_code);
      if (!code) continue;
      const target = nextRows.find((r) => r.subjectCode === code);
      if (!target) continue;
      target.confidence = item.confidence;
      target.dgtxText = Array.isArray(item.dgtx) ? item.dgtx.join(' ') : '';
      target.gkVal = item.gk !== null && item.gk !== undefined ? String(item.gk) : '';
      target.ckVal = item.ck !== null && item.ck !== undefined ? String(item.ck) : '';
    }
    for (const item of merged.qualitative_subjects || []) {
      const code = toAppSubjectCode(item.subject_code);
      if (!code) continue;
      const target = nextRows.find((r) => r.subjectCode === code);
      if (!target) continue;
      target.dgtxText = Array.isArray(item.dgtx) ? item.dgtx.filter(Boolean).join(' ') : '';
      target.gkVal = item.gk ? String(item.gk) : '';
      target.ckVal = item.ck ? String(item.ck) : '';
    }

    setRows(nextRows);
    setHasParsedData(true);
  }

  async function processSingleFile(file: File): Promise<UploadedScreenshotItem> {
    const compressed = await compressImageFile(file, { maxDim: 1600, quality: 0.88 });
    let evidenceImageUrl = '';
    let evidenceR2Key = '';
    let extracted: (ExtractedSchoolReportPayload & {
      detected_academic_year?: string | null;
      has_dmt_column?: boolean;
    }) | null = null;
    let provider: UploadedScreenshotItem['provider'] = 'CLIENT_TESSERACT';

    // Step 1: Upload to R2 & try server Gemini Vision first
    setOcrProgress({
      stage: 'PREPROCESSING',
      progress: 8,
      message: `Đang tải ảnh "${file.name}" lên kho đối soát an toàn...`,
    });
    try {
      const serverRes = await parseSchoolScoreOcrPreview({
        studentId: activeStudent?.id,
        academicYear,
        semester,
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
      });
      evidenceImageUrl = serverRes.evidenceImageUrl || '';
      evidenceR2Key = serverRes.evidenceR2Key || '';

      if (serverRes.ok && Array.isArray(serverRes.subjects) && serverRes.subjects.length > 0) {
        extracted = scorePreviewToExtractedPayload(serverRes);
        provider = 'GEMINI_VISION';
      }
    } catch {
      // Fall through cleanly to local browser OCR
    }

    // Step 2: Seamless local layout-aware Tesseract OCR fallback (works with zero API keys!)
    if (!extracted) {
      const localRes = await runClientGradebookImageOcr(compressed.dataUrl, (prog) => {
        setOcrProgress(prog);
      });
      extracted = localRes.extracted;
      provider = 'CLIENT_TESSERACT';
    }

    return {
      id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      localDataUrl: compressed.dataUrl,
      evidenceImageUrl: evidenceImageUrl || undefined,
      evidenceR2Key: evidenceR2Key || undefined,
      fileName: file.name,
      provider,
      extracted,
    };
  }

  async function handleFilesSelect(fileList: FileList | File[], appendMode: boolean) {
    if (!activeStudent) {
      setErrorMsg('Vui lòng chọn học sinh trước khi tải ảnh bảng điểm.');
      return;
    }
    const files = Array.from(fileList).slice(0, 4);
    if (files.length === 0) return;

    setParsing(true);
    setErrorMsg('');
    setStatusNotice('');
    try {
      const processed: UploadedScreenshotItem[] = [];
      for (const file of files) {
        const item = await processSingleFile(file);
        processed.push(item);
      }

      const nextShots = appendMode ? [...screenshots, ...processed].slice(0, 4) : processed;
      setScreenshots(nextShots);
      setActiveScreenshotIndex(nextShots.length - 1);

      const merged = mergeExtractedGradebookPayloads(nextShots.map((s) => s.extracted));
      const mainProvider = nextShots.some((s) => s.provider === 'GEMINI_VISION')
        ? 'GEMINI_VISION'
        : 'CLIENT_TESSERACT';
      applyMergedPayload(merged, mainProvider);

      const totalFound = merged.numeric_subjects.length + merged.qualitative_subjects.length;
      const engineLabel =
        mainProvider === 'GEMINI_VISION'
          ? 'Gemini Vision AI'
          : 'OCR nhận diện cột trực tiếp trên trình duyệt';
      const dmtNote = merged.has_dmt_column
        ? ' · Đã tự động nhận diện và bỏ qua cột ĐMT (Điểm mục tiêu)'
        : '';

      if (totalFound > 0) {
        setStatusNotice(
          `Đã đọc xong ${nextShots.length} ảnh bằng ${engineLabel}: tách được ${totalFound} môn học (tin cậy ${Math.round((merged.confidence_overall || 0.85) * 100)}%)${dmtNote}. Hãy kiểm tra nhanh các ô đánh dấu trước khi lưu.`,
        );
      } else {
        setStatusNotice(
          'Ảnh đã được tải lên nhưng chưa đọc rõ chữ số trong bảng. Bạn có thể nhìn ảnh bên trái để gõ trực tiếp vào bảng bên phải rồi bấm Xác nhận Lưu.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể phân tích ảnh bảng điểm.');
      setHasParsedData(true);
    } finally {
      setParsing(false);
      setOcrProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleRescanActiveWithBrowserOcr() {
    const activeShot = screenshots[activeScreenshotIndex];
    if (!activeShot) return;
    setParsing(true);
    setErrorMsg('');
    try {
      const localRes = await runClientGradebookImageOcr(activeShot.localDataUrl, (prog) => {
        setOcrProgress(prog);
      });
      const updated = screenshots.map((s, idx) =>
        idx === activeScreenshotIndex
          ? { ...s, extracted: localRes.extracted, provider: 'CLIENT_TESSERACT' as const }
          : s,
      );
      setScreenshots(updated);
      const merged = mergeExtractedGradebookPayloads(updated.map((s) => s.extracted));
      applyMergedPayload(merged, 'CLIENT_TESSERACT');
      setStatusNotice(
        `Đã quét lại ảnh bằng bộ OCR phân tích tọa độ cột (${merged.numeric_subjects.length + merged.qualitative_subjects.length} môn có điểm).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể quét lại ảnh.');
    } finally {
      setParsing(false);
      setOcrProgress(null);
    }
  }

  function handleRemoveScreenshot(index: number) {
    const next = screenshots.filter((_, i) => i !== index);
    setScreenshots(next);
    setActiveScreenshotIndex(Math.max(0, Math.min(activeScreenshotIndex, next.length - 1)));
    if (next.length > 0) {
      const merged = mergeExtractedGradebookPayloads(next.map((s) => s.extracted));
      applyMergedPayload(merged, next[0].provider);
    }
  }

  async function handleParseTextBackup() {
    if (!activeStudent || !ocrTextInput.trim()) return;
    setParsing(true);
    setErrorMsg('');
    setStatusNotice('');
    try {
      const res = await parseSchoolScoreOcrPreview({
        studentId: activeStudent.id,
        academicYear,
        semester,
        ocrText: ocrTextInput.trim(),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Không nhận diện được định dạng văn bản bảng điểm.');
        return;
      }
      applyMergedPayload(scorePreviewToExtractedPayload(res), 'STRUCTURED_TEXT');
      setStatusNotice(
        `Đã tách tự động ${res.subjects?.length || 0} môn học từ văn bản. Kiểm tra phần đối chiếu với phiên trước rồi bấm Xác nhận Lưu.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi phân tích văn bản điểm.');
    } finally {
      setParsing(false);
    }
  }

  function updateRow(code: SchoolSubjectCode, patch: Partial<EditableOcrRow>) {
    setRows((prev) => prev.map((r) => (r.subjectCode === code ? { ...r, ...patch } : r)));
  }

  async function handleCommitScores() {
    if (!activeStudent) {
      setErrorMsg('Chưa xác định học sinh để lưu bảng điểm.');
      return;
    }
    if (incomingEntries.length === 0) {
      setErrorMsg('Chưa có môn học nào có dữ liệu điểm để lưu.');
      return;
    }
    if (sessionDiffPreview && !sessionDiffPreview.identityMatched && !identityConfirmed) {
      setErrorMsg(
        'Thông tin học sinh hoặc lớp trên ảnh khác với hồ sơ đang chọn. Vui lòng kiểm tra kỹ và tick ô xác nhận bên dưới trước khi lưu.',
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await commitGradebookUploadSession({
        studentId: activeStudent.id,
        academicYear,
        semester,
        ocrProvider: detectedMeta.provider,
        confidenceOverall: detectedMeta.confidenceOverall,
        evidenceImageUrls: screenshots.map((s) => s.evidenceImageUrl || '').filter(Boolean),
        evidenceR2Keys: screenshots.map((s) => s.evidenceR2Key || '').filter(Boolean),
        detectedStudentName: detectedMeta.studentName,
        detectedClass: detectedMeta.schoolClass,
        detectedAcademicYear: detectedMeta.academicYear,
        applyDiscrepanciesImmediately: viewerRole === 'STAFF',
        entries: incomingEntries,
      });

      setStatusNotice(res.message);
      onNotify?.(res.message);
      if (onSaved) await onSaved();
      if (onClose) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu phiên bảng điểm.');
    } finally {
      setSaving(false);
    }
  }

  const activeShot = screenshots[activeScreenshotIndex] || null;
  const displayImageSrc = activeShot?.localDataUrl || activeShot?.evidenceImageUrl || '';

  return (
    <div className="space-y-4">
      {/* Top configuration & upload bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#0F2942] flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-700 shrink-0" />
              Đọc ảnh bảng điểm tự động &amp; Đối soát sai lệch giữa các phiên (Phiên #{nextSessionNumber})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Hỗ trợ mọi mẫu ảnh chụp App trường (vnEdu, SMAS, có hoặc không có cột ĐMT, ảnh cuộn nhiều phần). Tự động so sánh với phiên trước để phát hiện sửa/thiếu điểm.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Đóng
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          {!fixedStudent && (
            <div className="md:col-span-5 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Học sinh cần đồng bộ bảng điểm
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Lọc tên / mã..."
                  className="w-28 sm:w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                />
                <select
                  value={activeStudent?.id || ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
                >
                  {filteredStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.centerClass} · {st.schoolClass || st.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={fixedStudent ? 'md:col-span-2 space-y-1' : 'md:col-span-2 space-y-1'}>
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Năm học</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
            >
              <option value="2026-2027">2026-2027</option>
              <option value="2025-2026">2025-2026</option>
            </select>
          </div>

          <div className={fixedStudent ? 'md:col-span-2 space-y-1' : 'md:col-span-2 space-y-1'}>
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Học kỳ</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SchoolScoreSemester)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
            >
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
            </select>
          </div>

          <div className={fixedStudent ? 'md:col-span-8 flex flex-wrap gap-2' : 'md:col-span-3 flex flex-wrap gap-2'}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleFilesSelect(e.target.files, screenshots.length > 0);
                }
              }}
            />
            <button
              type="button"
              disabled={parsing || !activeStudent}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2942] hover:bg-blue-900 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : screenshots.length > 0 ? <ImagePlus className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
              {parsing
                ? 'Đang quét ảnh...'
                : screenshots.length > 0
                  ? 'Thêm ảnh cuộn (Bảng 2)'
                  : 'Tải ảnh chụp bảng điểm'}
            </button>
            <button
              type="button"
              onClick={() => setShowTextBackup((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Dán chữ
            </button>
          </div>
        </div>

        {/* Live OCR Progress Indicator */}
        {parsing && ocrProgress && (
          <div className="rounded-lg border border-blue-200 bg-white px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#0F2942] flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-blue-700 animate-pulse" />
                {ocrProgress.message}
              </span>
              <span className="font-mono tabular-nums font-bold text-blue-800">{ocrProgress.progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-blue-700 transition-all duration-200"
                style={{ width: `${Math.max(5, ocrProgress.progress)}%` }}
              />
            </div>
          </div>
        )}

        {showTextBackup && (
          <div className="pt-2 border-t border-slate-200 space-y-2">
            <label className="text-[11px] font-bold text-slate-600 block">
              Hoặc dán nhanh văn bản bảng điểm (mỗi dòng: Tên môn | ĐGTX | GK | CK):
            </label>
            <textarea
              rows={3}
              value={ocrTextInput}
              onChange={(e) => setOcrTextInput(e.target.value)}
              placeholder={'Toán học | 10 8.5 | 9.0 | 9.5\nNgữ văn | 8.0 8.5 | 8.0 | 8.5\nNgoại ngữ | 4.5 6.5 | 7 | '}
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs font-mono text-slate-900"
            />
            <button
              type="button"
              disabled={parsing || !ocrTextInput.trim()}
              onClick={() => void handleParseTextBackup()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 hover:bg-blue-900 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Tách điểm vào bảng đối chiếu
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-[#0F2942] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-blue-700" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Live Cross-Session Discrepancy & Identity Guard Banner */}
      {hasParsedData && sessionDiffPreview && (
        <div className="space-y-2.5">
          {/* Identity Guard Alert */}
          {!sessionDiffPreview.identityMatched && sessionDiffPreview.identityWarning && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-extrabold">Cảnh báo sai khác thông tin học sinh trên ảnh chụp</p>
                  <p>{sessionDiffPreview.identityWarning}</p>
                </div>
              </div>
              <label className="flex items-center gap-2 pl-6 text-xs font-bold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={identityConfirmed}
                  onChange={(e) => setIdentityConfirmed(e.target.checked)}
                  className="rounded border-amber-500"
                />
                <span>
                  Tôi xác nhận ảnh này đúng là bảng điểm của học sinh {activeStudent?.fullName} ({academicYear} · {semester})
                </span>
              </label>
            </div>
          )}

          {/* Cross-Session Diff Summary Bar */}
          <div
            className={`rounded-xl border p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              sessionDiffPreview.hasDiscrepancies
                ? 'border-rose-300 bg-rose-50/90 text-rose-950'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
            }`}
          >
            <div className="space-y-1">
              <p className="font-extrabold flex items-center gap-1.5">
                {sessionDiffPreview.hasDiscrepancies ? (
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                ) : (
                  <History className="w-4 h-4 text-emerald-700 shrink-0" />
                )}
                <span>
                  Đối chiếu tự động Phiên #{nextSessionNumber} với dữ liệu phiên trước:{' '}
                  {sessionDiffPreview.summaryText}
                </span>
              </p>
              {sessionDiffPreview.hasDiscrepancies ? (
                <p className="text-[11px] text-rose-800">
                  {viewerRole === 'STAFF'
                    ? 'Giáo viên đang thao tác trực tiếp: điểm thay đổi sẽ được cập nhật và lưu vĩnh viễn bản trước/sau trong lịch sử phiên đối soát.'
                    : 'Các môn bị sửa hoặc thiếu điểm so với phiên trước sẽ được đánh dấu đỏ để Giáo viên đối chiếu với ảnh gốc — điểm cũ được bảo vệ, không bị ghi đè tự động.'}
                </p>
              ) : (
                <p className="text-[11px] text-emerald-800">
                  Không phát hiện bất thường: các điểm đã lưu ở phiên trước đều được giữ nguyên; các môn không hiện trên ảnh cuộn cũng được giữ nguyên an toàn.
                </p>
              )}
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] shrink-0">
              <span>Mới: <strong>{sessionDiffPreview.addedCount}</strong></span>
              <span>Bổ sung: <strong>{sessionDiffPreview.progressiveCount}</strong></span>
              <span className={sessionDiffPreview.discrepancyCount > 0 ? 'text-rose-700 font-extrabold' : ''}>
                Sai lệch: <strong>{sessionDiffPreview.discrepancyCount}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 2-Column Side-by-Side Verification: Original Image(s) (Left) <-> Extracted Editable Table + Live Diff (Right) */}
      {(hasParsedData || displayImageSrc) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Multi-Screenshot Viewer */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#0F2942] text-white flex items-center justify-between gap-2">
              <div className="text-xs font-bold truncate">
                Ảnh gốc ({screenshots.length})
                {detectedMeta.studentName ? ` · ${detectedMeta.studentName}` : ''}
                {detectedMeta.schoolClass ? ` (${detectedMeta.schoolClass})` : ''}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                  aria-label="Thu nhỏ ảnh"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono tabular-nums w-10 text-center">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
                  className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                  aria-label="Phóng to ảnh"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Thumbnail switcher when multiple scrolled screenshots uploaded */}
            {screenshots.length > 0 && (
              <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {screenshots.map((shot, idx) => (
                    <div
                      key={shot.id}
                      className={`inline-flex items-center gap-1 rounded border text-[11px] font-bold overflow-hidden ${
                        idx === activeScreenshotIndex
                          ? 'border-blue-700 bg-blue-50 text-[#0F2942]'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveScreenshotIndex(idx)}
                        className="px-2 py-1 cursor-pointer"
                      >
                        Ảnh {idx + 1}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveScreenshot(idx)}
                        className="px-1.5 py-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                        aria-label={`Xóa ảnh ${idx + 1}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={parsing || !activeShot}
                  onClick={() => void handleRescanActiveWithBrowserOcr()}
                  className="text-[11px] font-bold text-blue-800 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  Quét lại OCR ảnh này
                </button>
              </div>
            )}

            <div className="max-h-[540px] overflow-auto bg-slate-900/95 p-3 flex justify-center">
              {displayImageSrc ? (
                <img
                  src={displayImageSrc}
                  alt="Ảnh chụp bảng điểm trường"
                  style={{ width: `${Math.round(zoomScale * 100)}%` }}
                  className="max-w-none rounded-lg shadow-lg transition-all"
                />
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  Nhập trực tiếp từ văn bản — không có ảnh đính kèm.
                </div>
              )}
            </div>

            {activeShot?.evidenceR2Key && (
              <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 font-mono truncate">
                Lưu chứng từ R2: {activeShot.evidenceR2Key}
              </div>
            )}
          </div>

          {/* Right Column: Editable Extracted Circular 22 Table + Per-Row Cross-Session Diff */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0F2942]">
                  Bảng điểm trích xuất (Phiên #{nextSessionNumber}) · Kiểm tra &amp; Lưu
                </h4>
                <p className="text-[11px] text-slate-500">
                  Học sinh: <strong>{activeStudent?.fullName}</strong> ({activeStudent?.schoolClass || activeStudent?.centerClass}) · {semester} ({academicYear})
                </p>
              </div>
              <button
                type="button"
                disabled={saving || incomingEntries.length === 0}
                onClick={() => void handleCommitScores()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving
                  ? 'Đang lưu phiên...'
                  : sessionDiffPreview?.hasDiscrepancies
                    ? 'Lưu & Gửi đối soát sai lệch'
                    : 'Xác nhận Lưu Bảng điểm'}
              </button>
            </div>

            {/* Table 1: 8 Numeric Subjects */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FDF0E8] text-[#111827] border-b border-slate-200 text-[11px]">
                    <th className="py-2 px-3 text-left font-extrabold">Môn học</th>
                    <th className="py-2 px-2 text-left font-extrabold">ĐGTX</th>
                    <th className="py-2 px-1.5 text-center font-extrabold w-16">GK</th>
                    <th className="py-2 px-1.5 text-center font-extrabold w-16">CK</th>
                    <th className="py-2 px-2 text-center font-extrabold w-14">TBM</th>
                    <th className="py-2 px-2 text-left font-extrabold w-28">So phiên trước</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows
                    .filter((r) => r.evalType === 'NUMERIC')
                    .map((r) => {
                      const spec = SCHOOL_SUBJECT_MAP[r.subjectCode];
                      const calc = calculateTermSubjectTbm(
                        parseDgtxScores(r.dgtxText),
                        r.gkVal,
                        r.ckVal,
                      );
                      const diff = diffBySubject.get(r.subjectCode);
                      const prevRec = existingBySubject.get(r.subjectCode);
                      const isDiscrepancy =
                        diff?.status === 'VALUE_MODIFIED' || diff?.status === 'VALUE_REMOVED';

                      return (
                        <React.Fragment key={r.subjectCode}>
                          <tr
                            className={
                              isDiscrepancy
                                ? 'bg-rose-50/70'
                                : diff?.status === 'PROGRESSIVE_ADD'
                                  ? 'bg-emerald-50/40'
                                  : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                              {spec.displayName}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={r.dgtxText}
                                onChange={(e) => updateRow(r.subjectCode, { dgtxText: e.target.value })}
                                placeholder={prevRec?.dgtx.length ? `Cũ: ${prevRec.dgtx.join(' ')}` : 'VD: 8.5 9'}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-700 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="text"
                                value={r.gkVal}
                                onChange={(e) => updateRow(r.subjectCode, { gkVal: e.target.value })}
                                placeholder={prevRec?.gkVal || '—'}
                                className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-center text-xs font-mono tabular-nums font-bold text-slate-900 focus:border-blue-700 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="text"
                                value={r.ckVal}
                                onChange={(e) => updateRow(r.subjectCode, { ckVal: e.target.value })}
                                placeholder={prevRec?.ckVal || '—'}
                                className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-center text-xs font-mono tabular-nums font-bold text-slate-900 focus:border-blue-700 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono tabular-nums font-extrabold">
                              {calc.tbmOfficial !== null ? (
                                <span
                                  className={
                                    calc.tbmOfficial < 5
                                      ? 'text-rose-700'
                                      : calc.tbmOfficial >= 8
                                        ? 'text-emerald-700'
                                        : 'text-[#0F2942]'
                                  }
                                >
                                  {calc.tbmOfficial.toFixed(1)}
                                </span>
                              ) : calc.tbmProvisional !== null ? (
                                <span className="text-slate-400" title="Tạm tính (chưa có CK)">
                                  ~{calc.tbmProvisional.toFixed(1)}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-[11px] font-bold whitespace-nowrap">
                              {!diff ? (
                                prevRec ? (
                                  <span className="text-slate-400 font-normal">Giữ điểm cũ</span>
                                ) : (
                                  <span className="text-slate-300 font-normal">—</span>
                                )
                              ) : diff.status === 'NEW_SUBJECT' ? (
                                <span className="text-blue-700">Mới thêm</span>
                              ) : diff.status === 'PROGRESSIVE_ADD' ? (
                                <span className="text-emerald-700">Bổ sung hợp lệ</span>
                              ) : diff.status === 'VALUE_MODIFIED' ? (
                                <span className="text-rose-700">Sai lệch điểm!</span>
                              ) : diff.status === 'VALUE_REMOVED' ? (
                                <span className="text-rose-700">Thiếu điểm cũ!</span>
                              ) : (
                                <span className="text-slate-500 font-medium">Khớp phiên trước</span>
                              )}
                            </td>
                          </tr>
                          {isDiscrepancy && diff && (
                            <tr className="bg-rose-50/90">
                              <td colSpan={6} className="px-3 py-1.5 text-[11px] text-rose-900 font-medium">
                                <span className="font-extrabold">Chi tiết sai lệch:</span> {diff.summary}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Table 2: 4 Qualitative Subjects (full ĐGTX / GK / CK columns matching screenshots) */}
            <div className="border-t border-slate-200">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wide text-[#0F2942]">
                Bảng 2: Môn đánh giá bằng nhận xét (Đ / CĐ theo từng cột ĐGTX · GK · CK)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FDF0E8] text-[#111827] border-b border-slate-200 text-[11px]">
                      <th className="py-1.5 px-3 text-left font-extrabold">Môn học</th>
                      <th className="py-1.5 px-2 text-left font-extrabold">ĐGTX</th>
                      <th className="py-1.5 px-1.5 text-center font-extrabold w-20">GK</th>
                      <th className="py-1.5 px-1.5 text-center font-extrabold w-20">CK</th>
                      <th className="py-1.5 px-2 text-left font-extrabold w-28">So phiên trước</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows
                      .filter((r) => r.evalType === 'QUALITATIVE')
                      .map((r) => {
                        const spec = SCHOOL_SUBJECT_MAP[r.subjectCode];
                        const diff = diffBySubject.get(r.subjectCode);
                        const prevRec = existingBySubject.get(r.subjectCode);
                        const isDiscrepancy =
                          diff?.status === 'VALUE_MODIFIED' || diff?.status === 'VALUE_REMOVED';

                        return (
                          <React.Fragment key={r.subjectCode}>
                            <tr className={isDiscrepancy ? 'bg-rose-50/70' : ''}>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {spec.displayName}
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={r.dgtxText}
                                  onChange={(e) => updateRow(r.subjectCode, { dgtxText: e.target.value })}
                                  placeholder={prevRec?.dgtx.length ? `Cũ: ${prevRec.dgtx.join(' ')}` : 'Đ / CĐ'}
                                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                                />
                              </td>
                              <td className="py-1.5 px-1.5">
                                <select
                                  value={r.gkVal}
                                  onChange={(e) => updateRow(r.subjectCode, { gkVal: e.target.value })}
                                  className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-900"
                                >
                                  <option value="">—</option>
                                  <option value="Đ">Đ</option>
                                  <option value="CĐ">CĐ</option>
                                </select>
                              </td>
                              <td className="py-1.5 px-1.5">
                                <select
                                  value={r.ckVal}
                                  onChange={(e) => updateRow(r.subjectCode, { ckVal: e.target.value })}
                                  className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-900"
                                >
                                  <option value="">—</option>
                                  <option value="Đ">Đ</option>
                                  <option value="CĐ">CĐ</option>
                                </select>
                              </td>
                              <td className="py-1.5 px-2 text-[11px] font-bold whitespace-nowrap">
                                {!diff ? (
                                  prevRec ? (
                                    <span className="text-slate-400 font-normal">Giữ điểm cũ</span>
                                  ) : (
                                    <span className="text-slate-300 font-normal">—</span>
                                  )
                                ) : diff.status === 'NEW_SUBJECT' ? (
                                  <span className="text-blue-700">Mới thêm</span>
                                ) : diff.status === 'PROGRESSIVE_ADD' ? (
                                  <span className="text-emerald-700">Bổ sung</span>
                                ) : isDiscrepancy ? (
                                  <span className="text-rose-700">Sai lệch!</span>
                                ) : (
                                  <span className="text-slate-500 font-medium">Khớp</span>
                                )}
                              </td>
                            </tr>
                            {isDiscrepancy && diff && (
                              <tr className="bg-rose-50/90">
                                <td colSpan={5} className="px-3 py-1.5 text-[11px] text-rose-900 font-medium">
                                  <span className="font-extrabold">Chi tiết sai lệch:</span> {diff.summary}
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
          </div>
        </div>
      )}
    </div>
  );
};
