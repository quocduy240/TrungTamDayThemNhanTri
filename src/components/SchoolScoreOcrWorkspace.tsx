import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SchoolScoreSemester, SchoolSubjectCode, Student } from '../types';
import {
  DEFAULT_ACADEMIC_YEAR,
  NUMERIC_SUBJECT_SPECS,
  QUALITATIVE_SUBJECT_SPECS,
  SCHOOL_SUBJECT_MAP,
} from '../lib/schoolGradebookEngine';
import { compressImageFile } from '../lib/imageOptimizer';
import {
  parseSchoolScoreOcrPreview,
  submitManualScoreEntry,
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
  commentVal: '' | 'Đ' | 'CĐ';
  confidence?: number;
}

export interface SchoolScoreOcrWorkspaceProps {
  students?: Student[];
  fixedStudent?: Student;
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
      commentVal: '' as const,
    })),
    ...QUALITATIVE_SUBJECT_SPECS.map((s) => ({
      subjectCode: s.code,
      evalType: 'QUALITATIVE' as const,
      dgtxText: '',
      gkVal: '',
      ckVal: '',
      commentVal: '' as const,
    })),
  ];
}

export const SchoolScoreOcrWorkspace: React.FC<SchoolScoreOcrWorkspaceProps> = ({
  students = [],
  fixedStudent,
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
  const [previewLocalUrl, setPreviewLocalUrl] = useState<string>('');
  const [ocrTextInput, setOcrTextInput] = useState('');
  const [showTextBackup, setShowTextBackup] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const [ocrMeta, setOcrMeta] = useState<ScoreOcrParseResponse | null>(null);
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

  function applyParsedResult(res: ScoreOcrParseResponse) {
    setOcrMeta(res);
    if (res.semester === 'HK1' || res.semester === 'HK2') {
      setSemester(res.semester);
    }
    const nextRows = buildEmptyRows();
    for (const item of res.subjects || []) {
      const code = toAppSubjectCode(item.subject_code);
      if (!code) continue;
      const target = nextRows.find((r) => r.subjectCode === code);
      if (!target) continue;
      target.confidence = item.confidence;
      if (target.evalType === 'QUALITATIVE') {
        const rating = String(item.comment_rating || '').trim().toUpperCase();
        target.commentVal = rating === 'CĐ' || rating === 'CD' ? 'CĐ' : rating === 'Đ' || rating === 'D' ? 'Đ' : '';
      } else {
        target.dgtxText = Array.isArray(item.tx_scores) ? item.tx_scores.join(' ') : '';
        target.gkVal = item.gk_score !== null && item.gk_score !== undefined ? String(item.gk_score) : '';
        target.ckVal = item.ck_score !== null && item.ck_score !== undefined ? String(item.ck_score) : '';
      }
    }
    setRows(nextRows);
    setHasParsedData(true);
  }

  async function handleFileSelect(file: File) {
    if (!activeStudent) {
      setErrorMsg('Vui lòng chọn học sinh trước khi tải ảnh bảng điểm.');
      return;
    }
    setParsing(true);
    setErrorMsg('');
    setStatusNotice('');
    try {
      const compressed = await compressImageFile(file, { maxDim: 1600, quality: 0.86 });
      setPreviewLocalUrl(compressed.dataUrl);
      const res = await parseSchoolScoreOcrPreview({
        studentId: activeStudent.id,
        academicYear,
        semester,
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
      });
      if (!res.ok) {
        setOcrMeta(res);
        setHasParsedData(true);
        setStatusNotice(
          res.error ||
            'Chưa tự động trích xuất được từ ảnh. Bạn có thể nhìn ảnh bên trái và gõ nhanh vào bảng đối chiếu bên phải rồi lưu ngay.',
        );
        return;
      }
      applyParsedResult(res);
      setStatusNotice(
        `Đã trích xuất ${res.subjects?.length || 0} môn học (Độ tin cậy ${Math.round((res.confidence_overall || 0.9) * 100)}%). Vui lòng đối chiếu với ảnh gốc trước khi bấm Xác nhận Lưu.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể phân tích ảnh bảng điểm.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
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
      applyParsedResult(res);
      setStatusNotice(`Đã tách tự động ${res.subjects?.length || 0} môn học từ văn bản. Kiểm tra lại và bấm Xác nhận Lưu.`);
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
    const entries = rows
      .map((r) => {
        if (r.evalType === 'QUALITATIVE') {
          if (!r.commentVal) return null;
          return {
            subjectCode: r.subjectCode,
            dgtx: [r.commentVal],
            gkVal: r.commentVal,
            ckVal: r.commentVal,
          };
        }
        const dgtxNums = parseDgtxScores(r.dgtxText);
        const gk = r.gkVal.trim() || null;
        const ck = r.ckVal.trim() || null;
        if (dgtxNums.length === 0 && !gk && !ck) return null;
        return {
          subjectCode: r.subjectCode,
          dgtx: dgtxNums,
          gkVal: gk,
          ckVal: ck,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (entries.length === 0) {
      setErrorMsg('Chưa có môn học nào có điểm để lưu.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await submitManualScoreEntry({
        studentId: activeStudent.id,
        academicYear,
        semester,
        sourcePriority: 'SCHOOL_OCR',
        evidenceR2Key: ocrMeta?.evidenceR2Key,
        evidenceImageUrl: ocrMeta?.evidenceImageUrl,
        entries,
      });
      const msg =
        res.verificationStatus === 'VERIFIED'
          ? `Đã lưu & xác thực ${res.savedCount} môn học cho ${activeStudent.fullName} (${semester} · ${academicYear}).`
          : `Đã gửi ${res.savedCount} môn học cho ${activeStudent.fullName} (trạng thái: Chờ thầy cô đối chiếu 1 chạm).`;
      setStatusNotice(msg);
      onNotify?.(msg);
      if (onSaved) await onSaved();
      if (onClose) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu bảng điểm.');
    } finally {
      setSaving(false);
    }
  }

  const displayImageSrc = previewLocalUrl || ocrMeta?.evidenceImageUrl || '';

  return (
    <div className="space-y-4">
      {/* Top configuration & upload strip */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#0F2942] flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-700" />
              Nhập điểm qua ảnh chụp App bảng điểm trường (Gemini Vision AI OCR)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Hỗ trợ ảnh chụp vnEdu, SMAS, CSDL Ngành. Ảnh được lưu trên Cloudflare R2 và mở chế độ đối chiếu 2 cột trước khi ghi điểm.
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
                  className="w-28 sm:w-32 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                />
                <select
                  value={activeStudent?.id || ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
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

          <div className={fixedStudent ? 'md:col-span-3 space-y-1' : 'md:col-span-2 space-y-1'}>
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Năm học</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
            >
              <option value="2026-2027">2026-2027</option>
              <option value="2025-2026">2025-2026</option>
            </select>
          </div>

          <div className={fixedStudent ? 'md:col-span-3 space-y-1' : 'md:col-span-2 space-y-1'}>
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Học kỳ</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SchoolScoreSemester)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
            >
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
            </select>
          </div>

          <div className={fixedStudent ? 'md:col-span-6 flex flex-wrap gap-2' : 'md:col-span-3 flex flex-wrap gap-2'}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileSelect(f);
              }}
            />
            <button
              type="button"
              disabled={parsing || !activeStudent}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {parsing ? 'Đang quét AI OCR...' : 'Chọn ảnh chụp App trường'}
            </button>
            <button
              type="button"
              onClick={() => setShowTextBackup((v) => !v)}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Dán chữ
            </button>
          </div>
        </div>

        {showTextBackup && (
          <div className="pt-2 border-t border-slate-200 space-y-2">
            <label className="text-[11px] font-bold text-slate-600 block">
              Hoặc dán nhanh văn bản bảng điểm (mỗi dòng: Tên môn | ĐGTX | GK | CK):
            </label>
            <textarea
              rows={3}
              value={ocrTextInput}
              onChange={(e) => setOcrTextInput(e.target.value)}
              placeholder={'Toán học | 10 8.5 | 9.0 | 9.5\nNgữ văn | 8.0 8.5 | 8.0 | 8.5\nNgoại ngữ | 9 9.5 | 9.0 | 9.2'}
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs font-mono text-slate-900"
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
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-[#0F2942] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-blue-700" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* 2-Column Side-by-Side Verification: Original Image (Left) <-> Extracted Editable Table (Right) */}
      {(hasParsedData || displayImageSrc) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Screenshot Viewer */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#0F2942] text-white flex items-center justify-between">
              <div className="text-xs font-bold truncate">
                Ảnh gốc bảng điểm trường
                {ocrMeta?.student_name ? ` · ${ocrMeta.student_name}` : ''}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                  aria-label="Thu nhỏ ảnh"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono w-10 text-center">{Math.round(zoomScale * 100)}%</span>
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
            {ocrMeta?.evidenceR2Key && (
              <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 font-mono truncate">
                R2: {ocrMeta.evidenceR2Key}
              </div>
            )}
          </div>

          {/* Right Column: Editable Extracted Circular 22 Table */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0F2942]">
                  Bảng điểm trích xuất · Đối chiếu &amp; Chỉnh sửa trước khi lưu
                </h4>
                <p className="text-[11px] text-slate-500">
                  Học sinh: <strong>{activeStudent?.fullName}</strong> ({activeStudent?.schoolClass || activeStudent?.centerClass}) · {semester} ({academicYear})
                  {viewerRole !== 'STAFF' ? ' · Sau khi lưu sẽ chuyển sang "Chờ thầy cô đối chiếu"' : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCommitScores()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Đang lưu...' : 'Xác nhận Lưu Bảng điểm'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0F2942] text-white text-[11px] uppercase">
                    <th className="py-2 px-3 text-left font-bold">Môn học</th>
                    <th className="py-2 px-2 text-left font-bold">ĐGTX (cách nhau dấu cách)</th>
                    <th className="py-2 px-2 text-center font-bold w-16">GK</th>
                    <th className="py-2 px-2 text-center font-bold w-16">CK</th>
                    <th className="py-2 px-2 text-center font-bold w-16">TBM</th>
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
                      return (
                        <tr key={r.subjectCode} className="hover:bg-blue-50/40">
                          <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                            {spec.displayName}
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              value={r.dgtxText}
                              onChange={(e) => updateRow(r.subjectCode, { dgtxText: e.target.value })}
                              placeholder="VD: 10 8.5"
                              className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono text-slate-900 focus:border-blue-700 outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={r.gkVal}
                              onChange={(e) => updateRow(r.subjectCode, { gkVal: e.target.value })}
                              placeholder="—"
                              className="w-full rounded-lg border border-slate-300 px-1.5 py-1 text-center text-xs font-mono font-bold text-slate-900 focus:border-blue-700 outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={r.ckVal}
                              onChange={(e) => updateRow(r.subjectCode, { ckVal: e.target.value })}
                              placeholder="—"
                              className="w-full rounded-lg border border-slate-300 px-1.5 py-1 text-center text-xs font-mono font-bold text-slate-900 focus:border-blue-700 outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono font-extrabold">
                            {calc.tbmOfficial !== null ? (
                              <span
                                className={
                                  calc.tbmOfficial >= 8
                                    ? 'text-emerald-700'
                                    : calc.tbmOfficial >= 6.5
                                      ? 'text-[#0F2942]'
                                      : calc.tbmOfficial >= 5
                                        ? 'text-amber-700'
                                        : 'text-rose-700'
                                }
                              >
                                {calc.tbmOfficial.toFixed(1)}
                              </span>
                            ) : calc.tbmProvisional !== null ? (
                              <span className="text-slate-400" title="Tạm tính (chưa có điểm CK)">
                                ~{calc.tbmProvisional.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Qualitative Comment Subjects */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50/70">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F2942] mb-2">
                Môn đánh giá bằng nhận xét (Đ / CĐ)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {rows
                  .filter((r) => r.evalType === 'QUALITATIVE')
                  .map((r) => (
                    <div key={r.subjectCode} className="rounded-xl border border-slate-200 bg-white p-2 space-y-1">
                      <p className="text-[11px] font-bold text-slate-800 truncate">
                        {SCHOOL_SUBJECT_MAP[r.subjectCode].displayName}
                      </p>
                      <select
                        value={r.commentVal}
                        onChange={(e) =>
                          updateRow(r.subjectCode, {
                            commentVal: e.target.value as '' | 'Đ' | 'CĐ',
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                      >
                        <option value="">Chưa có</option>
                        <option value="Đ">Đ (Đạt)</option>
                        <option value="CĐ">CĐ (Chưa đạt)</option>
                      </select>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
