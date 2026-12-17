import { apiRequest } from '../lib/api';
import type { NhanTriExamQuestion } from './nhantriExamApi';

export interface SrsDueQuestionItem {
  id: string;
  questionId: string;
  examId: string;
  topic: string;
  boxLevel: number;
  wrongCount: number;
  correctStreak: number;
  nextReviewAt: string;
  isDue: boolean;
  question: NhanTriExamQuestion;
}

export interface SrsDueResponse {
  ok: boolean;
  studentId: string;
  items: SrsDueQuestionItem[];
  dueToday: number;
  upcomingCount: number;
  totalActive: number;
  masteredCount: number;
  nextReviewAt: string;
}

export interface SrsReviewResponse {
  ok: boolean;
  questionId: string;
  topic: string;
  isCorrect: boolean;
  boxLevel: number;
  wrongCount: number;
  correctStreak: number;
  mastered: boolean;
  nextReviewAt: string;
  correctAnswer?: string;
  explanation?: string;
}

export interface SrsSummaryResponse {
  ok: boolean;
  studentId: string;
  dueToday: number;
  totalActive: number;
  masteredCount: number;
  nextReviewAt: string;
}

export interface ClassHeatmapCell {
  topic: string;
  totalAttempts: number;
  wrongCount: number;
  errorRate: number;
  weakStudentNames: string[];
  weakStudentIds: string[];
  sampleAttemptId?: string;
}

export interface ExamClassHeatmapResponse {
  ok: boolean;
  examId: string;
  examTitle: string;
  subject: string;
  grade: number;
  totalAttempts: number;
  topics: ClassHeatmapCell[];
  topicStats: ClassHeatmapCell[];
  weakStudentGroups: Array<{
    topic: string;
    errorRate: number;
    students: string[];
    sampleAttemptId?: string;
  }>;
}

export async function fetchStudentSrsDue(
  studentId: string,
  options: { limit?: number; includeUpcoming?: boolean } = {},
): Promise<SrsDueResponse> {
  const qs = new URLSearchParams({
    student_id: studentId.trim(),
    limit: String(options.limit ?? 5),
  });
  if (options.includeUpcoming) qs.set('include_upcoming', '1');
  return apiRequest<SrsDueResponse>(`/api/nhantri/student/srs-due?${qs.toString()}`);
}

export async function submitStudentSrsReview(payload: {
  studentId: string;
  questionId: string;
  answer: unknown;
}): Promise<SrsReviewResponse> {
  return apiRequest<SrsReviewResponse>('/api/nhantri/student/srs-review', {
    method: 'POST',
    body: JSON.stringify({
      student_id: payload.studentId,
      question_id: payload.questionId,
      answer: payload.answer,
    }),
  });
}

export async function fetchStudentSrsSummary(studentId: string): Promise<SrsSummaryResponse> {
  const qs = new URLSearchParams({ student_id: studentId.trim() });
  return apiRequest<SrsSummaryResponse>(`/api/nhantri/student/srs-summary?${qs.toString()}`);
}

export async function fetchExamClassHeatmap(examId: string): Promise<ExamClassHeatmapResponse> {
  return apiRequest<ExamClassHeatmapResponse>(
    `/api/nhantri/exams/${encodeURIComponent(examId)}/heatmap`,
  );
}
