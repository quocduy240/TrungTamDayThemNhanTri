import type {
  AccessAuditLog,
  AuthPolicy,
  AuthUser,
  DatabaseState,
  DayOfWeek,
  Student,
  UserRole,
} from '../../src/types.ts';
import {
  DEFAULT_AUTH_POLICY,
  normalizePhoneVN,
} from '../../src/lib/identityPolicy.ts';
import { getVietnamClock } from '../../src/lib/quickClassEngine.ts';
import { SECURITY_HEADERS } from '../lib/security.ts';
import { getIsolateStateVersion } from '../lib/storage.ts';
import type { WorkerEnv, WorkerExecutionContext } from '../lib/types.ts';

export interface WorkerRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  ctx?: WorkerExecutionContext;
  user: AuthUser | null;
  requireRole: (roles?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number, cacheControl?: string) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
  saveState: (env: WorkerEnv, state: DatabaseState, expectedVersion?: number) => Promise<number>;
}

export type WorkerRouteHandler = (c: WorkerRouteContext) => Promise<Response | null>;

export const SUPER_ADMIN_EMAIL = 'duyweb5@gmail.com';
export const ADMIN_EMAIL = 'lethituman2021@gmail.com';
export const ADMIN_EMAIL_SECONDARY = 'trungtamnhantri2026@gmail.com';
export const ADMIN_EMAILS: readonly string[] = [ADMIN_EMAIL, ADMIN_EMAIL_SECONDARY];

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export const DEMO_ACCOUNTS: Record<UserRole, AuthUser> = {
  SUPER_ADMIN: {
    id: 'usr-super-admin',
    name: 'SuperAdmin Hệ thống Nhân Trí',
    email: SUPER_ADMIN_EMAIL,
    role: 'SUPER_ADMIN',
  },
  ADMIN: {
    id: 'usr-admin',
    name: 'Admin Quản trị Vận hành (Cô Mẫn)',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
  },
  MANAGER: {
    id: 'usr-manager',
    name: 'Cô Tâm — Người quản lý Học vụ & TKB',
    email: 'quanly@daythemnhantri.com',
    role: 'MANAGER',
  },
  TEACHER: {
    id: 'usr-teacher',
    name: 'Cô Nguyễn Thị Mẫn (GV Toán)',
    email: 'co.man@daythemnhantri.com',
    role: 'TEACHER',
    linkedTeacherId: 't-man',
  },
  PARENT: {
    id: 'usr-parent',
    name: 'Anh Nguyễn Văn Phúc (PH em Hòa & Quế Anh)',
    email: 'ph.phuchoa@gmail.com',
    role: 'PARENT',
    linkedStudentId: 'st-01',
    linkedStudentIds: ['st-01', 'st-11'],
  },
  STUDENT: {
    id: 'usr-student',
    name: 'Nguyễn Phúc Hòa (Lớp 6A1)',
    email: 'hoanp.6a1@daythemnhantri.com',
    role: 'STUDENT',
    linkedStudentId: 'st-01',
    linkedStudentIds: ['st-01'],
  },
};

const ALLOWED_SAMPLE_FILES = new Set([
  'IMG_9542_4ffccfa4.webp',
  'IMG_9538_cadb03a1.webp',
  'IMG_9534_fd106b28.webp',
]);

export function getAllowedStudentIds(user: AuthUser | null): string[] {
  if (!user) return [];
  const ids = new Set<string>();
  if (user.linkedStudentId) ids.add(user.linkedStudentId);
  if (Array.isArray(user.linkedStudentIds)) {
    user.linkedStudentIds.forEach((id) => {
      if (id) ids.add(id);
    });
  }
  return Array.from(ids);
}

export function generateParentLinkCode(grade: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `NT${grade}${suffix}`;
}

export function formatIcsSafeText(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function parseTimeRangeParts(timeRange: string): [string, string] {
  const parts = String(timeRange || '')
    .split(/[-–—]/)
    .map((p) => p.trim());
  const toHm = (raw: string | undefined, fallback: string) => {
    const m = (raw || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
    if (!m) return fallback;
    return `${m[1].padStart(2, '0')}${m[2]}00`;
  };
  return [toHm(parts[0], '071500'), toHm(parts[1], '084500')];
}

export function computeCurrentWeekYmdForDay(day: DayOfWeek): string {
  const clock = getVietnamClock();
  const [y, m, d] = clock.isoDate.split('-').map(Number);
  const baseUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDow = baseUtc.getUTCDay();
  const mondayOffset = jsDow === 0 ? -6 : 1 - jsDow;
  const dayIndexMap: Record<DayOfWeek, number> = { T2: 0, T3: 1, T4: 2, T5: 3, T6: 4, T7: 5 };
  baseUtc.setUTCDate(baseUtc.getUTCDate() + mondayOffset + (dayIndexMap[day] ?? 0));
  const yy = baseUtc.getUTCFullYear();
  const mm = String(baseUtc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(baseUtc.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function computeDynamicBillingPeriod(): { monthText: string; dueDate: string } {
  const clock = getVietnamClock();
  const [y, m] = clock.isoDate.split('-').map(Number);
  const monthText = `Tháng ${m}/${y}`;
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const dueDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-05`;
  return { monthText, dueDate };
}

export function json(data: unknown, status = 200, cacheControl = 'no-store'): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    ...SECURITY_HEADERS,
  };
  const stateVer = getIsolateStateVersion();
  if (stateVer !== null) {
    headers['X-State-Version'] = String(stateVer);
  }
  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}

export function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getPolicy(db: DatabaseState): AuthPolicy {
  return { ...DEFAULT_AUTH_POLICY, ...(db.authPolicy || {}) };
}

export function sanitizePolicyPatch(current: AuthPolicy, patch: Record<string, unknown>): AuthPolicy {
  const pickBool = (k: keyof AuthPolicy): boolean =>
    typeof patch[k] === 'boolean' ? (patch[k] as boolean) : Boolean(current[k]);
  const rawMinGrade =
    typeof patch.minGradeForPersonalGmail === 'number' || typeof patch.minGradeForPersonalGmail === 'string'
      ? Number(patch.minGradeForPersonalGmail)
      : current.minGradeForPersonalGmail;
  return {
    allowParentPhoneLogin: pickBool('allowParentPhoneLogin'),
    requireParentPinOrCode: pickBool('requireParentPinOrCode'),
    allowParentGmailLogin: pickBool('allowParentGmailLogin'),
    allowStudentCodeLogin: pickBool('allowStudentCodeLogin'),
    requirePhoneLast4ForStudentCode: pickBool('requirePhoneLast4ForStudentCode'),
    allowStudentParentPhoneLogin: pickBool('allowStudentParentPhoneLogin'),
    allowStudentParentGmailLogin: pickBool('allowStudentParentGmailLogin'),
    allowStudentPersonalGmail: pickBool('allowStudentPersonalGmail'),
    minGradeForPersonalGmail: Math.min(12, Math.max(6, Math.round(rawMinGrade || 8))),
    requireAuthForClassroom: pickBool('requireAuthForClassroom'),
    allowDemoPreview: false,
  };
}

export function appendAuditLog(
  db: DatabaseState,
  entry: Omit<AccessAuditLog, 'id' | 'createdAt'>,
): void {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: nowFormatted(),
    ...entry,
  });
  if (db.auditLogs.length > 100) {
    db.auditLogs = db.auditLogs.slice(0, 100);
  }
}

export function studentMatchesPhone(student: Student, normalizedPhone: string): boolean {
  if (!normalizedPhone || normalizedPhone.length < 8) return false;
  return (
    normalizePhoneVN(student.parentPhone) === normalizedPhone ||
    normalizePhoneVN(student.parentZalo) === normalizedPhone ||
    normalizePhoneVN(student.parentSecondaryPhone) === normalizedPhone
  );
}

export function studentMatchesSecret(student: Student, rawSecret: string): boolean {
  const sec = rawSecret.trim().toUpperCase();
  if (!sec || sec.length < 4) return false;
  return (
    Boolean(student.accessPin && student.accessPin.trim().toUpperCase() === sec) ||
    Boolean(student.parentLinkCode && student.parentLinkCode.trim().toUpperCase() === sec) ||
    student.code.trim().toUpperCase() === sec
  );
}

export function sanitizeEmailList(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;\n]/)
      : [];
  const cleaned = arr
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v) => v.length >= 5 && v.length <= 160 && v.includes('@'));
  return Array.from(new Set(cleaned)).slice(0, 5);
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function loadSafeSampleBase64(
  req: Request,
  env: WorkerEnv,
  filename: string,
): Promise<{ base64: string; mimeType: string } | null> {
  if (!ALLOWED_SAMPLE_FILES.has(filename)) return null;
  const assetUrl = new URL(`/assets/aistudio/${filename}`, req.url).toString();
  const res = env.ASSETS ? await env.ASSETS.fetch(assetUrl) : await fetch(assetUrl);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  return { base64: arrayBufferToBase64(buf), mimeType: 'image/webp' };
}

export const SAFE_R2_BACKUP_RE = /^nhantri-\d{4}-\d{2}-\d{2}(?:-[a-z0-9]+)?\.json$/;

export function readExpectedVersion(
  request: Request,
  bodyObj?: { expectedVersion?: unknown },
): number | undefined {
  const raw = request.headers.get('x-expected-version') ?? bodyObj?.expectedVersion;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}
