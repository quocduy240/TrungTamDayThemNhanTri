import type { DatabaseState, Student, UserRole } from '../../src/types.ts';
import type { WorkerRouteContext } from './routeContext.ts';
import { sanitizeText } from '../lib/nhantriExamCore.ts';
import { sanitizeSafeUrl } from '../../src/lib/contentStudioEngine.ts';
import { decodeBase64ToBytes } from '../lib/r2Media.ts';
import { SECURITY_HEADERS } from '../lib/security.ts';

const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];
const SITE_ORIGIN = 'https://daythemnhantri.com';

export interface PublicPortfolioScorePoint {
  label: string;
  subject: string;
  score: number;
  date: string;
}

export interface PublicPortfolioStemProject {
  id: string;
  projectTitle: string;
  stemTrack: string;
  summary: string;
  mediaUrl: string;
  demoUrl: string;
  teacherNote: string;
  publishedAt: string;
}

export interface PublicPortfolioAward {
  id: string;
  awardCode: string;
  awardType: string;
  title: string;
  reasonText: string;
  subject: string;
  periodLabel: string;
  issuedDate: string;
}

export interface PublicStudentPortfolioPayload {
  ok: true;
  student: {
    code: string;
    displayName: string;
    initials: string;
    centerClass: string;
    grade: number;
    school: string;
    academicYear: string;
  };
  scoreTrend: PublicPortfolioScorePoint[];
  latestAverageScore: number | null;
  attendance: {
    totalSessions: number;
    attendedSessions: number;
    attendanceRatePct: number;
  };
  stemProjects: PublicPortfolioStemProject[];
  awards: PublicPortfolioAward[];
  verification: {
    portfolioUrl: string;
    referralCode: string;
    referralUrl: string;
    verifiedAt: string;
  };
}

export function buildStudentInitials(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'HS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1];
  const prefix = parts
    .slice(0, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ');
  return `${prefix} ${last}`;
}

export function sanitizePublicPortfolioPayload(params: {
  student: Pick<Student, 'code' | 'fullName' | 'centerClass' | 'grade' | 'school'> &
    Record<string, unknown>;
  maskName?: boolean;
  academicYear?: string;
  scoreTrend: PublicPortfolioScorePoint[];
  attendance: { totalSessions: number; attendedSessions: number; attendanceRatePct: number };
  stemProjects: PublicPortfolioStemProject[];
  awards: PublicPortfolioAward[];
  verifiedAt?: string;
}): PublicStudentPortfolioPayload {
  const cleanCode = String(params.student.code || 'NT')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const fullName = sanitizeText(params.student.fullName || 'Học sinh Nhân Trí', 80);
  const initials = buildStudentInitials(fullName);
  const displayName = params.maskName ? initials : fullName;
  const referralCode = cleanCode.startsWith('NT-') ? cleanCode : `NT-${cleanCode}`;
  const portfolioUrl = `${SITE_ORIGIN}/ho-so/${encodeURIComponent(cleanCode)}`;
  const referralUrl = `${portfolioUrl}?ref=${encodeURIComponent(referralCode)}`;

  const validScores = params.scoreTrend
    .map((p) => ({
      label: sanitizeText(p.label, 40),
      subject: sanitizeText(p.subject, 50),
      score: Math.round(Number(p.score) * 100) / 100,
      date: sanitizeText(p.date, 20),
    }))
    .filter((p) => Number.isFinite(p.score) && p.score >= 0 && p.score <= 10);

  const latestAverageScore =
    validScores.length > 0
      ? Math.round(
          (validScores.reduce((acc, item) => acc + item.score, 0) / validScores.length) * 10,
        ) / 10
      : null;

  return {
    ok: true,
    student: {
      code: cleanCode,
      displayName,
      initials,
      centerClass: sanitizeText(params.student.centerClass || '', 48),
      grade: Math.max(1, Math.min(12, Math.round(Number(params.student.grade) || 6))),
      school: sanitizeText(params.student.school || 'Long Xuyên, An Giang', 100),
      academicYear: sanitizeText(params.academicYear || '2025-2026', 20),
    },
    scoreTrend: validScores.slice(-12),
    latestAverageScore,
    attendance: {
      totalSessions: Math.max(0, Math.round(params.attendance.totalSessions)),
      attendedSessions: Math.max(0, Math.round(params.attendance.attendedSessions)),
      attendanceRatePct: Math.max(0, Math.min(100, Math.round(params.attendance.attendanceRatePct))),
    },
    stemProjects: params.stemProjects.slice(0, 12).map((p) => ({
      id: sanitizeText(p.id, 60),
      projectTitle: sanitizeText(p.projectTitle, 140),
      stemTrack: sanitizeText(p.stemTrack, 60),
      summary: sanitizeText(p.summary, 420),
      mediaUrl: sanitizeSafeUrl(p.mediaUrl, true) || '',
      demoUrl: sanitizeSafeUrl(p.demoUrl, false) || '',
      teacherNote: sanitizeText(p.teacherNote, 260),
      publishedAt: sanitizeText(p.publishedAt, 32),
    })),
    awards: params.awards.slice(0, 12).map((a) => ({
      id: sanitizeText(a.id, 60),
      awardCode: sanitizeText(a.awardCode, 40),
      awardType: sanitizeText(a.awardType, 40),
      title: sanitizeText(a.title, 120),
      reasonText: sanitizeText(a.reasonText, 240),
      subject: sanitizeText(a.subject, 60),
      periodLabel: sanitizeText(a.periodLabel, 40),
      issuedDate: sanitizeText(a.issuedDate, 24),
    })),
    verification: {
      portfolioUrl,
      referralCode,
      referralUrl,
      verifiedAt: params.verifiedAt || new Date().toISOString(),
    },
  };
}

function buildScoreTrendForStudent(db: DatabaseState, studentId: string): PublicPortfolioScorePoint[] {
  const points: PublicPortfolioScorePoint[] = [];
  const schoolScores = (db.schoolScores || []).filter((s) => s.studentId === studentId);
  for (const rec of schoolScores) {
    const rawVal = rec.tbmVal ?? rec.provisionalTbm ?? rec.ckVal ?? rec.gkVal;
    const val = rawVal !== null && rawVal !== undefined && rawVal !== '' ? Number(rawVal) : NaN;
    if (!Number.isFinite(val)) continue;
    points.push({
      label: `${rec.semester} · ${rec.subjectCode}`,
      subject: rec.subjectCode,
      score: val,
      date: rec.updatedAt || '',
    });
  }

  const centerScores = (db.scores || [])
    .filter((s) => s.studentId === studentId && Number.isFinite(Number(s.score)))
    .slice()
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  for (const s of centerScores) {
    points.push({
      label: s.date ? s.date.slice(5, 10) : s.examType,
      subject: s.subject,
      score: Number(s.score),
      date: s.date || '',
    });
  }

  return points.slice(-10);
}

function buildAttendanceSummaryForStudent(
  db: DatabaseState,
  studentId: string,
): { totalSessions: number; attendedSessions: number; attendanceRatePct: number } {
  const rows = (db.attendance || []).filter((a) => a.studentId === studentId);
  const totalSessions = rows.length;
  if (totalSessions === 0) {
    return { totalSessions: 0, attendedSessions: 0, attendanceRatePct: 100 };
  }
  const attendedSessions = rows.filter(
    (a) => a.status === 'PRESENT' || a.status === 'LATE' || a.status === 'MAKEUP_EVENING',
  ).length;
  return {
    totalSessions,
    attendedSessions,
    attendanceRatePct: Math.round((attendedSessions / totalSessions) * 100),
  };
}

export async function handleStudentPortfolioRoutes(
  c: WorkerRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, requireRole, readJson, json, loadState } = c;

  // Public R2 STEM showcase image stream
  const stemMediaMatch = pathname.match(
    /^\/api\/v1\/media\/stem-showcase\/([A-Za-z0-9_-]{2,32})\/([A-Za-z0-9_.-]{3,96})$/,
  );
  if (method === 'GET' && stemMediaMatch) {
    const bucket = env.R2_MEDIA || env.MEDIA_BUCKET;
    if (!bucket) return json({ error: 'Kho lưu trữ media R2 chưa được gắn kết.' }, 404);
    const key = `public/stem-showcase/${stemMediaMatch[1]}/${stemMediaMatch[2]}`;
    const obj = await bucket.get(key);
    if (!obj) return json({ error: 'Không tìm thấy ảnh sản phẩm STEM.' }, 404);
    const headers = new Headers(SECURITY_HEADERS);
    headers.set('Content-Type', obj.httpMetadata?.contentType || 'image/webp');
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new Response(obj.body, { status: 200, headers });
  }

  // Public Digital Portfolio endpoint (STRICT ZERO PII)
  const publicMatch = pathname.match(/^\/api\/v1\/public\/portfolio\/([A-Za-z0-9_-]{2,48})\/?$/);
  if (method === 'GET' && publicMatch) {
    const requestedCode = decodeURIComponent(publicMatch[1]).trim().toUpperCase();
    const maskName = url.searchParams.get('mask') === '1';
    const tokenParam = sanitizeText(url.searchParams.get('token') || '', 80);

    const db = await loadState(env);
    const student = (db.students || []).find(
      (s) => s.code.trim().toUpperCase() === requestedCode || s.id.toUpperCase() === requestedCode,
    );
    if (!student) {
      return json({ error: 'Không tìm thấy Hồ sơ Năng lực Số cho mã học sinh này.' }, 404);
    }

    const stemProjects: PublicPortfolioStemProject[] = [];
    const awards: PublicPortfolioAward[] = [];

    if (env.DB) {
      try {
        const stemRows = await env.DB.prepare(
          'SELECT id, public_token, project_title, stem_track, summary, media_url, demo_url, teacher_note, published_at FROM student_stem_portfolios WHERE (student_id = ? OR UPPER(student_code) = ?) AND is_public = 1 ORDER BY published_at DESC LIMIT 12',
        )
          .bind(student.id, student.code.toUpperCase())
          .all<Record<string, unknown>>();
        for (const row of stemRows.results || []) {
          if (tokenParam && row.public_token && String(row.public_token) !== tokenParam) {
            continue;
          }
          stemProjects.push({
            id: String(row.id || ''),
            projectTitle: String(row.project_title || ''),
            stemTrack: String(row.stem_track || 'STEM'),
            summary: String(row.summary || ''),
            mediaUrl: String(row.media_url || ''),
            demoUrl: String(row.demo_url || ''),
            teacherNote: String(row.teacher_note || ''),
            publishedAt: String(row.published_at || ''),
          });
        }
      } catch {
        // Non-blocking if migration pending
      }

      try {
        const awardRows = await env.DB.prepare(
          'SELECT id, award_code, award_type, title, reason_text, subject, period_label, issued_date FROM student_awards WHERE student_id = ? ORDER BY issued_date DESC LIMIT 12',
        )
          .bind(student.id)
          .all<Record<string, unknown>>();
        for (const row of awardRows.results || []) {
          awards.push({
            id: String(row.id || ''),
            awardCode: String(row.award_code || ''),
            awardType: String(row.award_type || 'Khen thưởng'),
            title: String(row.title || ''),
            reasonText: String(row.reason_text || ''),
            subject: String(row.subject || 'Tổng hợp'),
            periodLabel: String(row.period_label || ''),
            issuedDate: String(row.issued_date || ''),
          });
        }
      } catch {
        // Non-blocking
      }
    }

    const payload = sanitizePublicPortfolioPayload({
      student: student as Student & Record<string, unknown>,
      maskName,
      scoreTrend: buildScoreTrendForStudent(db, student.id),
      attendance: buildAttendanceSummaryForStudent(db, student.id),
      stemProjects,
      awards,
    });

    return json(payload, 200, 'public, max-age=120');
  }

  // Staff list STEM portfolios
  if (method === 'GET' && pathname === '/api/v1/staff/portfolio') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;
    if (!env.DB) return json({ ok: true, items: [] });
    const studentId = sanitizeText(url.searchParams.get('studentId') || '', 80);
    const rows = studentId
      ? await env.DB.prepare(
          'SELECT * FROM student_stem_portfolios WHERE student_id = ? ORDER BY published_at DESC LIMIT 50',
        )
          .bind(studentId)
          .all<Record<string, unknown>>()
      : await env.DB.prepare(
          'SELECT * FROM student_stem_portfolios ORDER BY published_at DESC LIMIT 80',
        ).all<Record<string, unknown>>();
    return json({ ok: true, items: rows.results || [] });
  }

  // Staff publish / update STEM portfolio showcase item (supports R2 upload under public/stem-showcase/...)
  if (method === 'POST' && pathname === '/api/v1/staff/portfolio') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);

    const body = await readJson<{
      id?: string;
      studentId?: string;
      studentCode?: string;
      projectTitle?: string;
      stemTrack?: string;
      summary?: string;
      mediaUrl?: string;
      imageBase64?: string;
      mimeType?: string;
      demoUrl?: string;
      teacherNote?: string;
      isPublic?: boolean;
    }>();

    const db = await loadState(env);
    const key = sanitizeText(body.studentId || body.studentCode || '', 80);
    const student = (db.students || []).find(
      (s) => s.id === key || s.code.toUpperCase() === key.toUpperCase(),
    );
    if (!student) return json({ error: 'Không tìm thấy học sinh để gắn dự án STEM.' }, 404);

    const projectTitle = sanitizeText(body.projectTitle || '', 140);
    const summary = sanitizeText(body.summary || '', 420);
    if (!projectTitle || !summary) {
      return json({ error: 'Vui lòng nhập tên dự án STEM và mô tả ngắn.' }, 400);
    }

    const safeCode = student.code.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase() || 'STUDENT';
    let mediaUrl = sanitizeSafeUrl(body.mediaUrl || '', true) || '';

    if (body.imageBase64 && typeof body.imageBase64 === 'string') {
      try {
        const decoded = decodeBase64ToBytes(body.imageBase64, body.mimeType || 'image/webp');
        const bucket = env.R2_MEDIA || env.MEDIA_BUCKET;
        if (bucket) {
          const fileName = `${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}.${decoded.ext}`;
          const r2Key = `public/stem-showcase/${safeCode}/${fileName}`;
          await bucket.put(r2Key, decoded.bytes, {
            httpMetadata: {
              contentType: decoded.mimeType,
              cacheControl: 'public, max-age=31536000, immutable',
            },
          });
          mediaUrl = `/api/v1/media/stem-showcase/${safeCode}/${fileName}`;
        }
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Ảnh sản phẩm STEM không hợp lệ.' },
          400,
        );
      }
    }

    const nowIso = new Date().toISOString();
    const id = sanitizeText(body.id || '', 64) || `stem_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const publicToken = `ptk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const stemTrack = sanitizeText(body.stemTrack || 'STEM Robotics & Coding', 60);
    const demoUrl = sanitizeSafeUrl(body.demoUrl || '', false) || '';
    const teacherNote = sanitizeText(body.teacherNote || '', 260);
    const isPublic = body.isPublic === false ? 0 : 1;

    await env.DB.prepare(
      'INSERT INTO student_stem_portfolios (id, student_id, student_code, public_token, project_title, stem_track, summary, media_url, demo_url, teacher_note, is_public, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET project_title = excluded.project_title, stem_track = excluded.stem_track, summary = excluded.summary, media_url = CASE WHEN excluded.media_url != ? THEN excluded.media_url ELSE media_url END, demo_url = excluded.demo_url, teacher_note = excluded.teacher_note, is_public = excluded.is_public, updated_at = excluded.updated_at',
    )
      .bind(
        id,
        student.id,
        safeCode,
        publicToken,
        projectTitle,
        stemTrack,
        summary,
        mediaUrl,
        demoUrl,
        teacherNote,
        isPublic,
        nowIso,
        nowIso,
        nowIso,
        '',
      )
      .run();

    return json(
      {
        ok: true,
        id,
        studentCode: safeCode,
        publicToken,
        portfolioUrl: `${SITE_ORIGIN}/ho-so/${encodeURIComponent(safeCode)}`,
        mediaUrl,
      },
      201,
    );
  }

  return null;
}
