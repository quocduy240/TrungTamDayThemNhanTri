import type { AuthUser, DatabaseState, Student, UserRole } from '../../src/types.ts';
import type { WorkerEnv } from './types.ts';
import { getSessionSecret, isWorkerRateLimited, SECURITY_HEADERS } from './security.ts';
import { listStudentRecitationLogs, type DailyRecitationLogRecord } from './pocketCheckinRoutes.ts';
import {
  getWeeklyPracticeSummary,
  type WeeklyPracticeDigestSummary,
} from './practiceArenaRoutes.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../../src/lib/vietqr.ts';

export interface ParentDigestRouteContext {
  request: Request;
  method: string;
  pathname: string;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

const DIGEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function signDigestPayload(payloadB64: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`nhantri-weekly-digest:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return toBase64Url(new Uint8Array(sigBuf));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function issueWeeklyDigestToken(
  studentId: string,
  secret: string,
): Promise<{ token: string; expiresAt: string }> {
  const exp = Date.now() + DIGEST_TTL_MS;
  const payload = JSON.stringify({ sid: studentId, exp });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const sigB64 = await signDigestPayload(payloadB64, secret);
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export async function verifyWeeklyDigestToken(
  token: string,
  secret: string,
): Promise<{ ok: true; studentId: string; exp: number } | { ok: false; error: string }> {
  const clean = String(token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) {
    return { ok: false, error: 'Đường dẫn Sổ liên lạc không hợp lệ.' };
  }
  const payloadB64 = clean.slice(0, dotIdx);
  const providedSig = clean.slice(dotIdx + 1);
  const expectedSig = await signDigestPayload(payloadB64, secret);
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return { ok: false, error: 'Mã xác thực Sổ liên lạc không hợp lệ.' };
  }
  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) {
    return { ok: false, error: 'Dữ liệu liên kết Sổ liên lạc bị hỏng.' };
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sid?: unknown;
      exp?: unknown;
    };
    const sid = String(parsed.sid || '').trim();
    const exp = Number(parsed.exp || 0);
    if (!sid || !Number.isFinite(exp)) {
      return { ok: false, error: 'Liên kết Sổ liên lạc thiếu thông tin học sinh.' };
    }
    if (Date.now() > exp) {
      return { ok: false, error: 'Liên kết Sổ liên lạc tuần này đã hết hạn 14 ngày. Vui lòng xin thầy cô cấp liên kết mới.' };
    }
    return { ok: true, studentId: sid, exp };
  } catch {
    return { ok: false, error: 'Không thể giải mã liên kết Sổ liên lạc.' };
  }
}

export function buildWeeklyDigestPayload(
  db: DatabaseState,
  student: Student,
  recitationLogs: DailyRecitationLogRecord[],
  expiresAtIso: string,
  practiceSummary?: WeeklyPracticeDigestSummary | null,
) {
  const now = Date.now();
  const fourteenDaysAgo = now - 14 * 24 * 60 * 60 * 1000;

  const recentAttendance = (db.attendance || [])
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 12);

  const presentCount = recentAttendance.filter((a) => a.status === 'PRESENT').length;
  const lateCount = recentAttendance.filter((a) => a.status === 'LATE').length;
  const absentCount = recentAttendance.filter(
    (a) => a.status === 'ABSENT' || a.status === 'EXCUSED',
  ).length;

  const latestScores = (db.scores || [])
    .filter((sc) => sc.studentId === student.id)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 8)
    .map((sc) => ({
      id: sc.id,
      subject: sc.subject,
      examType: sc.examType,
      score: sc.score,
      maxScore: sc.maxScore || 10,
      examDate: sc.date,
      verified: Boolean(sc.verified),
    }));

  const unpaidTuition = (db.tuition || [])
    .filter((t) => t.studentId === student.id && t.status !== 'PAID')
    .sort((a, b) => String(b.monthLabel || '').localeCompare(String(a.monthLabel || '')))[0];

  let tuitionCard: {
    monthLabel: string;
    remainingAmount: number;
    dueDate: string;
    status: string;
    bankName: string;
    bankAccount: string;
    bankOwner: string;
    transferMemo: string;
    vietQrUrl: string;
  } | null = null;

  const cfg = db.siteConfigOverrides || {};
  if (unpaidTuition) {
    const remaining = Math.max(0, (unpaidTuition.totalAmount || 0) - (unpaidTuition.paidAmount || 0));
    const memo = buildTuitionTransferMemo(student.code || student.fullName, unpaidTuition.monthLabel);
    const bankName = cfg.bankName || 'Vietcombank';
    const bankAccount = cfg.bankAccount || '';
    const bankOwner = cfg.bankOwner || 'TRUNG TAM NHAN TRI';
    tuitionCard = {
      monthLabel: unpaidTuition.monthLabel,
      remainingAmount: remaining,
      dueDate: unpaidTuition.dueDate,
      status: unpaidTuition.status,
      bankName,
      bankAccount,
      bankOwner,
      transferMemo: memo,
      vietQrUrl: bankAccount
        ? buildVietQrUrl({
            bankName,
            accountNo: bankAccount,
            accountName: bankOwner,
            amount: remaining,
            memo,
          })
        : '',
    };
  }

  const recentRecitations = recitationLogs
    .filter((r) => {
      const ts = new Date(r.sessionDate || r.updatedAt || 0).getTime();
      return !Number.isFinite(ts) || ts >= fourteenDaysAgo || recitationLogs.length <= 7;
    })
    .slice(0, 10);

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    expiresAt: expiresAtIso,
    center: {
      brandName: cfg.centerName || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      hotline: cfg.hotlineZalo || '0383.884.575',
      zaloUrl: cfg.zaloUrl || 'https://zalo.me/0383884575',
      address:
        [cfg.campus1, cfg.campus2].filter(Boolean).join(' · ') ||
        '35 Lý Thường Kiệt & 80B Lê Lợi, P. Long Xuyên, An Giang',
    },
    student: {
      code: student.code,
      fullName: student.fullName,
      grade: student.grade,
      centerClass: student.centerClass,
      school: student.school,
      parentName: student.parentName,
    },
    attendanceSummary: {
      totalRecent: recentAttendance.length,
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      items: recentAttendance.slice(0, 7).map((a) => ({
        date: a.date,
        shiftLabel: a.shiftLabel,
        status: a.status,
        note: a.note || '',
      })),
    },
    recitations: recentRecitations,
    latestScores,
    tuitionCard,
    practiceSummary: practiceSummary || {
      daysWindow: 7,
      attemptCount: 0,
      avgScore10: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      weakTags: [],
      recentTopics: [],
    },
  };
}

export function buildWeeklyZaloShareText(
  student: Student,
  digestUrl: string,
  latestRecitation?: DailyRecitationLogRecord,
): string {
  const statusText = latestRecitation
    ? latestRecitation.status === 'GOOD'
      ? 'Thuộc bài tốt'
      : latestRecitation.status === 'NEED_HELP'
        ? 'Cần kèm thêm'
        : 'Chưa hoàn thành bài tập'
    : 'Đã cập nhật chuyên cần & điểm mới nhất';

  return [
    `[Trung Tâm Nhân Trí] Kính gửi Phụ huynh em ${student.fullName} (${student.centerClass}):`,
    `• Ca trả bài gần nhất: ${statusText}${latestRecitation?.tags?.length ? ` (${latestRecitation.tags.join(', ')})` : ''}`,
    `• Xem Sổ liên lạc tuần 1-chạm (chuyên cần, trả bài, điểm TT22): ${digestUrl}`,
    `Cần trao đổi thêm, quý phụ huynh nhắn trực tiếp Cô Mẫn (0383.884.575). Trân trọng!`,
  ].join('\n');
}

export async function handleParentDigestRoutes(
  params: ParentDigestRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState } = params;

  // 1. Authenticated issue endpoint (TEACHER+ or PARENT for own linked student)
  if (method === 'POST' && pathname === '/api/v1/digest/issue') {
    const denied = requireRole(['TEACHER', 'MANAGER', 'PARENT']);
    if (denied) return denied;

    const body = await readJson<Record<string, unknown>>();
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      return json({ error: 'Thiếu mã học sinh (studentId).' }, 400);
    }

    const db = await loadState(env);
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      return json({ error: 'Không tìm thấy học sinh.' }, 404);
    }

    if (user?.role === 'PARENT' && !canUserAccessStudent(user, student.id)) {
      return json({ error: 'Phụ huynh chỉ được tạo Sổ liên lạc cho con em đã liên kết.' }, 403);
    }

    const secret = getSessionSecret(env);
    const issued = await issueWeeklyDigestToken(student.id, secret);
    const reqOrigin = new URL(request.url).origin;
    const baseOrigin = reqOrigin.includes('localhost') || reqOrigin.includes('127.0.0.1')
      ? reqOrigin
      : 'https://daythemnhantri.com';
    const path = `/so-lien-lac/${issued.token}`;
    const url = `${baseOrigin}${path}`;

    const recentLogs = await listStudentRecitationLogs(env.DB, student.id, 3);
    const zaloText = buildWeeklyZaloShareText(student, url, recentLogs[0]);

    return json({
      ok: true,
      token: issued.token,
      path,
      url,
      expiresAt: issued.expiresAt,
      zaloText,
    });
  }

  // 2. Public read-only token digest endpoint (Edge-friendly 5 min cache, strictly single-student scoped)
  const publicMatch = pathname.match(/^\/api\/v1\/public\/digest\/([A-Za-z0-9._-]+)$/);
  if (method === 'GET' && publicMatch) {
    if (isWorkerRateLimited(request, 'public-digest', 30, 60_000)) {
      return json({ error: 'Bạn truy cập hơi nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }

    const token = decodeURIComponent(publicMatch[1]);
    const secret = getSessionSecret(env);
    const verified = await verifyWeeklyDigestToken(token, secret);
    if (!verified.ok) {
      return json({ error: verified.error }, 401);
    }

    const db = await loadState(env);
    const student = (db.students || []).find((s) => s.id === verified.studentId);
    if (!student) {
      return json({ error: 'Không tìm thấy hồ sơ học sinh cho Sổ liên lạc này.' }, 404);
    }

    const [recitations, practiceSummary] = await Promise.all([
      listStudentRecitationLogs(env.DB, student.id, 14),
      getWeeklyPracticeSummary(env.DB, student.id, 7),
    ]);
    const payload = buildWeeklyDigestPayload(
      db,
      student,
      recitations,
      new Date(verified.exp).toISOString(),
      practiceSummary,
    );

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, max-age=300',
      },
    });
  }

  return null;
}
