import { apiRequest } from '../lib/api';

export type NhanTriExamUsageMode = 'practice' | 'test';
export type NhanTriExamVisibility = 'draft' | 'published' | 'archived';
export type NhanTriTestAccessState = 'upcoming' | 'open' | 'closed';

export interface NhanTriWeakTopic {
  topic: string;
  wrongCount: number;
}

export interface BrightCandidateSummary {
  studentId: string;
  studentName: string;
  className: string;
  autoScore: number;
  attemptId: string;
  suggestedTag: 'BRIGHT:SELF_STUDY' | 'BRIGHT:CREATIVE_METHOD';
}

export interface NhanTriSyncGradebookResponse {
  ok: boolean;
  syncedCount: number;
  interventionCount: number;
  brightCandidates: BrightCandidateSummary[];
  syncedAt: string;
}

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
  topic?: string;
  chapter?: string;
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
  openAt?: string;
  closeAt?: string;
  maxAttempts?: number;
  tabSwitchLimit?: number;
  syncedToGradebookAt?: string;
  unsyncedAttemptsCount?: number;
  accessState?: NhanTriTestAccessState;
  attemptsUsed?: number;
  canStart?: boolean;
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
  tabSwitchCount: number;
  weakTopics: NhanTriWeakTopic[];
  gradebookSynced: boolean;
  gradebookSyncedAt: string;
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
  tabSwitchCount: number;
  weakTopics: NhanTriWeakTopic[];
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
    openAt?: string;
    closeAt?: string;
    maxAttempts?: number;
    tabSwitchLimit?: number;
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
        open_at: patch.openAt,
        close_at: patch.closeAt,
        max_attempts: patch.maxAttempts,
        tab_switch_limit: patch.tabSwitchLimit,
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

export async function syncExamToGradebook(examId: string): Promise<NhanTriSyncGradebookResponse> {
  return apiRequest<NhanTriSyncGradebookResponse>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}/sync-to-gradebook`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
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
  return apiRequest<{ total: number; exams: NhanTriCuratedExam[] }>(`/api/nhantri/student/practice-exams${suffix}`);
}

export async function fetchStudentTestExams(
  className: string,
  studentId?: string,
): Promise<{ total: number; exams: NhanTriCuratedExam[] }> {
  const qs = new URLSearchParams();
  if (className.trim()) qs.set('class_name', className.trim());
  if (studentId?.trim()) qs.set('student_id', studentId.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ total: number; exams: NhanTriCuratedExam[] }>(`/api/nhantri/student/test-exams${suffix}`);
}

export async function submitNhanTriExam(
  examId: string,
  payload: {
    answers: Record<string, unknown>;
    studentId?: string;
    studentName?: string;
    className?: string;
    tabSwitchCount?: number;
  },
): Promise<NhanTriSubmitExamResponse> {
  return apiRequest<NhanTriSubmitExamResponse>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}/submit`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        tab_switch_count: payload.tabSwitchCount ?? 0,
      }),
    },
  );
}
