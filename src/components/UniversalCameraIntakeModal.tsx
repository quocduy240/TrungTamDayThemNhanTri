import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardType,
  CloudOff,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ScanText,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  analyzeVisionDocument,
  apiRequest,
  publishAndAssignExam,
  saveSyncedSchoolSchedule,
  uploadMediaImage,
} from '../lib/api';
import {
  readSpreadsheetFileToCsvText,
  runClientWasmOcr,
  type WasmOcrProgress,
} from '../lib/clientWasmOcr';
import { buildDeterministicCsvTemplate } from '../lib/deterministicCore';
import { scanExamDocumentPhoto, type ScannedDocumentResult } from '../lib/documentScanner';
import {
  enqueueOfflineCapture,
  flushOfflineCaptureQueue,
  readOfflineCaptureQueue,
} from '../lib/offlineCaptureQueue';
import {
  detectTimetableConflicts,
  formatDayOfWeekVn,
} from '../lib/unifiedSyncEngine';
import { ModuleQuickGuideBar } from './ModuleQuickGuideBar';
import type {
  AuthUser,
  SchoolScheduleItem,
  Student,
  TimetableSlot,
  VisionAnalysisMode,
} from '../types';

type IntakeSourceTab = 'PHOTO_OCR' | 'CSV_EXCEL' | 'RAW_TEXT';

interface ScoreExtraction {
  score: number | null;
  maxScore: number;
  subject: string;
  examType: '15_PHUT' | '1_TIET' | 'GIUA_KY' | 'CUOI_KY' | 'KIEM_TRA_KHAC';
  examDate: string;
  studentNameHint: string;
  teacherComment: string;
  weakTopics: string[];
  confidence: number;
  verificationHint: string;
}

interface ExamQuestionDraft {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ExamDigitizeExtraction {
  title: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  questions: ExamQuestionDraft[];
  confidence: number;
}

interface TimetableEntryDraft {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  kind: 'CLASS' | 'EXAM';
  examDate: string;
  room: string;
  note: string;
}

interface TimetableExtraction {
  schoolNameHint: string;
  entries: TimetableEntryDraft[];
  confidence: number;
}

export interface UniversalCameraIntakeModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: AuthUser;
  students: Student[];
  timetable: TimetableSlot[];
  initialMode?: VisionAnalysisMode;
  defaultStudentId?: string;
  enableOptionalAiBoost?: boolean;
  onSynced?: () => Promise<void> | void;
}

export const UniversalCameraIntakeModal: React.FC<UniversalCameraIntakeModalProps> = ({
  open,
  onClose,
  currentUser,
  students,
  timetable,
  initialMode = 'SCORE_PAPER',
  defaultStudentId,
  enableOptionalAiBoost = false,
  onSynced,
}) => {
  const isStaff =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'MANAGER' ||
    currentUser.role === 'TEACHER';

  const [mode, setMode] = useState<VisionAnalysisMode>(initialMode);
  const [inputTab, setInputTab] = useState<IntakeSourceTab>('PHOTO_OCR');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    defaultStudentId || currentUser.linkedStudentId || students[0]?.id || '',
  );
  const [photos, setPhotos] = useState<ScannedDocumentResult[]>([]);
  const [r2ProofUrl, setR2ProofUrl] = useState<string | undefined>(undefined);
  const [ocrTextBuffer, setOcrTextBuffer] = useState<string>('');
  const [rawPasteText, setRawPasteText] = useState<string>('');
  const [csvFileName, setCsvFileName] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<WasmOcrProgress | null>(null);
  const [lastEngineLabel, setLastEngineLabel] = useState<string>('');
  const [zoomed, setZoomed] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(() =>
    readOfflineCaptureQueue().length,
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  // Mode 1: Score draft
  const [scoreValue, setScoreValue] = useState<string>('');
  const [scoreSubject, setScoreSubject] = useState<string>('Toán');
  const [scoreExamType, setScoreExamType] = useState<ScoreExtraction['examType']>('15_PHUT');
  const [scoreExamDate, setScoreExamDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [scoreComment, setScoreComment] = useState<string>('');
  const [scoreWeakTopics, setScoreWeakTopics] = useState<string[]>([]);
  const [scoreHint, setScoreHint] = useState<string>('');
  const [confidence, setConfidence] = useState<number | null>(null);

  // Mode 2: Exam digitize draft
  const [examTitle, setExamTitle] = useState<string>('');
  const [examSubject, setExamSubject] = useState<string>('Toán');
  const [examGrade, setExamGrade] = useState<number>(9);
  const [examDuration, setExamDuration] = useState<number>(45);
  const [examTargetClass, setExamTargetClass] = useState<string>('');
  const [examDueDate, setExamDueDate] = useState<string>(
    new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
  );
  const [examQuestions, setExamQuestions] = useState<ExamQuestionDraft[]>([]);

  // Mode 3: School timetable draft
  const [scheduleEntries, setScheduleEntries] = useState<TimetableEntryDraft[]>([]);

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const spreadsheetRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(defaultStudentId || currentUser.linkedStudentId || students[0].id);
    }
  }, [students, defaultStudentId, currentUser.linkedStudentId, selectedStudentId]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const st of students) if (st.centerClass) set.add(st.centerClass);
    for (const sl of timetable) if (sl.centerClass) set.add(sl.centerClass);
    return Array.from(set).sort();
  }, [students, timetable]);

  useEffect(() => {
    if (!examTargetClass && classOptions.length > 0) {
      setExamTargetClass(classOptions[0]);
    }
  }, [classOptions, examTargetClass]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushOfflineCaptureQueue().then((res) => {
        setOfflineQueueCount(res.remainingCount);
        if (res.syncedCount > 0) {
          setSuccessMsg(`Đã tự động đồng bộ ${res.syncedCount} mục chụp khi mất mạng lên máy chủ.`);
          void onSynced?.();
        }
      });
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueueChange = () => setOfflineQueueCount(readOfflineCaptureQueue().length);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('nhantri:offline-queue-changed', handleQueueChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('nhantri:offline-queue-changed', handleQueueChange);
    };
  }, [onSynced]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || students[0],
    [students, selectedStudentId],
  );

  const liveScheduleConflicts = useMemo(() => {
    if (!activeStudent || scheduleEntries.length === 0) return [];
    const draftItems: SchoolScheduleItem[] = scheduleEntries.map((e, i) => ({
      id: `preview-${i}`,
      studentId: activeStudent.id,
      studentName: activeStudent.fullName,
      dayOfWeek: e.dayOfWeek,
      startTime: e.startTime,
      endTime: e.endTime,
      subject: e.subject,
      kind: e.kind,
      examDate: e.examDate || undefined,
      room: e.room || undefined,
      note: e.note || undefined,
      createdAt: new Date().toISOString(),
    }));
    return detectTimetableConflicts(draftItems, timetable, activeStudent.centerClass);
  }, [activeStudent, scheduleEntries, timetable]);

  if (!open) return null;

  const applyExtractedResult = (
    res: {
      result: ScoreExtraction | ExamDigitizeExtraction | TimetableExtraction;
      uploadedImageUrl?: string;
      engine?: string;
    },
    sourceSummary: string,
  ) => {
    if (res.uploadedImageUrl) {
      setR2ProofUrl(res.uploadedImageUrl);
    }
    const engineName =
      res.engine === 'DETERMINISTIC_CSV_PARSER'
        ? 'Đọc từ tệp bảng tính Excel'
        : res.engine === 'OPTIONAL_AI_VISION_BOOST'
          ? 'Đọc bổ sung chữ viết tay'
          : 'Đọc tự động từ ảnh chụp';
    setLastEngineLabel(engineName);

    if (mode === 'SCORE_PAPER') {
      const data = res.result as ScoreExtraction;
      setScoreValue(data.score !== null ? String(data.score) : '');
      setScoreSubject(data.subject || 'Toán');
      setScoreExamType(data.examType || '15_PHUT');
      if (data.examDate) setScoreExamDate(data.examDate);
      setScoreComment(data.teacherComment || '');
      setScoreWeakTopics(data.weakTopics || []);
      setScoreHint(data.verificationHint || '');
      setConfidence(data.confidence);
      setSuccessMsg(`${sourceSummary}. Vui lòng đối chiếu nhanh rồi bấm Xác nhận lưu.`);
    } else if (mode === 'EXAM_DIGITIZE') {
      const data = res.result as ExamDigitizeExtraction;
      setExamTitle(data.title || 'Đề kiểm tra số hóa chuẩn GDPT 2018');
      setExamSubject(data.subject || 'Toán');
      setExamGrade(data.grade || 9);
      setExamDuration(data.durationMinutes || 45);
      setExamQuestions(data.questions || []);
      setConfidence(data.confidence);
      setSuccessMsg(
        `${sourceSummary}: đã bóc tách ${data.questions.length} câu hỏi chuẩn GDPT 2018. Kiểm tra nhanh rồi phát cho lớp.`,
      );
    } else {
      const data = res.result as TimetableExtraction;
      setScheduleEntries(data.entries || []);
      setConfidence(data.confidence);
      setSuccessMsg(`${sourceSummary}: đã trích xuất ${data.entries.length} khung giờ & lịch thi.`);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setR2ProofUrl(undefined);
    setScanningPhoto(true);
    try {
      const files = Array.from(fileList).slice(0, mode === 'EXAM_DIGITIZE' ? 4 : 2);
      const scannedList: ScannedDocumentResult[] = [];
      for (const file of files) {
        const res = await scanExamDocumentPhoto(file, {
          maxDim: mode === 'EXAM_DIGITIZE' ? 1650 : 1450,
          quality: 0.72,
          mode: mode === 'SCHOOL_TIMETABLE' ? 'GRAYSCALE_OCR' : 'BW_OCR',
        });
        scannedList.push(res);
      }
      setPhotos((prev) => [...prev, ...scannedList].slice(0, 4));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh chụp.');
    } finally {
      setScanningPhoto(false);
    }
  };

  const handleScanWasmOcr = async () => {
    if (photos.length === 0) {
      setErrorMsg('Vui lòng chụp hoặc chọn ít nhất 1 ảnh trước khi đọc nội dung.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setAnalyzing(true);
    setOcrProgress({ status: 'Đang đọc chữ và số trên ảnh chụp...', progress: 5 });
    try {
      const chunks: string[] = [];
      for (let idx = 0; idx < photos.length; idx += 1) {
        const pagePrefix = photos.length > 1 ? `Trang ${idx + 1}/${photos.length}: ` : '';
        const ocr = await runClientWasmOcr(photos[idx].dataUrl, (p) => {
          setOcrProgress({
            status: `${pagePrefix}${p.status}`,
            progress: Math.round(((idx + p.progress / 100) / photos.length) * 100),
          });
        });
        if (ocr.text.trim()) chunks.push(ocr.text.trim());
      }
      const combinedText = chunks.join('\n\n');
      setOcrTextBuffer(combinedText);

      const contextHint = activeStudent
        ? `Học sinh ${activeStudent.fullName}, khối ${activeStudent.grade}, lớp ${activeStudent.centerClass}`
        : undefined;
      const res = await analyzeVisionDocument<
        ScoreExtraction | ExamDigitizeExtraction | TimetableExtraction
      >({
        mode,
        ocrText: combinedText,
        images: photos.slice(0, 1).map((p) => ({ dataUrl: p.dataUrl, mimeType: p.mimeType })),
        contextHint,
        useOptionalAi: false,
      });
      applyExtractedResult(
        res,
        res.uploadedImageUrl
          ? 'Đã đọc nội dung từ ảnh và lưu ảnh bài thi thành công'
          : 'Đã đọc nội dung từ ảnh và tự điền vào biểu mẫu',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Chưa đọc rõ chữ trên ảnh này. Bạn có thể chuyển sang tab Bảng Excel, Dán nội dung hoặc nhập trực tiếp bên phải.',
      );
    } finally {
      setAnalyzing(false);
      setOcrProgress(null);
    }
  };

  const handleAnalyzeOptionalAiBoost = async () => {
    if (photos.length === 0) {
      setErrorMsg('Vui lòng chụp hoặc chọn ảnh trước.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setAnalyzing(true);
    try {
      const contextHint = activeStudent
        ? `Học sinh ${activeStudent.fullName}, khối ${activeStudent.grade}, lớp ${activeStudent.centerClass}`
        : undefined;
      const res = await analyzeVisionDocument<
        ScoreExtraction | ExamDigitizeExtraction | TimetableExtraction
      >({
        mode,
        ocrText: ocrTextBuffer || undefined,
        images: photos.map((p) => ({ dataUrl: p.dataUrl, mimeType: p.mimeType })),
        contextHint,
        useOptionalAi: true,
      });
      applyExtractedResult(res, 'Đã đối chiếu bổ sung chữ viết tay');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Chưa thể đọc bổ sung lúc này. Bạn vẫn có thể sửa nhanh thông tin ở khung bên phải.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReparseTextBuffer = async (textToParse: string, label: string) => {
    const cleaned = textToParse.trim();
    if (!cleaned) {
      setErrorMsg('Vui lòng dán nội dung văn bản trước khi bóc tách.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setAnalyzing(true);
    try {
      const contextHint = activeStudent
        ? `Học sinh ${activeStudent.fullName}, khối ${activeStudent.grade}, lớp ${activeStudent.centerClass}`
        : undefined;
      const res = await analyzeVisionDocument<
        ScoreExtraction | ExamDigitizeExtraction | TimetableExtraction
      >({
        mode,
        rawText: cleaned,
        contextHint,
        useOptionalAi: false,
      });
      applyExtractedResult(res, label);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể bóc tách văn bản.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csvContent = buildDeterministicCsvTemplate(mode);
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      mode === 'EXAM_DIGITIZE'
        ? 'mau-de-thi-nhantri.csv'
        : mode === 'SCHOOL_TIMETABLE'
          ? 'mau-tkb-truong-nhantri.csv'
          : 'mau-bang-diem-nhantri.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSpreadsheetSelected = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setAnalyzing(true);
    setCsvFileName(file.name);
    try {
      const csvText = await readSpreadsheetFileToCsvText(file);
      const contextHint = activeStudent
        ? `Học sinh ${activeStudent.fullName}, khối ${activeStudent.grade}, lớp ${activeStudent.centerClass}`
        : undefined;
      const res = await analyzeVisionDocument<
        ScoreExtraction | ExamDigitizeExtraction | TimetableExtraction
      >({
        mode,
        csvText,
        contextHint,
        useOptionalAi: false,
      });
      applyExtractedResult(res, `Đã nhập chuẩn xác từ tệp ${file.name}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không đọc được tệp bảng tính. Vui lòng dùng tệp .csv hoặc .xlsx theo mẫu chuẩn.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveScore = async () => {
    if (!activeStudent) {
      setErrorMsg('Vui lòng chọn học sinh.');
      return;
    }
    const parsedScore = Number(scoreValue.replace(',', '.'));
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 10) {
      setErrorMsg('Vui lòng nhập điểm hợp lệ từ 0 đến 10.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    const combinedNote = [
      scoreComment.trim(),
      scoreWeakTopics.length > 0 ? `Chủ điểm cần ôn: ${scoreWeakTopics.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    if (!isOnline) {
      enqueueOfflineCapture({
        kind: 'SCORE',
        id: `off-sc-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        studentId: activeStudent.id,
        studentName: activeStudent.fullName,
        subject: scoreSubject,
        examName: `Bài kiểm tra ${scoreSubject} (Kèm ảnh chụp)`,
        examType: scoreExamType,
        score: parsedScore,
        date: scoreExamDate,
        note: combinedNote,
        photoDataUrl: photos[0]?.dataUrl,
      });
      setOfflineQueueCount(readOfflineCaptureQueue().length);
      setSuccessMsg('Đang mất mạng — đã lưu tạm trên máy và sẽ tự đồng bộ ngay khi có kết nối.');
      setSaving(false);
      return;
    }

    try {
      let uploadedUrl = r2ProofUrl;
      if (!uploadedUrl && photos[0]?.dataUrl) {
        try {
          const up = await uploadMediaImage(
            photos[0].dataUrl,
            photos[0].mimeType,
            `score-${activeStudent.code}-${Date.now()}.jpg`,
          );
          uploadedUrl = up.url;
          setR2ProofUrl(up.url);
        } catch {
          // Non-fatal fallback
        }
      }
      await apiRequest('/api/v1/scores', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeStudent.id,
          subject: scoreSubject,
          examName: `Bài kiểm tra ${scoreSubject} (Kèm ảnh chụp)`,
          examType: scoreExamType,
          score: parsedScore,
          date: scoreExamDate,
          aiFeedback: combinedNote || 'Đã nhập điểm kèm ảnh bài kiểm tra.',
          photoUrl: uploadedUrl,
          inputMethod: 'SMART_PHOTO_AI',
          verificationStatus: isStaff ? 'VERIFIED' : 'PENDING_VERIFY',
        }),
      });
      setSuccessMsg(
        isStaff
          ? `Đã lưu & xác thực điểm ${parsedScore}/10 môn ${scoreSubject} cho ${activeStudent.fullName} — đồng bộ tức thời sang Phụ huynh!`
          : `Đã gửi ảnh bài kiểm tra (${parsedScore}/10) vào hàng đợi duyệt 1 chạm của Giáo viên bộ môn!`,
      );
      await onSynced?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu điểm lúc này.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishExam = async () => {
    if (!isStaff) {
      setErrorMsg('Chức năng phát đề trực tiếp cho cả lớp chỉ dành cho Giáo viên và Quản trị.');
      return;
    }
    if (examQuestions.length === 0) {
      setErrorMsg('Cần ít nhất 1 câu hỏi để lưu kho đề & phát cho lớp.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await publishAndAssignExam({
        title: examTitle || `Đề luyện ${examSubject} lớp ${examGrade}`,
        subject: examSubject,
        grade: examGrade,
        durationMinutes: examDuration,
        questions: examQuestions,
        targetClass: examTargetClass || undefined,
        dueDate: examDueDate,
        sourceType: 'CAMERA_AI_DIGITIZED',
      });
      setSuccessMsg(
        res.assignment
          ? `Đã lưu đề "${res.exam.title}" và phát trực tiếp cho cả lớp ${res.assignment.targetClass} (Hạn ${res.assignment.dueDate})!`
          : `Đã lưu đề "${res.exam.title}" vào Ngân hàng đề GDPT 2018!`,
      );
      await onSynced?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể phát đề cho lớp.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchoolSchedule = async () => {
    if (!activeStudent) {
      setErrorMsg('Vui lòng chọn học sinh.');
      return;
    }
    if (scheduleEntries.length === 0) {
      setErrorMsg('Chưa có khung giờ nào. Hãy chụp ảnh TKB, chọn tệp Excel hoặc bấm "Thêm dòng lịch".');
      return;
    }
    setSaving(true);
    setErrorMsg(null);

    if (!isOnline) {
      enqueueOfflineCapture({
        kind: 'SCHOOL_SCHEDULE',
        id: `off-sch-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        studentId: activeStudent.id,
        studentName: activeStudent.fullName,
        entries: scheduleEntries,
        photoDataUrl: photos[0]?.dataUrl,
      });
      setOfflineQueueCount(readOfflineCaptureQueue().length);
      setSuccessMsg('Đang mất mạng — đã lưu tạm TKB trường vào hàng đợi Offline và sẽ tự đồng bộ khi có kết nối.');
      setSaving(false);
      return;
    }

    try {
      let uploadedUrl = r2ProofUrl;
      if (!uploadedUrl && photos[0]?.dataUrl) {
        try {
          const up = await uploadMediaImage(
            photos[0].dataUrl,
            photos[0].mimeType,
            `tkb-school-${activeStudent.code}-${Date.now()}.jpg`,
          );
          uploadedUrl = up.url;
          setR2ProofUrl(up.url);
        } catch {
          // non-fatal
        }
      }
      const res = await saveSyncedSchoolSchedule({
        studentId: activeStudent.id,
        sourcePhotoUrl: uploadedUrl,
        entries: scheduleEntries,
      });
      setSuccessMsg(
        `Đã đồng bộ ${res.savedCount} mục TKB trường của ${activeStudent.fullName}: ${res.conflictsCount} cảnh báo trùng lịch, ${res.upcomingExamsCount} lịch thi sắp tới đã gửi Giáo viên!`,
      );
      await onSynced?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đồng bộ TKB trường.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Chụp ảnh và nhập liệu nhanh 3-trong-1"
    >
      <div className="bg-white w-full max-w-5xl rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-950 truncate">
              Chụp ảnh &amp; Nhập liệu nhanh 3-trong-1
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chụp ảnh bài thi, tải bảng Excel có sẵn hoặc dán tin nhắn từ Zalo để điền nhanh sổ điểm, đề thi và TKB trường.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {offlineQueueCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  void flushOfflineCaptureQueue().then((r) => {
                    setOfflineQueueCount(r.remainingCount);
                    if (r.syncedCount > 0) {
                      setSuccessMsg(`Đã đồng bộ ${r.syncedCount} mục từ hàng đợi Offline.`);
                      void onSynced?.();
                    }
                  });
                }}
                className="min-h-[36px] px-3 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Chờ đồng bộ ({offlineQueueCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => {
                setMode('SCORE_PAPER');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'SCORE_PAPER'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1. Bài kiểm tra -&gt; Sổ điểm
            </button>
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setMode('EXAM_DIGITIZE');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'EXAM_DIGITIZE'
                    ? 'bg-white text-blue-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2. Đề thi -&gt; Giao cả lớp
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode('SCHOOL_TIMETABLE');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'SCHOOL_TIMETABLE'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3. TKB &amp; Lịch thi trường
            </button>
          </div>

          {!isOnline && (
            <div className="text-xs font-medium text-amber-800 inline-flex items-center gap-1.5">
              <CloudOff className="w-4 h-4 shrink-0" />
              <span>Chế độ Offline — dữ liệu sẽ tự đồng bộ khi có mạng</span>
            </div>
          )}
        </div>

        {/* Body: Side-by-Side Verification Layout */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mb-4">
            <ModuleQuickGuideBar
              guideId="camera-intake-modal"
              title="Nhập nhanh chỉ trong 3 bước"
              steps={[
                {
                  step: '01',
                  label: 'Chọn nguồn đưa vào',
                  hint: 'Chụp ảnh giấy bài thi/TKB, chọn tệp Excel hoặc dán tin nhắn từ nhóm lớp.',
                },
                {
                  step: '02',
                  label: 'Bấm Đọc nội dung tự động',
                  hint: 'Hệ thống tự điền điểm, câu hỏi hoặc khung giờ học sang cột bên phải.',
                },
                {
                  step: '03',
                  label: 'Đối chiếu & Xác nhận lưu',
                  hint: 'Kiểm tra lại con số cho chính xác rồi bấm nút Lưu để đồng bộ ngay.',
                },
              ]}
            />
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: 3 Input Sources (Photo, Excel, Paste Text) */}
            <div className="lg:col-span-5 space-y-3">
              {/* Source Channel Switcher */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setInputTab('PHOTO_OCR')}
                  className={`min-h-[38px] px-2 text-[11px] font-semibold rounded-md inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    inputTab === 'PHOTO_OCR'
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Chụp ảnh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('CSV_EXCEL')}
                  className={`min-h-[38px] px-2 text-[11px] font-semibold rounded-md inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    inputTab === 'CSV_EXCEL'
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Bảng Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('RAW_TEXT')}
                  className={`min-h-[38px] px-2 text-[11px] font-semibold rounded-md inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    inputTab === 'RAW_TEXT'
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardType className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Dán chữ</span>
                </button>
              </div>

              {/* SOURCE 1: Photo Capture + Client-Side WASM OCR + R2 Proof */}
              {inputTab === 'PHOTO_OCR' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={cameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple={mode === 'EXAM_DIGITIZE'}
                      className="hidden"
                      onChange={(e) => {
                        void handleFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={galleryRef}
                      type="file"
                      accept="image/*"
                      multiple={mode === 'EXAM_DIGITIZE'}
                      className="hidden"
                      onChange={(e) => {
                        void handleFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={scanningPhoto}
                      onClick={() => cameraRef.current?.click()}
                      className="flex-1 min-h-[44px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      {scanningPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      <span>Mở Camera chụp</span>
                    </button>
                    <button
                      type="button"
                      disabled={scanningPhoto}
                      onClick={() => galleryRef.current?.click()}
                      className="min-h-[44px] px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Chọn ảnh</span>
                    </button>
                  </div>

                  {photos.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                      <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center justify-between text-xs text-slate-600">
                        <span className="font-mono-num">
                          {photos.length} ảnh ({photos.reduce((s, p) => s + p.compressedKB, 0)} KB)
                          {r2ProofUrl ? ' · Đã lưu ảnh' : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setZoomed((z) => !z)}
                            className="text-blue-900 font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            {zoomed ? (
                              <ZoomOut className="w-3.5 h-3.5" />
                            ) : (
                              <ZoomIn className="w-3.5 h-3.5" />
                            )}
                            <span>{zoomed ? 'Thu gọn' : 'Phóng to soi'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPhotos([]);
                              setR2ProofUrl(undefined);
                              setOcrTextBuffer('');
                            }}
                            className="text-red-700 font-medium cursor-pointer"
                          >
                            Xóa ảnh
                          </button>
                        </div>
                      </div>
                      <div className={`p-2 overflow-auto ${zoomed ? 'max-h-[420px]' : 'max-h-[260px]'}`}>
                        <div className="space-y-2">
                          {photos.map((p, idx) => (
                            <img
                              key={`${p.imageHash}-${idx}`}
                              src={p.dataUrl}
                              alt={`Ảnh tài liệu ${idx + 1}`}
                              className={`rounded-lg border border-slate-200 bg-white ${
                                zoomed ? 'w-[160%] max-w-none' : 'w-full h-auto object-contain'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/70 space-y-2">
                      <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-semibold text-slate-800">
                        {mode === 'SCORE_PAPER'
                          ? 'Chụp thẳng trang bài kiểm tra có rõ điểm số & môn học'
                          : mode === 'EXAM_DIGITIZE'
                            ? 'Chụp từ 1 đến 4 trang đề thi in rõ chữ để hệ thống tự đọc'
                            : 'Chụp tờ TKB ở trường hoặc ảnh chụp màn hình nhóm lớp'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Đặt tờ giấy phẳng, đủ ánh sáng để hệ thống nhận diện nhanh và lưu ảnh đính kèm gọn gàng.
                      </p>
                    </div>
                  )}

                  {ocrProgress && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-blue-950">
                        <span className="truncate">{ocrProgress.status}</span>
                        <span className="font-mono-num shrink-0 ml-2">{ocrProgress.progress}%</span>
                      </div>
                      <div className="h-1.5 bg-blue-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-900 transition-all duration-200"
                          style={{ width: `${Math.max(4, ocrProgress.progress)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={analyzing || photos.length === 0}
                    onClick={handleScanWasmOcr}
                    className="w-full min-h-[44px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {analyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ScanText className="w-4 h-4" />
                    )}
                    <span>
                      {analyzing
                        ? 'Đang đọc nội dung từ ảnh...'
                        : 'Đọc chữ từ ảnh & Tự điền biểu mẫu'}
                    </span>
                  </button>

                  {enableOptionalAiBoost && isOnline && photos.length > 0 && (
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={handleAnalyzeOptionalAiBoost}
                      className="w-full min-h-[40px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Đọc tăng cường cho chữ viết tay khó (Tùy chọn)</span>
                    </button>
                  )}

                  {ocrTextBuffer && (
                    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Nội dung đọc từ ảnh (có thể sửa nhanh)
                        </span>
                        <button
                          type="button"
                          disabled={analyzing}
                          onClick={() =>
                            void handleReparseTextBuffer(ocrTextBuffer, 'Đã cập nhật lại từ nội dung vừa chỉnh sửa')
                          }
                          className="text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                        >
                          Cập nhật lại
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={ocrTextBuffer}
                        onChange={(e) => setOcrTextBuffer(e.target.value)}
                        className="w-full p-2 text-[11px] font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* SOURCE 2: Excel Import + 1-Click Standard Template */}
              {inputTab === 'CSV_EXCEL' && (
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/80 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Nhập nhanh từ tệp bảng tính Excel (.xlsx)
                    </p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Tải mẫu bảng tính có sẵn tiêu đề tiếng Việt, điền thông tin rồi chọn tệp để hệ thống tự nạp chính xác.
                    </p>
                  </div>

                  <input
                    ref={spreadsheetRef}
                    type="file"
                    accept=".csv,.tsv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => {
                      void handleSpreadsheetSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="flex-1 min-h-[42px] px-3 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tải tệp mẫu</span>
                    </button>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => spreadsheetRef.current?.click()}
                      className="flex-1 min-h-[42px] px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {analyzing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="w-4 h-4" />
                      )}
                      <span>Chọn tệp Excel</span>
                    </button>
                  </div>

                  {csvFileName && (
                    <p className="text-[11px] text-emerald-800 font-medium">
                      Tệp vừa đọc: {csvFileName}
                    </p>
                  )}
                </div>
              )}

              {/* SOURCE 3: Raw Text Paste (Zalo / Word / PDF) */}
              {inputTab === 'RAW_TEXT' && (
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/80 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Dán nội dung từ Zalo, Word hoặc PDF
                    </p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {mode === 'EXAM_DIGITIZE'
                        ? 'Hỗ trợ định dạng: Câu 1: ... A. ... B. ... C. ... D. ... Đáp án: B'
                        : mode === 'SCHOOL_TIMETABLE'
                          ? 'Ví dụ mỗi dòng: Thứ 2 07:15-08:45 Toán | Thứ 5 09:00-10:30 Thi Giữa kỳ Văn 20/05'
                          : 'Ví dụ: Môn Toán - Kiểm tra 1 tiết - Điểm: 8.75 - Ngày 15/04/2026 - Nhận xét: Trình bày sạch đẹp'}
                    </p>
                  </div>
                  <textarea
                    rows={7}
                    value={rawPasteText}
                    onChange={(e) => setRawPasteText(e.target.value)}
                    placeholder="Dán nội dung tại đây..."
                    className="w-full p-3 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={analyzing || !rawPasteText.trim()}
                    onClick={() =>
                      void handleReparseTextBuffer(rawPasteText, 'Đã điền nhanh dữ liệu từ nội dung dán vào')
                    }
                    className="w-full min-h-[42px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {analyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ScanText className="w-4 h-4" />
                    )}
                    <span>Tự động điền vào biểu mẫu</span>
                  </button>
                </div>
              )}

              {(confidence !== null || lastEngineLabel) && (
                <div className="text-[11px] text-slate-500 space-y-0.5 border-t border-slate-200 pt-2">
                  {lastEngineLabel && <p className="font-medium text-slate-700">Nguồn dữ liệu: {lastEngineLabel}</p>}
                  {confidence !== null && (
                    <p className="font-mono-num">
                      Mức độ nhận diện: {confidence}% · Vui lòng xem lại cột bên phải trước khi lưu.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Verified Structured Form */}
            <div className="lg:col-span-7 space-y-4">
              {mode === 'SCORE_PAPER' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Học sinh</label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => setSelectedStudentId(e.target.value)}
                        className="w-full min-h-[42px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} · {st.centerClass} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm số (thang 10)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={scoreValue}
                        onChange={(e) => setScoreValue(e.target.value)}
                        placeholder="VD: 8.75"
                        className="w-full min-h-[42px] px-3 text-sm font-mono-num font-bold text-blue-950 border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>

                  {scoreHint && (
                    <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                      Gợi ý đối chiếu: {scoreHint}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Môn học</label>
                      <input
                        type="text"
                        value={scoreSubject}
                        onChange={(e) => setScoreSubject(e.target.value)}
                        className="w-full min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Loại điểm</label>
                      <select
                        value={scoreExamType}
                        onChange={(e) => setScoreExamType(e.target.value as ScoreExtraction['examType'])}
                        className="w-full min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="15_PHUT">Kiểm tra 15 phút</option>
                        <option value="1_TIET">Kiểm tra 1 tiết</option>
                        <option value="GIUA_KY">Thi Giữa kỳ</option>
                        <option value="CUOI_KY">Thi Cuối kỳ</option>
                        <option value="KIEM_TRA_KHAC">Bài luyện tập khác</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày kiểm tra</label>
                      <input
                        type="date"
                        value={scoreExamDate}
                        onChange={(e) => setScoreExamDate(e.target.value)}
                        className="w-full min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Lời phê giáo viên &amp; Ghi chú điểm yếu
                    </label>
                    <textarea
                      rows={3}
                      value={scoreComment}
                      onChange={(e) => setScoreComment(e.target.value)}
                      placeholder="Hệ thống tự trích lời phê từ ảnh/tệp hoặc giáo viên nhập nhận xét ngắn..."
                      className="w-full p-3 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>

                  {scoreWeakTopics.length > 0 && (
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold">Chủ điểm cần ôn bổ trợ: </span>
                      <span>{scoreWeakTopics.join(' · ')}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveScore}
                    className="w-full min-h-[44px] px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>
                      {isStaff
                        ? 'Xác nhận lưu sổ điểm & Báo Phụ huynh ngay'
                        : 'Gửi ảnh minh chứng & điểm để Giáo viên duyệt 1 chạm'}
                    </span>
                  </button>
                </div>
              )}

              {mode === 'EXAM_DIGITIZE' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đề thi</label>
                      <input
                        type="text"
                        value={examTitle}
                        onChange={(e) => setExamTitle(e.target.value)}
                        placeholder="VD: Đề kiểm tra giữa kỳ 1 Toán 9 — Trường THCS ..."
                        className="w-full min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Môn &amp; Khối</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={examSubject}
                          onChange={(e) => setExamSubject(e.target.value)}
                          className="flex-1 min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={examGrade}
                          onChange={(e) => setExamGrade(Number(e.target.value) || 9)}
                          className="w-20 min-h-[40px] px-2 text-xs font-mono-num border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phát trực tiếp cho lớp &amp; Hạn nộp
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={examTargetClass}
                          onChange={(e) => setExamTargetClass(e.target.value)}
                          className="flex-1 min-h-[40px] px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">Chỉ lưu kho đề</option>
                          {classOptions.map((c) => (
                            <option key={c} value={c}>
                              Lớp {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={examDueDate}
                          onChange={(e) => setExamDueDate(e.target.value)}
                          className="w-36 min-h-[40px] px-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <p className="text-xs font-semibold text-slate-800 font-mono-num">
                      Danh sách câu hỏi đã số hóa ({examQuestions.length} câu)
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setExamQuestions((prev) => [
                          ...prev,
                          {
                            prompt: '',
                            options: ['', '', '', ''],
                            correctIndex: 0,
                            explanation: '',
                          },
                        ])
                      }
                      className="text-xs font-semibold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm câu</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                    {examQuestions.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        Chọn 1 trong 3 cách ở cột trái: chụp ảnh đề thi, chọn tệp Excel hoặc dán văn bản câu hỏi dạng Câu 1 / A. B. C. D.
                      </div>
                    ) : (
                      examQuestions.map((q, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-blue-950 shrink-0 font-mono-num">
                              Câu {idx + 1}
                            </span>
                            <input
                              type="text"
                              value={q.prompt}
                              onChange={(e) =>
                                setExamQuestions((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item)),
                                )
                              }
                              className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => setExamQuestions((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                              aria-label="Xóa câu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {q.options.map((opt, optIdx) => (
                              <label
                                key={optIdx}
                                className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] ${
                                  q.correctIndex === optIdx
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                                    : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`correct-${idx}`}
                                  checked={q.correctIndex === optIdx}
                                  onChange={() =>
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, correctIndex: optIdx } : item,
                                      ),
                                    )
                                  }
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              options: item.options.map((o, oi) =>
                                                oi === optIdx ? e.target.value : o,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-full bg-transparent outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={saving || examQuestions.length === 0}
                    onClick={handlePublishExam}
                    className="w-full min-h-[44px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>
                      {examTargetClass
                        ? `Lưu kho đề & Phát ngay cho lớp ${examTargetClass}`
                        : 'Lưu vào Ngân hàng đề GDPT 2018'}
                    </span>
                  </button>
                </div>
              )}

              {mode === 'SCHOOL_TIMETABLE' && (
                <div className="space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Học sinh cần đồng bộ TKB &amp; Lịch thi trường
                      </label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => setSelectedStudentId(e.target.value)}
                        className="w-full min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} · Lớp {st.centerClass}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleEntries((prev) => [
                          ...prev,
                          {
                            dayOfWeek: 2,
                            startTime: '17:30',
                            endTime: '19:00',
                            subject: 'Toán',
                            kind: 'EXAM',
                            examDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
                            room: '',
                            note: 'Kiểm tra giữa kỳ tại trường',
                          },
                        ])
                      }
                      className="min-h-[40px] px-3 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm dòng lịch</span>
                    </button>
                  </div>

                  {liveScheduleConflicts.some((c) => Boolean(c.conflictNote)) && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Phát hiện xung đột giờ học với Thời khóa biểu Nhân Trí:</span>
                      </p>
                      {liveScheduleConflicts
                        .filter((c) => Boolean(c.conflictNote))
                        .map((c, idx) => (
                          <p key={idx} className="text-[11px]">
                            • {c.item.subject} ({formatDayOfWeekVn(c.item.dayOfWeek)} {c.item.startTime}–{c.item.endTime}): {c.conflictNote}
                          </p>
                        ))}
                    </div>
                  )}

                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {scheduleEntries.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        Chụp ảnh TKB trường, chọn tệp Excel hoặc dán lịch từ nhóm lớp — hệ thống tự đối chiếu giờ trùng với lịch Nhân Trí và báo sớm trước ngày thi.
                      </div>
                    ) : (
                      scheduleEntries.map((entry, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg border border-slate-200 bg-white grid grid-cols-12 gap-2 items-center text-xs"
                        >
                          <select
                            value={entry.kind}
                            onChange={(e) =>
                              setScheduleEntries((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, kind: e.target.value as 'CLASS' | 'EXAM' } : x,
                                ),
                              )
                            }
                            className="col-span-3 px-2 py-1.5 border border-slate-300 rounded bg-slate-50 font-medium"
                          >
                            <option value="CLASS">Lịch học</option>
                            <option value="EXAM">Lịch thi</option>
                          </select>
                          <input
                            type="text"
                            value={entry.subject}
                            onChange={(e) =>
                              setScheduleEntries((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, subject: e.target.value } : x)),
                              )
                            }
                            placeholder="Môn"
                            className="col-span-3 px-2 py-1.5 border border-slate-300 rounded"
                          />
                          <select
                            value={entry.dayOfWeek}
                            onChange={(e) =>
                              setScheduleEntries((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, dayOfWeek: Number(e.target.value) } : x,
                                ),
                              )
                            }
                            className="col-span-2 px-1.5 py-1.5 border border-slate-300 rounded"
                          >
                            {[2, 3, 4, 5, 6, 7, 8].map((d) => (
                              <option key={d} value={d}>
                                {d === 8 ? 'CN' : `T${d}`}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={`${entry.startTime}-${entry.endTime}`}
                            onChange={(e) => {
                              const [s, en] = e.target.value.split('-');
                              setScheduleEntries((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? { ...x, startTime: (s || '').trim(), endTime: (en || '').trim() }
                                    : x,
                                ),
                              );
                            }}
                            placeholder="17:30-19:00"
                            className="col-span-3 px-2 py-1.5 border border-slate-300 rounded font-mono-num"
                          />
                          <button
                            type="button"
                            onClick={() => setScheduleEntries((prev) => prev.filter((_, i) => i !== idx))}
                            className="col-span-1 text-slate-400 hover:text-red-600 flex justify-center cursor-pointer"
                            aria-label="Xóa dòng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {entry.kind === 'EXAM' && (
                            <div className="col-span-12 flex items-center gap-2 pt-1">
                              <span className="text-[11px] text-slate-500">Ngày thi:</span>
                              <input
                                type="date"
                                value={entry.examDate}
                                onChange={(e) =>
                                  setScheduleEntries((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, examDate: e.target.value } : x)),
                                  )
                                }
                                className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                              />
                              <input
                                type="text"
                                value={entry.note}
                                onChange={(e) =>
                                  setScheduleEntries((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)),
                                  )
                                }
                                placeholder="Ghi chú nội dung ôn..."
                                className="flex-1 px-2 py-1 border border-slate-300 rounded text-[11px]"
                              />
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={saving || scheduleEntries.length === 0}
                    onClick={handleSaveSchoolSchedule}
                    className="w-full min-h-[44px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                    <span>Lưu &amp; Đồng bộ lịch tránh trùng với Giáo viên</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
