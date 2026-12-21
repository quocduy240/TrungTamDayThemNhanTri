import type { UserRole } from '../../src/types.ts';
import type { WorkerRouteContext } from './routeContext.ts';
import {
  completeMicroRemedialTaskAndCloseLoop,
  evaluateStudentRemedialTriggers,
  getClassPedagogyBriefing,
} from '../lib/closedLoopPedagogyCore.ts';
import {
  sanitizeText,
  type NhanTriExamQuestion,
  type NhanTriExamSections,
} from '../lib/nhantriExamCore.ts';
import { getFallbackMiniExamByGrade } from '../../src/lib/smartDiagnosticMatcher.ts';

const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];

interface PublicMiniExamQuestion {
  id: string;
  topic: string;
  stem: string;
  options: Array<{ key: string; text: string }>;
  correctKey: string;
  explanation: string;
}

function extractPublicMcqFromSections(rawJson: string): PublicMiniExamQuestion[] {
  try {
    const parsed = JSON.parse(rawJson) as Partial<NhanTriExamSections>;
    const list: NhanTriExamQuestion[] = Array.isArray(parsed.part1_mcq) ? parsed.part1_mcq : [];
    const out: PublicMiniExamQuestion[] = [];
    for (const q of list) {
      if (!q || !q.id || !q.stem || !Array.isArray(q.options) || q.options.length < 2) continue;
      const correctOption = q.options.find((o) => o.isCorrect);
      const correctKey = String(q.correctAnswer || correctOption?.key || 'A')
        .trim()
        .toUpperCase()
        .slice(0, 2);
      out.push({
        id: String(q.id),
        topic: sanitizeText(q.topic || q.chapter || 'Toán trọng tâm', 90),
        stem: sanitizeText(q.stem, 320),
        options: q.options.slice(0, 4).map((o, idx) => ({
          key: String(o.key || String.fromCharCode(65 + idx)).toUpperCase(),
          text: sanitizeText(o.text, 160),
        })),
        correctKey,
        explanation: sanitizeText(q.explanation || 'Áp dụng kiến thức chuẩn chương trình GDPT 2018.', 220),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function handleClosedLoopRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { method, pathname, url, env, user, requireRole, readJson, json, loadState } = c;

  if (method === 'GET' && pathname === '/api/v1/pedagogy/class-briefing') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;
    const centerClass = sanitizeText(url.searchParams.get('centerClass') || '', 60);
    const sessionDate = sanitizeText(url.searchParams.get('date') || '', 20) || undefined;
    const db = await loadState(env);
    const briefing = await getClassPedagogyBriefing(env, db, centerClass, sessionDate);
    return json(briefing);
  }

  const completeMatch = pathname.match(/^\/api\/v1\/pedagogy\/remedial-tasks\/([^/]+)\/complete$/);
  if (method === 'POST' && completeMatch) {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;
    const taskId = decodeURIComponent(completeMatch[1]);
    const body = await readJson<{
      studentId?: string;
      studentName?: string;
      centerClass?: string;
      resolutionNote?: string;
      boxLevel?: number;
    }>();
    const db = await loadState(env);
    const st = body.studentId
      ? (db.students || []).find((s) => s.id === body.studentId || s.code === body.studentId)
      : undefined;

    const outcome = await completeMicroRemedialTaskAndCloseLoop(env, {
      taskId,
      studentId: st?.id || body.studentId,
      studentName: st?.fullName || body.studentName,
      centerClass: st?.centerClass || body.centerClass,
      resolvedBy: user?.name || 'Giáo viên',
      resolutionNote: body.resolutionNote,
      boxLevel: typeof body.boxLevel === 'number' ? body.boxLevel : undefined,
    });
    return json({ ok: true, ...outcome });
  }

  if (method === 'POST' && pathname === '/api/v1/pedagogy/evaluate') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;
    const body = await readJson<{
      studentId?: string;
      subject?: string;
      topic?: string;
      score?: number;
      srsWrongCount?: number;
      assignedSessionDate?: string;
    }>();
    const studentId = sanitizeText(body.studentId || '', 80);
    if (!studentId) return json({ error: 'Thiếu mã học sinh cần đánh giá.' }, 400);
    const db = await loadState(env);
    const st = (db.students || []).find((s) => s.id === studentId || s.code === studentId);
    const result = await evaluateStudentRemedialTriggers(env, {
      studentId: st?.id || studentId,
      studentName: st?.fullName,
      centerClass: st?.centerClass,
      subject: sanitizeText(body.subject || 'Toán', 80),
      topic: sanitizeText(body.topic || '', 140) || undefined,
      score: typeof body.score === 'number' ? body.score : undefined,
      srsWrongCount: typeof body.srsWrongCount === 'number' ? body.srsWrongCount : undefined,
      triggerSource: typeof body.score === 'number' ? 'TT22_SCORE' : 'MANUAL',
      assignedSessionDate: body.assignedSessionDate,
    });
    return json({ ok: true, ...result });
  }

  if (method === 'GET' && pathname === '/api/v1/public/mini-exam') {
    const rawGrade = Number(url.searchParams.get('grade') || 9);
    const grade = Number.isFinite(rawGrade) ? Math.max(1, Math.min(12, Math.round(rawGrade))) : 9;
    let questions: PublicMiniExamQuestion[] = [];
    let examTitle = `Mini-Test chẩn đoán nhanh 5 câu — Toán lớp ${grade}`;
    let source: 'D1_EXAMS' | 'FALLBACK_BANK' = 'FALLBACK_BANK';

    if (env.DB) {
      try {
        const rows = await env.DB.prepare(
          'SELECT id, title, custom_title, grade, questions_json FROM nhantri_exams WHERE visibility = ? AND grade = ? ORDER BY updated_at DESC LIMIT 4',
        )
          .bind('published', grade)
          .all<Record<string, unknown>>();
        for (const r of rows.results || []) {
          const extracted = extractPublicMcqFromSections(String(r.questions_json || ''));
          if (extracted.length > 0) {
            questions.push(...extracted);
            if (source === 'FALLBACK_BANK') {
              examTitle = sanitizeText(r.custom_title || r.title || examTitle, 140);
              source = 'D1_EXAMS';
            }
          }
          if (questions.length >= 5) break;
        }
      } catch {
        // Fallback to deterministic grade bank
      }
    }

    if (questions.length < 5) {
      const fallback = getFallbackMiniExamByGrade(grade);
      const seen = new Set(questions.map((q) => q.id));
      for (const fq of fallback.questions) {
        if (questions.length >= 5) break;
        if (!seen.has(fq.id)) {
          questions.push(fq);
          seen.add(fq.id);
        }
      }
    } else {
      questions = questions.slice(0, 5);
    }

    return json(
      {
        ok: true,
        grade,
        title: examTitle,
        source,
        questions,
      },
      200,
      'public, max-age=300',
    );
  }

  return null;
}
