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

export interface GenerateRemedialExamResponse {
  ok: boolean;
  exam_id: string;
  title: string;
  weak_topics: NhanTriWeakTopic[];
  total_questions: number;
  duration_minutes: number;
  exam?: NhanTriCuratedExam;
}

export interface StudentRemedialSuggestionItem {
  topic: string;
  wrongCount: number;
  latestAttemptId: string;
  latestExamId: string;
}

export interface StudentRemedialSuggestionsResponse {
  ok: boolean;
  studentId: string;
  totalAttemptsAnalyzed: number;
  latestAttemptId: string;
  latestExamId: string;
  weakTopics: StudentRemedialSuggestionItem[];
}

export interface PublicMiniExamQuestion {
  id: string;
  index: number;
  stem: string;
  topic?: string;
  options: Array<{ key: string; text: string }>;
  mediaUrls: string[];
}

export interface PublicMiniExamPayload {
  ok?: boolean;
  examId: string;
  title: string;
  subject: string;
  grade: number;
  total: number;
  questions: PublicMiniExamQuestion[];
}

export interface PublicMiniExamCheckResult {
  ok?: boolean;
  examId: string;
  title: string;
  subject: string;
  grade: number;
  score: number;
  total: number;
  scoreScale10: number;
  levelLabel: string;
  weakTopics: string[];
  recommendedAction: string;
}

export async function generateRemedialExam(payload: {
  attemptId: string;
  studentId?: string;
  targetCount?: number;
}): Promise<GenerateRemedialExamResponse> {
  return apiRequest<GenerateRemedialExamResponse>('/api/nhantri/exams/generate-remedial', {
    method: 'POST',
    body: JSON.stringify({
      attempt_id: payload.attemptId,
      student_id: payload.studentId,
      target_count: payload.targetCount ?? 10,
    }),
  });
}

export async function fetchStudentRemedialSuggestions(
  studentId?: string,
): Promise<StudentRemedialSuggestionsResponse> {
  const qs = new URLSearchParams();
  if (studentId?.trim()) qs.set('student_id', studentId.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<StudentRemedialSuggestionsResponse>(
    `/api/nhantri/student/remedial-suggestions${suffix}`,
  );
}

export async function fetchPublicMiniExam(
  examId: string,
  limit = 5,
): Promise<PublicMiniExamPayload> {
  const qs = new URLSearchParams({ limit: String(limit) });
  return apiRequest<PublicMiniExamPayload>(
    `/api/nhantri/public/mini-exam/${encodeURIComponent(examId)}?${qs.toString()}`,
  );
}

export async function checkPublicMiniExam(
  examId: string,
  answers: Record<string, string>,
  limit = 5,
): Promise<PublicMiniExamCheckResult> {
  return apiRequest<PublicMiniExamCheckResult>(
    `/api/nhantri/public/mini-exam/${encodeURIComponent(examId)}/check`,
    {
      method: 'POST',
      body: JSON.stringify({ answers, limit }),
    },
  );
}

export * from './nhantriSrsApi';

