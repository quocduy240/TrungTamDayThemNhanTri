import type {
  NhanTriCuratedExam,
  NhanTriExamAttemptRecord,
  NhanTriWeakTopic,
} from './nhantriExamCore.ts';

export type NhanTriTestAccessState = 'upcoming' | 'open' | 'closed';

export interface BrightCandidateSummary {
  studentId: string;
  studentName: string;
  className: string;
  autoScore: number;
  attemptId: string;
  suggestedTag: 'BRIGHT:SELF_STUDY' | 'BRIGHT:CREATIVE_METHOD';
}

export interface GradebookPracticeScoreRow {
  id: string;
  studentCode: string;
  subjectCode: string;
  examLibraryId: string;
  score: number;
  aiMistakeTagsJson: string;
  teacherNote: string;
  testedAt: string;
}

export interface RadarInterventionDraftRow {
  id: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  triggerType: 'UNDER_5';
  latestScore: number;
  weakTopic: string;
  actionPlan: string;
  status: 'OPEN';
  slaDueAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GradebookSyncArtifacts {
  selectedAttemptIds: string[];
  practiceScoreRows: GradebookPracticeScoreRow[];
  interventionRows: RadarInterventionDraftRow[];
  brightCandidates: BrightCandidateSummary[];
}

export function sanitizeIsoDateTime(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toISOString();
}

export function sanitizePositiveInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeWeakTopics(raw: unknown): NhanTriWeakTopic[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'string' && raw.trim().startsWith('[')
      ? (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return [];
          }
        })()
      : [];
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      topic: String(item.topic || '').trim().slice(0, 120),
      wrongCount: Math.max(0, Math.round(Number(item.wrongCount || 0))),
    }))
    .filter((item) => item.topic.length > 0 && item.wrongCount > 0)
    .slice(0, 5);
}

export function evaluateTestAccessState(
  exam: Pick<NhanTriCuratedExam, 'openAt' | 'closeAt'>,
  nowMs = Date.now(),
): NhanTriTestAccessState {
  if (exam.openAt) {
    const openMs = Date.parse(exam.openAt);
    if (!Number.isNaN(openMs) && nowMs < openMs) return 'upcoming';
  }
  if (exam.closeAt) {
    const closeMs = Date.parse(exam.closeAt);
    if (!Number.isNaN(closeMs) && nowMs > closeMs) return 'closed';
  }
  return 'open';
}

export function decorateStudentTestExam(
  exam: NhanTriCuratedExam,
  attemptsUsed: number,
  nowMs = Date.now(),
): NhanTriCuratedExam {
  const accessState = evaluateTestAccessState(exam, nowMs);
  const maxAttempts = sanitizePositiveInt(exam.maxAttempts, 1, 1, 20);
  const used = Math.max(0, Math.round(attemptsUsed));
  const canStart = accessState === 'open' && used < maxAttempts;
  return {
    ...exam,
    maxAttempts,
    accessState,
    attemptsUsed: used,
    canStart,
  };
}

export function normalizeSubjectCodeForGradebook(subject: string): string {
  const norm = String(subject || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const map: Record<string, string> = {
    toan: 'TOAN',
    van: 'VAN',
    ngu_van: 'VAN',
    anh: 'ANH',
    tieng_anh: 'ANH',
    khtn: 'KHTN',
    ly: 'KHTN',
    vat_li: 'KHTN',
    vat_ly: 'KHTN',
    hoa: 'KHTN',
    hoa_hoc: 'KHTN',
    sinh: 'KHTN',
    sinh_hoc: 'KHTN',
    su: 'SU_DIA',
    lich_su: 'SU_DIA',
    dia: 'SU_DIA',
    dia_li: 'SU_DIA',
    su_dia: 'SU_DIA',
    tin: 'TIN',
    tin_hoc: 'TIN',
    cong_nghe: 'CONG_NGHE',
    gdcd: 'GDCD',
  };
  return map[norm] || norm.toUpperCase().slice(0, 20) || 'TOAN';
}

export function selectAttemptsForGradebookSync(
  exam: Pick<NhanTriCuratedExam, 'usageMode'>,
  unsyncedAttempts: NhanTriExamAttemptRecord[],
): NhanTriExamAttemptRecord[] {
  const byStudent = new Map<string, NhanTriExamAttemptRecord>();
  for (const att of unsyncedAttempts) {
    const key = att.studentId || att.id;
    const existing = byStudent.get(key);
    if (!existing) {
      byStudent.set(key, att);
      continue;
    }
    if (exam.usageMode === 'test') {
      if (att.submittedAt.localeCompare(existing.submittedAt) < 0) {
        byStudent.set(key, att);
      }
    } else if (att.autoScore > existing.autoScore) {
      byStudent.set(key, att);
    }
  }
  return Array.from(byStudent.values());
}

export function buildSyncToGradebookArtifacts(params: {
  exam: NhanTriCuratedExam;
  selectedAttempts: NhanTriExamAttemptRecord[];
  actorName: string;
  nowIso: string;
}): GradebookSyncArtifacts {
  const { exam, selectedAttempts, actorName, nowIso } = params;
  const slaDueAt = new Date(Date.parse(nowIso) + 48 * 60 * 60 * 1000).toISOString();
  const subjectCode = normalizeSubjectCodeForGradebook(exam.subject);
  const examTitle = exam.customTitle || exam.title;

  const practiceScoreRows: GradebookPracticeScoreRow[] = [];
  const interventionRows: RadarInterventionDraftRow[] = [];
  const brightCandidates: BrightCandidateSummary[] = [];

  for (const att of selectedAttempts) {
    const weakTopics = sanitizeWeakTopics(att.weakTopics);
    const weakSummary = weakTopics.map((w) => `${w.topic} (${w.wrongCount} câu sai)`).join('; ');
    const safeIdSuffix = att.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);

    practiceScoreRows.push({
      id: `cps_${safeIdSuffix}`,
      studentCode: att.studentId,
      subjectCode,
      examLibraryId: `nhantri_exam:${exam.id}`,
      score: Number(att.autoScore.toFixed(2)),
      aiMistakeTagsJson: JSON.stringify(weakTopics.map((w) => w.topic)),
      teacherNote: `[Chốt từ đề ${examTitle}]${att.tabSwitchCount > 0 ? ` · Chuyển tab: ${att.tabSwitchCount} lần` : ''}${weakSummary ? ` · Lỗ hổng: ${weakSummary}` : ''}`,
      testedAt: att.submittedAt || nowIso,
    });

    if (att.autoScore < 5.0) {
      interventionRows.push({
        id: `int_nt_${safeIdSuffix}`,
        studentId: att.studentId,
        studentName: att.studentName || 'Học sinh Nhân Trí',
        centerClass: att.className || exam.assignedClasses[0] || '',
        subject: subjectCode,
        triggerType: 'UNDER_5',
        latestScore: Number(att.autoScore.toFixed(2)),
        weakTopic: weakSummary || `Chưa đạt ngưỡng 5.0 tại đề ${examTitle}`,
        actionPlan: `Bổ túc 1-1 trong 48h sau bài "${examTitle}" (điểm ${att.autoScore.toFixed(2)}/10). Tập trung gỡ lỗ hổng: ${weakSummary || 'các câu nền tảng'}.`,
        status: 'OPEN',
        slaDueAt,
        createdBy: actorName || 'TEACHER',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } else if (att.autoScore >= 8.5) {
      brightCandidates.push({
        studentId: att.studentId,
        studentName: att.studentName || 'Học sinh Nhân Trí',
        className: att.className || '',
        autoScore: Number(att.autoScore.toFixed(2)),
        attemptId: att.id,
        suggestedTag: att.autoScore >= 9.5 ? 'BRIGHT:CREATIVE_METHOD' : 'BRIGHT:SELF_STUDY',
      });
    }
  }

  return {
    selectedAttemptIds: selectedAttempts.map((a) => a.id),
    practiceScoreRows,
    interventionRows,
    brightCandidates,
  };
}
