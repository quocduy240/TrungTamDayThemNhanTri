// Offline-first PWA Capture Queue for weak classroom Wi-Fi / 4G signals
// Stores only compressed non-sensitive capture payloads until online; never stores auth credentials.

import { apiRequest, saveSyncedSchoolSchedule, uploadMediaImage } from './api';

export interface OfflineScoreCapturePayload {
  kind: 'SCORE';
  id: string;
  createdAt: string;
  studentId: string;
  studentName: string;
  subject: string;
  examName: string;
  examType: string;
  score: number;
  date: string;
  note: string;
  photoDataUrl?: string;
}

export interface OfflineSchoolSchedulePayload {
  kind: 'SCHOOL_SCHEDULE';
  id: string;
  createdAt: string;
  studentId: string;
  studentName: string;
  entries: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subject: string;
    kind: 'CLASS' | 'EXAM';
    examDate?: string;
    room?: string;
    note?: string;
  }[];
  photoDataUrl?: string;
}

export type OfflineCaptureItem = OfflineScoreCapturePayload | OfflineSchoolSchedulePayload;

const STORAGE_KEY = 'nhantri_offline_capture_queue_v1';
const MAX_QUEUE_ITEMS = 12;

export function readOfflineCaptureQueue(): OfflineCaptureItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineCaptureItem[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineCaptureQueue(items: OfflineCaptureItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_QUEUE_ITEMS)));
    window.dispatchEvent(new CustomEvent('nhantri:offline-queue-changed', { detail: items.length }));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function enqueueOfflineCapture(item: OfflineCaptureItem): OfflineCaptureItem[] {
  const current = readOfflineCaptureQueue();
  const next = [item, ...current.filter((x) => x.id !== item.id)].slice(0, MAX_QUEUE_ITEMS);
  writeOfflineCaptureQueue(next);
  return next;
}

export function removeOfflineCapture(id: string): OfflineCaptureItem[] {
  const next = readOfflineCaptureQueue().filter((x) => x.id !== id);
  writeOfflineCaptureQueue(next);
  return next;
}

export async function flushOfflineCaptureQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
  lastError?: string;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { syncedCount: 0, remainingCount: readOfflineCaptureQueue().length };
  }
  const items = readOfflineCaptureQueue();
  if (items.length === 0) return { syncedCount: 0, remainingCount: 0 };

  let syncedCount = 0;
  let lastError: string | undefined;
  const remaining: OfflineCaptureItem[] = [];

  for (const item of items) {
    try {
      let uploadedUrl: string | undefined;
      if (item.photoDataUrl) {
        try {
          const up = await uploadMediaImage(item.photoDataUrl, 'image/jpeg', `${item.kind.toLowerCase()}-${item.id}.jpg`);
          uploadedUrl = up.url;
        } catch {
          // Non-fatal: still sync structured record
        }
      }

      if (item.kind === 'SCORE') {
        await apiRequest('/api/v1/scores', {
          method: 'POST',
          body: JSON.stringify({
            studentId: item.studentId,
            subject: item.subject,
            examName: item.examName,
            examType: item.examType,
            score: item.score,
            date: item.date,
            aiFeedback: item.note,
            photoUrl: uploadedUrl,
            inputMethod: 'SMART_PHOTO_AI',
          }),
        });
      } else {
        await saveSyncedSchoolSchedule({
          studentId: item.studentId,
          sourcePhotoUrl: uploadedUrl,
          entries: item.entries,
        });
      }
      syncedCount += 1;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Chưa thể đồng bộ mục đang chờ.';
      remaining.push(item);
    }
  }

  writeOfflineCaptureQueue(remaining);
  return { syncedCount, remainingCount: remaining.length, lastError };
}
