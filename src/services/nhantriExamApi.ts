import { apiRequest } from '../lib/api';

export type NhanTriExamUsageMode = 'practice' | 'test';
export type NhanTriExamVisibility = 'draft' | 'published' | 'archived';

export interface NhanTriQuestionOption {
  key: string;
  text: string;
  isCorrect?: boolean;
}

export interface NhanTriExamQuestion {
  id: string;
  index: number;
  type: string;
  stem: string;
  options: NhanTriQuestionOption[];
  correctAnswer?: string;
  explanation?: string;
  mediaUrls: string[];
}

export interface NhanTriExamSections {
  part1_mcq: NhanTriExamQuestion[];
  part2_true_false: NhanTriExamQuestion[];
  part3_short_answer: NhanTriExamQuestion[];
  other: NhanTriExamQuestion[];
}

export interface NhanTriCuratedExam {
  id: string;
  sourceSystem: string;
  sourceExamId: string;
  contentHash: string;
  accessCode: string;
  title: string;
  customTitle: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  totalQuestions: number;
  usageMode: NhanTriExamUsageMode;
  visibility: NhanTriExamVisibility;
  assignedClasses: string[];
  teacherNote: string;
  showAiSolution: boolean;
  sections: NhanTriExamSections;
  embedRoomUrl: string;
  syncedAt: string;
  updatedAt: string;
}

export interface NhanTriExamAttemptRecord {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  className: string;
  mode: NhanTriExamUsageMode;
  answers: Record<string, unknown>;
  autoScore: number;
  submittedAt: string;
}

export interface NhanTriGradeBreakdownItem {
  questionId: string;
  part: 'part1_mcq' | 'part2_true_false' | 'part3_short_answer' | 'other';
  earnedPoints: number;
  maxPoints: number;
  isCorrect: boolean;
  studentAnswer: unknown;
  correctAnswer?: string;
  explanation?: string;
}

export interface NhanTriSubmitExamResponse {
  ok: boolean;
  attemptId: string;
  examId: string;
  mode: NhanTriExamUsageMode;
  showAiSolution: boolean;
  autoScore: number;
  correctCount: number;
  totalGradable: number;
  earnedRaw: number;
  maxRaw: number;
  breakdown: NhanTriGradeBreakdownItem[];
  submittedAt: string;
}

export async function fetchCuratedExamsForTeacher(params: {
  visibility?: string;
  usageMode?: string;
  grade?: number | '';
  subject?: string;
  q?: string;
} = {}): Promise<{ total: number; exams: NhanTriCuratedExam[] }> {
  const qs = new URLSearchParams();
  if (params.visibility && params.visibility !== 'all') qs.set('visibility', params.visibility);
  if (params.usageMode && params.usageMode !== 'all') qs.set('usage_mode', params.usageMode);
  if (params.grade) qs.set('grade', String(params.grade));
  if (params.subject && params.subject !== 'all') qs.set('subject', params.subject);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ total: number; exams: NhanTriCuratedExam[] }>(`/api/nhantri/exams${suffix}`);
}

export async function updateCuratedExam(
  examId: string,
  patch: {
    customTitle?: string;
    usageMode?: NhanTriExamUsageMode;
    visibility?: NhanTriExamVisibility;
    assignedClasses?: string[];
    teacherNote?: string;
    showAiSolution?: boolean;
    durationMinutes?: number;
  },
): Promise<{ ok: boolean; exam: NhanTriCuratedExam }> {
  return apiRequest<{ ok: boolean; exam: NhanTriCuratedExam }>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        custom_title: patch.customTitle,
        usage_mode: patch.usageMode,
        visibility: patch.visibility,
        assigned_classes_json: patch.assignedClasses,
        teacher_note: patch.teacherNote,
        show_ai_solution: patch.showAiSolution !== undefined ? (patch.showAiSolution ? 1 : 0) : undefined,
        duration_minutes: patch.durationMinutes,
      }),
    },
  );
}

export async function syncTksExamsIntoNhanTri(payload?: {
  baseUrl?: string;
  exams?: unknown[];
}): Promise<{ ok: boolean; inserted: number; skipped: number; processed: number }> {
  return apiRequest<{ ok: boolean; inserted: number; skipped: number; processed: number }>(
    '/api/nhantri/exams/sync-tks',
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export async function fetchExamAttemptsForTeacher(
  examId: string,
): Promise<{ ok: boolean; attempts: NhanTriExamAttemptRecord[] }> {
  return apiRequest<{ ok: boolean; attempts: NhanTriExamAttemptRecord[] }>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}/attempts`,
  );
}

export async function fetchStudentPracticeExams(params: {
  grade?: number | '';
  subject?: string;
  q?: string;
} = {}): Promise<{ total: number; exams: NhanTriCuratedExam[] }> {
  const qs = new URLSearchParams();
  if (params.grade) qs.set('grade', String(params.grade));
  if (params.subject && params.subject !== 'all') qs.set('subject', params.subject);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ total: number; exams: NhanTriCuratedExam[] }>(
    `/api/nhantri/student/practice-exams${suffix}`,
  );
}

export async function fetchStudentTestExams(
  className: string,
): Promise<{ total: number; exams: NhanTriCuratedExam[] }> {
  const qs = new URLSearchParams();
  if (className.trim()) qs.set('class_name', className.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ total: number; exams: NhanTriCuratedExam[] }>(
    `/api/nhantri/student/test-exams${suffix}`,
  );
}

export async function submitNhanTriExam(
  examId: string,
  payload: {
    answers: Record<string, unknown>;
    studentId?: string;
    studentName?: string;
    className?: string;
  },
): Promise<NhanTriSubmitExamResponse> {
  return apiRequest<NhanTriSubmitExamResponse>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}/submit`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
