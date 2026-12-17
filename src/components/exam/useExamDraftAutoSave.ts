import { useCallback, useEffect, useRef, useState } from 'react';

export interface ExamDraftPayload {
  examId: string;
  ownerId: string;
  answers: Record<string, unknown>;
  flaggedQuestionIds: string[];
  scratchpadNotes: Record<string, string>;
  scratchpadImageDataUrl?: string | null;
  remainingSeconds: number;
  updatedAt: string;
}

export function buildExamDraftStorageKey(examId: string, studentId?: string): string {
  const cleanExam = String(examId || '').trim();
  const owner = String(studentId || '').trim() || 'guest';
  return `nhantri_draft_${cleanExam}_${owner}`;
}

export function readExamDraftFromStorage(examId: string, studentId?: string): ExamDraftPayload | null {
  if (typeof window === 'undefined' || !examId) return null;
  const key = buildExamDraftStorageKey(examId, studentId);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ExamDraftPayload>;
    if (!parsed || parsed.examId !== examId || typeof parsed.answers !== 'object' || !parsed.answers) {
      return null;
    }
    return {
      examId: parsed.examId,
      ownerId: String(parsed.ownerId || studentId || 'guest'),
      answers: parsed.answers as Record<string, unknown>,
      flaggedQuestionIds: Array.isArray(parsed.flaggedQuestionIds)
        ? parsed.flaggedQuestionIds.map((x) => String(x))
        : [],
      scratchpadNotes:
        parsed.scratchpadNotes && typeof parsed.scratchpadNotes === 'object'
          ? (parsed.scratchpadNotes as Record<string, string>)
          : {},
      scratchpadImageDataUrl:
        typeof parsed.scratchpadImageDataUrl === 'string' ? parsed.scratchpadImageDataUrl : null,
      remainingSeconds: Math.max(0, Number(parsed.remainingSeconds || 0)),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function writeExamDraftToStorage(payload: ExamDraftPayload): boolean {
  if (typeof window === 'undefined' || !payload.examId) return false;
  const key = buildExamDraftStorageKey(payload.examId, payload.ownerId);
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    try {
      const compact: ExamDraftPayload = { ...payload, scratchpadImageDataUrl: null };
      window.localStorage.setItem(key, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearExamDraftFromStorage(examId: string, studentId?: string): void {
  if (typeof window === 'undefined' || !examId) return;
  try {
    window.localStorage.removeItem(buildExamDraftStorageKey(examId, studentId));
  } catch {
    // ignore storage errors
  }
}

export function useExamDraftAutoSave(params: {
  examId: string | null;
  studentId?: string;
  submitted: boolean;
  answers: Record<string, unknown>;
  flaggedQuestionIds: string[];
  scratchpadNotes: Record<string, string>;
  scratchpadImageDataUrl: string | null;
  remainingSeconds: number;
  onRestore: (draft: ExamDraftPayload) => void;
}) {
  const {
    examId,
    studentId,
    submitted,
    answers,
    flaggedQuestionIds,
    scratchpadNotes,
    scratchpadImageDataUrl,
    remainingSeconds,
    onRestore,
  } = params;

  const ownerId = (studentId || '').trim() || 'guest';
  const [pendingDraft, setPendingDraft] = useState<ExamDraftPayload | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const latestPayloadRef = useRef<ExamDraftPayload | null>(null);

  useEffect(() => {
    if (!examId) {
      setPendingDraft(null);
      setLastSavedAt('');
      return;
    }
    const existing = readExamDraftFromStorage(examId, ownerId);
    const hasProgress =
      existing &&
      (Object.keys(existing.answers).length > 0 ||
        existing.flaggedQuestionIds.length > 0 ||
        Object.keys(existing.scratchpadNotes).length > 0 ||
        Boolean(existing.scratchpadImageDataUrl));
    setPendingDraft(hasProgress ? existing : null);
    setLastSavedAt(existing?.updatedAt || '');
  }, [examId, ownerId]);

  const hasContent =
    Object.keys(answers).length > 0 ||
    flaggedQuestionIds.length > 0 ||
    Object.keys(scratchpadNotes).length > 0 ||
    Boolean(scratchpadImageDataUrl);

  useEffect(() => {
    if (!examId || submitted || pendingDraft || !hasContent) return;
    const payload: ExamDraftPayload = {
      examId,
      ownerId,
      answers,
      flaggedQuestionIds,
      scratchpadNotes,
      scratchpadImageDataUrl,
      remainingSeconds,
      updatedAt: new Date().toISOString(),
    };
    latestPayloadRef.current = payload;
    const timer = window.setTimeout(() => {
      if (writeExamDraftToStorage(payload)) {
        setLastSavedAt(payload.updatedAt);
      }
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [
    examId,
    ownerId,
    submitted,
    pendingDraft,
    hasContent,
    answers,
    flaggedQuestionIds,
    scratchpadNotes,
    scratchpadImageDataUrl,
    remainingSeconds,
  ]);

  // 30-second heartbeat snapshot for logged-in students
  useEffect(() => {
    if (!examId || submitted || ownerId === 'guest' || pendingDraft) return;
    const interval = window.setInterval(() => {
      if (latestPayloadRef.current) {
        const stamped = { ...latestPayloadRef.current, updatedAt: new Date().toISOString() };
        if (writeExamDraftToStorage(stamped)) {
          setLastSavedAt(stamped.updatedAt);
        }
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [examId, ownerId, submitted, pendingDraft]);

  const acceptDraft = useCallback(() => {
    if (!pendingDraft) return;
    onRestore(pendingDraft);
    setPendingDraft(null);
  }, [pendingDraft, onRestore]);

  const discardDraft = useCallback(() => {
    if (examId) clearExamDraftFromStorage(examId, ownerId);
    setPendingDraft(null);
    setLastSavedAt('');
  }, [examId, ownerId]);

  const clearDraft = useCallback(() => {
    if (examId) clearExamDraftFromStorage(examId, ownerId);
    latestPayloadRef.current = null;
    setPendingDraft(null);
    setLastSavedAt('');
  }, [examId, ownerId]);

  return { pendingDraft, lastSavedAt, acceptDraft, discardDraft, clearDraft };
}
