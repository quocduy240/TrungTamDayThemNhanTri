import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ClipboardCheck, Clock, Eye, EyeOff, Globe, Printer, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import type { NationalExam, SiteConfig } from '../types';
import { apiRequest, type WorkspacePayload } from '../lib/api';
import { isGradePublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import { buildExamDocumentHtml } from '../lib/brandedDocumentExporter';
import { BRAND_LOGO_URL, BrandLogo } from './BrandLogo';
import { BrandedPrintModal } from './BrandedPrintModal';
import { ExamSmartWorkbench } from './ExamSmartWorkbench';
import { LessonPrepsManagerPanel } from './LessonPrepsManagerPanel';
import { ModuleQuickGuideBar } from './ModuleQuickGuideBar';

const TksExamBankPanel = lazy(() =>
  import('./TksExamBankPanel').then((m) => ({ default: m.TksExamBankPanel })),
);
const NhanTriExamCuratorPanel = lazy(() =>
  import('./NhanTriExamCuratorPanel').then((m) => ({ default: m.NhanTriExamCuratorPanel })),
);
const NhanTriStudentExamHub = lazy(() =>
  import('./NhanTriStudentExamHub').then((m) => ({ default: m.NhanTriStudentExamHub })),
);

interface ExamLibraryModuleProps {
  workspace: WorkspacePayload;
  siteConfig?: SiteConfig;
  onRefresh: () => Promise<void>;
}

interface SubmissionResult {
  correctCount: number;
  totalQuestions: number;
  score: number;
  breakdown: {
    questionId: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }[];
}

export const ExamLibraryModule: React.FC<ExamLibraryModuleProps> = ({
  workspace,
  siteConfig,
  onRefresh,
}) => {
  const [librarySubTab, setLibrarySubTab] = useState<'EXAMS' | 'CURATOR' | 'STUDENT_HUB' | 'TKS_BANK' | 'LESSON_PREPS'>('EXAMS');
  const isStaffCurator = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(workspace.user.role);
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    (workspace.students || []).forEach((s) => {
      if (s.centerClass) set.add(s.centerClass);
    });
    (workspace.timetable || []).forEach((t) => {
      if (t.centerClass) set.add(t.centerClass);
    });
    return Array.from(set);
  }, [workspace.students, workspace.timetable]);
  const linkedStudent = useMemo(
    () => (workspace.students || []).find((s) => s.id === workspace.user.linkedStudentId) || null,
    [workspace.students, workspace.user.linkedStudentId],
  );
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3'>('ALL');
  const [showHiddenLevels, setShowHiddenLevels] = useState(false);
  const [activeExam, setActiveExam] = useState<NationalExam | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [printDoc, setPrintDoc] = useState<{ title: string; fileName: string; html: string } | null>(
    null,
  );

  function openBrandedExamPrint(exam: NationalExam, includeAnswerKey: boolean) {
    const answerMap: Record<string, number> = {};
    if (activeExam?.id === exam.id) {
      exam.questions.forEach((q, idx) => {
        if (answers[idx] >= 0) answerMap[q.id] = answers[idx];
      });
    }
    const html = buildExamDocumentHtml({
      exam,
      includeAnswerKey,
      studentName: workspace.user.name,
      studentAnswers: activeExam?.id === exam.id ? answerMap : undefined,
      scoreOutOf10: activeExam?.id === exam.id && result ? result.score : undefined,
      siteConfig,
    });
    setPrintDoc({
      title: `${exam.title}${includeAnswerKey ? ' (Kèm Đáp án)' : ''}`,
      fileName: `DeThi_NhanTri_Lop${exam.grade}_${exam.id.slice(0, 6)}.html`,
      html,
    });
  }

  useEffect(() => {
    if (!activeExam || result) return;
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeExam, result, secondsLeft]);

  function startExam(exam: NationalExam) {
    setActiveExam(exam);
    setAnswers(new Array(exam.questions.length).fill(-1));
    setSecondsLeft(exam.durationMinutes * 60);
    setResult(null);
    setErrorMsg('');
  }

  async function handleSubmit() {
    if (!activeExam) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<SubmissionResult>(`/api/v1/exams/${activeExam.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers,
          studentId: workspace.user.linkedStudentId || workspace.students[0]?.id,
        }),
      });
      setResult(res);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nộp bài.');
    } finally {
      setSubmitting(false);
    }
  }

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (activeExam) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-900">
                Khối {activeExam.grade} · {activeExam.subject} · {activeExam.curriculumStandard}
              </p>
              <h1 className="text-lg font-bold text-slate-950 mt-0.5">{activeExam.title}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-mono-num text-sm font-bold text-slate-900 bg-slate-100 px-3 py-1.5 rounded-lg">
              <Clock className="w-4 h-4 text-blue-900" />
              {formatTimer(secondsLeft)}
            </span>
            <button
              type="button"
              onClick={() => openBrandedExamPrint(activeExam, Boolean(result))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{result ? 'In đề + Đáp án (Logo)' : 'In đề (Logo)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveExam(null)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Thoát đề
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">{errorMsg}</div>
        )}

        {result && (
          <div className="bg-blue-950 text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-blue-200">Kết quả đã tự động đồng bộ vào Học bạ Online Nhân Trí</p>
              <p className="text-2xl font-extrabold font-mono-num mt-1">
                {result.score.toFixed(2)} / 10 điểm
              </p>
              <p className="text-sm text-blue-100 mt-0.5">
                Đúng {result.correctCount} / {result.totalQuestions} câu hỏi trắc nghiệm chuẩn quốc gia.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => startExam(activeExam)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-blue-950 bg-white rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Làm lại</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                Về thư viện đề
              </button>
            </div>
          </div>
        )}

        <div className="relative space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none select-none fixed inset-0 z-0 flex flex-col items-center justify-center overflow-hidden"
          >
            <img
              src={BRAND_LOGO_URL}
              alt=""
              className="w-72 h-72 sm:w-96 sm:h-96 object-contain opacity-[0.045] -rotate-12"
            />
          </div>
          {activeExam.questions.map((q, qIdx) => {
            const breakdownItem = result?.breakdown[qIdx];
            return (
              <div key={q.id} className="relative z-10 bg-white/92 border border-slate-200 rounded-xl p-5 space-y-3">
                <p className="text-sm font-bold text-slate-950">
                  <span className="font-mono-num text-blue-900 mr-2">Câu {qIdx + 1}.</span>
                  {q.prompt}
                </p>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oIdx) => {
                    const chosen = answers[qIdx] === oIdx;
                    let cls = 'border-slate-200 bg-white text-slate-800 hover:border-blue-400';
                    if (result) {
                      if (oIdx === q.correctIndex) {
                        cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold';
                      } else if (chosen && oIdx !== q.correctIndex) {
                        cls = 'border-red-400 bg-red-50 text-red-900';
                      }
                    } else if (chosen) {
                      cls = 'border-blue-900 bg-blue-50 text-blue-950 font-semibold';
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={Boolean(result)}
                        onClick={() => {
                          const next = [...answers];
                          next[qIdx] = oIdx;
                          setAnswers(next);
                        }}
                        className={`text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors flex items-center gap-2.5 cursor-pointer disabled:cursor-default ${cls}`}
                      >
                        <span className="font-mono-num text-xs font-bold shrink-0">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {breakdownItem && (
                  <div className="pt-2 border-t border-slate-100 text-xs flex items-start gap-2">
                    {breakdownItem.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <p className="text-slate-700">
                      <span className="font-semibold">Lời giải chuẩn: </span>
                      {breakdownItem.explanation}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!result && (
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-600 font-mono-num">
              Đã trả lời {answers.filter((a) => a >= 0).length} / {activeExam.questions.length} câu
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Đang chấm điểm...' : 'Nộp bài & Cập nhật Học bạ'}
            </button>
          </div>
        )}
        <div className="pb-16" />
        <ExamSmartWorkbench examTitle={activeExam.title} />
        <BrandedPrintModal
          open={Boolean(printDoc)}
          title={printDoc?.title || ''}
          fileName={printDoc?.fileName || 'de-thi-nhan-tri.html'}
          htmlContent={printDoc?.html || ''}
          onClose={() => setPrintDoc(null)}
        />
      </div>
    );
  }

  const levelVis = sanitizeLevelVisibility(workspace.levelVisibility);
  const enforceCmsLevelFilter = levelVis.applyInCmsViews !== false && !showHiddenLevels;
  const hiddenExamsCount = workspace.exams.filter((ex) => !isGradePublished(ex.grade, levelVis)).length;

  const visibleExams = workspace.exams.filter((ex) => {
    if (enforceCmsLevelFilter && !isGradePublished(ex.grade, levelVis)) return false;
    return levelFilter === 'ALL' || ex.level === levelFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Thư viện Đề chuẩn Quốc gia &amp; Thi Trắc nghiệm Online
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Luyện đề bám sát GDPT 2018 (Khối 1–12) trên máy tính và smartphone. Chấm điểm tự động và lưu thẳng vào Học bạ Online.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(workspace.user.role) && (
            <a
              href="/#exam-studio?draftId=tks-active-draft"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold shadow-sm whitespace-nowrap transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Mở Trình Soạn Đề Thi &amp; Tài Liệu</span>
            </a>
          )}
          <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'CAP_1', label: 'Cấp 1 (1–5)' },
              { id: 'CAP_2', label: 'Cấp 2 (6–9)' },
              { id: 'CAP_3', label: 'Cấp 3 (10–12)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLevelFilter(tab.id as 'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  levelFilter === tab.id ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hiddenExamsCount > 0 && levelVis.applyInCmsViews !== false && (
            <button
              type="button"
              onClick={() => setShowHiddenLevels((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                showHiddenLevels
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {showHiddenLevels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>
                {showHiddenLevels
                  ? `Đang hiện cả ${hiddenExamsCount} đề thuộc cấp tạm ẩn`
                  : `Hiện cả ${hiddenExamsCount} đề thuộc cấp đang tạm ẩn`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Phase 5 Master Plan: Unified Library Switcher (Exams + R2 Lesson Preps) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setLibrarySubTab('EXAMS')}
          className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            librarySubTab === 'EXAMS'
              ? 'bg-blue-950 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Kho Đề thi chuẩn Quốc gia ({visibleExams.length})</span>
        </button>
        {isStaffCurator && (
          <button
            type="button"
            onClick={() => setLibrarySubTab('CURATOR')}
            className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              librarySubTab === 'CURATOR'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'bg-amber-50 border border-amber-200 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Duyệt &amp; Cá nhân hóa Đề</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setLibrarySubTab('STUDENT_HUB')}
          className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            librarySubTab === 'STUDENT_HUB'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-950 hover:bg-emerald-100'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Thực hành &amp; Kiểm thử</span>
        </button>
        <button
          type="button"
          onClick={() => setLibrarySubTab('TKS_BANK')}
          className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            librarySubTab === 'TKS_BANK'
              ? 'bg-blue-950 text-white shadow-xs'
              : 'bg-white border border-blue-200 text-blue-900 hover:bg-blue-50'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Kho Đề thuvientks (CBT)</span>
        </button>
        <button
          type="button"
          onClick={() => setLibrarySubTab('LESSON_PREPS')}
          className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            librarySubTab === 'LESSON_PREPS'
              ? 'bg-blue-950 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Kho Bài soạn riêng R2 ({(workspace.lessonPreps || []).length})</span>
        </button>
      </div>

      {librarySubTab === 'CURATOR' && isStaffCurator ? (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              Đang tải Trình Duyệt &amp; Cá nhân hóa Kho Đề Nhân Trí...
            </div>
          }
        >
          <NhanTriExamCuratorPanel availableClasses={availableClasses} />
        </Suspense>
      ) : librarySubTab === 'STUDENT_HUB' ? (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              Đang tải Kho Thực hành &amp; Bài Kiểm thử Nhân Trí...
            </div>
          }
        >
          <NhanTriStudentExamHub
            studentId={linkedStudent?.id || workspace.user.linkedStudentId || workspace.user.id}
            studentName={linkedStudent?.fullName || workspace.user.name}
            studentClass={linkedStudent?.centerClass || ''}
          />
        </Suspense>
      ) : librarySubTab === 'TKS_BANK' ? (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              Đang tải Kho Đề Thi CBT thuvientks...
            </div>
          }
        >
          <TksExamBankPanel compact />
        </Suspense>
      ) : librarySubTab === 'LESSON_PREPS' ? (
        <LessonPrepsManagerPanel
          lessonPreps={workspace.lessonPreps || []}
          userRole={workspace.user.role}
          onRefresh={onRefresh}
        />
      ) : (
        <>
          <ModuleQuickGuideBar
            guideId="exam-library-module"
            title="Cách luyện đề & in giấy có Logo Nhân Trí"
            accent="navy"
            steps={[
              {
                step: '01',
                label: 'Chọn cấp học & đề luyện',
                hint: 'Lọc theo Tiểu học, THCS hoặc THPT để tìm đúng đề môn đang ôn.',
              },
              {
                step: '02',
                label: 'Làm bài ngay hoặc In đề giấy',
                hint: 'Bấm Làm bài trực tuyến tính giờ, hoặc bấm In đề để in ra giấy kèm Logo Nhân Trí.',
              },
              {
                step: '03',
                label: 'Nộp bài xem điểm & giải thích',
                hint: 'Hệ thống chấm điểm ngay, hiện lời giải chi tiết và lưu kết quả vào học bạ.',
              },
            ]}
          />

          <div className="grid md:grid-cols-2 gap-4">
        {visibleExams.map((ex) => (
          <div
            key={ex.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span className="font-semibold text-blue-900">Khối {ex.grade}</span>
                <span aria-hidden="true">·</span>
                <span>{ex.subject}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{ex.durationMinutes} phút</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{ex.questions.length} câu</span>
              </div>
              <h2 className="text-base font-bold text-slate-950">{ex.title}</h2>
              <p className="text-xs text-slate-600">{ex.curriculumStandard}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-500 font-mono-num">
                {ex.attemptsCount} lượt luyện tập
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openBrandedExamPrint(ex, false)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Tải / In đề</span>
                </button>
                <button
                  type="button"
                  onClick={() => startExam(ex)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Bắt đầu làm bài</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
        </>
      )}

      <BrandedPrintModal
        open={Boolean(printDoc)}
        title={printDoc?.title || ''}
        fileName={printDoc?.fileName || 'de-thi-nhan-tri.html'}
        htmlContent={printDoc?.html || ''}
        onClose={() => setPrintDoc(null)}
      />
    </div>
  );
};
