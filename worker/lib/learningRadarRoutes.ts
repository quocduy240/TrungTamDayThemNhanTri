import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import type { WorkerEnv } from './types.ts';
import {
  AWARD_CATALOG,
  computeLearningRadarOverview,
  isInterventionOverdue,
  type AwardType,
  type CertificateTemplateId,
  type InterventionStatus,
  type InterventionTriggerType,
  type StudentAwardRecord,
} from '../../src/lib/learningRadarEngine.ts';
import {
  ALLOWED_AWARD_TYPES,
  ALLOWED_DIFFICULTIES,
  ALLOWED_STATUSES,
  ALLOWED_TEMPLATES,
  ALLOWED_TRIGGERS,
  ensureLearningRadarSchema,
  loadLearningRadarD1Inputs,
  mapInterventionRow,
  mapRemedialRow,
  randomHex,
  safeParseStringArray,
  sanitizeSafeHttpUrl,
  toNullableNum,
} from './learningRadarStore.ts';

export interface LearningRadarRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];
const ADMIN_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];

export async function handleLearningRadarRoutes(
  context: LearningRadarRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, user, requireRole, readJson, json, loadState } = context;
  if (!pathname.startsWith('/api/v1/learning-radar')) return null;

  const denied = requireRole(STAFF_ROLES);
  if (denied) return denied;

  if (method === 'GET' && pathname === '/api/v1/learning-radar/overview') {
    const [dbState, d1] = await Promise.all([loadState(env), loadLearningRadarD1Inputs(env.DB)]);
    return json(
      computeLearningRadarOverview({
        students: dbState.students || [],
        scores: dbState.scores || [],
        attendance: dbState.attendance || [],
        ...d1,
      }),
    );
  }

  if (method === 'GET' && pathname === '/api/v1/learning-radar/summary-badges') {
    const [dbState, d1] = await Promise.all([loadState(env), loadLearningRadarD1Inputs(env.DB)]);
    const overview = computeLearningRadarOverview({
      students: dbState.students || [],
      scores: dbState.scores || [],
      attendance: dbState.attendance || [],
      ...d1,
    });
    const openByStudent: Record<
      string,
      { count: number; weakTopic: string; status: string; slaDueAt: string; overdue: boolean }
    > = {};
    for (const inv of d1.interventions) {
      if (inv.status === 'RESOLVED') continue;
      const overdue = isInterventionOverdue(inv);
      const cur = openByStudent[inv.studentId];
      if (!cur) {
        openByStudent[inv.studentId] = {
          count: 1,
          weakTopic: inv.weakTopic || inv.subject || 'Cần kèm nền tảng',
          status: inv.status,
          slaDueAt: inv.slaDueAt,
          overdue,
        };
      } else {
        cur.count += 1;
        if (overdue) cur.overdue = true;
      }
    }
    return json({
      ok: true,
      under5Count: overview.summary.under5Count,
      openInterventionsCount: overview.summary.openInterventionsCount,
      overdueSlaCount: overview.summary.overdueSlaCount,
      risingStarCount: overview.summary.risingStarCount,
      openByStudent,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/learning-radar/interventions') {
    const d1 = await loadLearningRadarD1Inputs(env.DB);
    const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
    return json({
      ok: true,
      interventions: statusFilter ? d1.interventions.filter((i) => i.status === statusFilter) : d1.interventions,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/learning-radar/interventions') {
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    const body = await readJson<Record<string, unknown>>();
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) return json({ error: 'Thiếu mã học sinh (studentId).' }, 400);

    const dbState = await loadState(env);
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 404);

    const id = `intv_${randomHex(6)}`;
    const now = new Date();
    const nowIso = now.toISOString();
    const slaHours = Math.min(168, Math.max(12, Number(body.slaHours || 48)));
    const slaDueAt = new Date(now.getTime() + slaHours * 3600_000).toISOString();
    const rawTrigger = String(body.triggerType || 'UNDER_5').toUpperCase() as InterventionTriggerType;
    const triggerType = ALLOWED_TRIGGERS.includes(rawTrigger) ? rawTrigger : 'UNDER_5';

    await env.DB.prepare(
      'INSERT INTO learning_interventions (id, student_id, student_name, center_class, subject, trigger_type, baseline_score, latest_score, delta_score, weak_topic, action_plan, remedial_pack_id, assigned_tutor_id, assigned_tutor_name, status, sla_due_at, parent_contacted_at, resolution_note, resolved_score, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        student.id,
        student.fullName,
        student.centerClass,
        String(body.subject || student.enrolledSubjects?.[0] || 'Toán').trim().slice(0, 64),
        triggerType,
        toNullableNum(body.baselineScore),
        toNullableNum(body.latestScore),
        toNullableNum(body.deltaScore),
        String(body.weakTopic || '').trim().slice(0, 220),
        String(body.actionPlan || '').trim().slice(0, 500),
        String(body.remedialPackId || '').trim().slice(0, 80),
        String(body.assignedTutorId || '').trim().slice(0, 64),
        String(body.assignedTutorName || student.homeroomTeacher || 'Tổ GV Trả bài').trim().slice(0, 100),
        'OPEN',
        slaDueAt,
        '',
        '',
        null,
        String(user?.name || user?.email || 'Quản lý').trim().slice(0, 100),
        nowIso,
        nowIso,
      )
      .run();

    const saved = await env.DB.prepare(
      'SELECT id, student_id, student_name, center_class, subject, trigger_type, baseline_score, latest_score, delta_score, weak_topic, action_plan, remedial_pack_id, assigned_tutor_id, assigned_tutor_name, status, sla_due_at, parent_contacted_at, resolution_note, resolved_score, created_by, created_at, updated_at FROM learning_interventions WHERE id = ? LIMIT 1',
    ).bind(id).first<Record<string, unknown>>();
    return json({ ok: true, intervention: saved ? mapInterventionRow(saved) : null }, 201);
  }

  const patchIntvMatch = pathname.match(/^\/api\/v1\/learning-radar\/interventions\/([a-zA-Z0-9_-]{3,80})$/);
  if (method === 'PATCH' && patchIntvMatch) {
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    const id = patchIntvMatch[1];
    const existing = await env.DB.prepare(
      'SELECT id, status, weak_topic, action_plan, remedial_pack_id, assigned_tutor_name, parent_contacted_at, resolution_note, resolved_score FROM learning_interventions WHERE id = ? LIMIT 1',
    ).bind(id).first<Record<string, unknown>>();
    if (!existing) return json({ error: 'Không tìm thấy phiếu kèm cặp.' }, 404);

    const body = await readJson<Record<string, unknown>>();
    const rawStatus = String(body.status || existing.status || 'OPEN').toUpperCase() as InterventionStatus;
    await env.DB.prepare(
      'UPDATE learning_interventions SET status = ?, weak_topic = ?, action_plan = ?, remedial_pack_id = ?, assigned_tutor_name = ?, parent_contacted_at = ?, resolution_note = ?, resolved_score = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'OPEN',
        body.weakTopic !== undefined ? String(body.weakTopic || '').trim().slice(0, 220) : String(existing.weak_topic || ''),
        body.actionPlan !== undefined ? String(body.actionPlan || '').trim().slice(0, 500) : String(existing.action_plan || ''),
        body.remedialPackId !== undefined ? String(body.remedialPackId || '').trim().slice(0, 80) : String(existing.remedial_pack_id || ''),
        body.assignedTutorName !== undefined ? String(body.assignedTutorName || '').trim().slice(0, 100) : String(existing.assigned_tutor_name || ''),
        body.markParentContacted === true
          ? new Date().toISOString()
          : body.parentContactedAt !== undefined
            ? String(body.parentContactedAt || '').trim().slice(0, 40)
            : String(existing.parent_contacted_at || ''),
        body.resolutionNote !== undefined ? String(body.resolutionNote || '').trim().slice(0, 500) : String(existing.resolution_note || ''),
        body.resolvedScore !== undefined ? toNullableNum(body.resolvedScore) : toNullableNum(existing.resolved_score),
        new Date().toISOString(),
        id,
      )
      .run();

    const updated = await env.DB.prepare(
      'SELECT id, student_id, student_name, center_class, subject, trigger_type, baseline_score, latest_score, delta_score, weak_topic, action_plan, remedial_pack_id, assigned_tutor_id, assigned_tutor_name, status, sla_due_at, parent_contacted_at, resolution_note, resolved_score, created_by, created_at, updated_at FROM learning_interventions WHERE id = ? LIMIT 1',
    ).bind(id).first<Record<string, unknown>>();
    return json({ ok: true, intervention: updated ? mapInterventionRow(updated) : null });
  }

  if (method === 'GET' && pathname === '/api/v1/learning-radar/awards') {
    const d1 = await loadLearningRadarD1Inputs(env.DB);
    return json({ ok: true, awards: d1.awards });
  }

  if (method === 'POST' && pathname === '/api/v1/learning-radar/awards') {
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    const body = await readJson<Record<string, unknown>>();
    const rawItems = Array.isArray(body.items) ? body.items : [body];
    if (rawItems.length === 0 || rawItems.length > 40) {
      return json({ error: 'Số lượng giấy khen mỗi đợt phải từ 1 đến 40.' }, 400);
    }

    const dbState = await loadState(env);
    const studentMap = new Map((dbState.students || []).map((s) => [s.id, s]));
    const issuedByDefault = String(user?.name || 'Cô Nguyễn Thị Mẫn').trim().slice(0, 100);
    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const created: StudentAwardRecord[] = [];

    for (const raw of rawItems) {
      const item = (raw || {}) as Record<string, unknown>;
      const st = studentMap.get(String(item.studentId || '').trim().slice(0, 64));
      if (!st) continue;
      const rawType = String(item.awardType || 'MOST_IMPROVED').toUpperCase();
      const awardType = (ALLOWED_AWARD_TYPES.has(rawType) ? rawType : 'MOST_IMPROVED') as AwardType;
      const meta = AWARD_CATALOG.find((a) => a.type === awardType) || AWARD_CATALOG[2];
      const rawTpl = String(item.templateId || meta.defaultTemplate) as CertificateTemplateId;
      const templateId = ALLOWED_TEMPLATES.includes(rawTpl) ? rawTpl : 'GOLD_ROYAL_A4';
      const rec: StudentAwardRecord = {
        id: `awd_${randomHex(6)}`,
        awardCode: `NT-${today.slice(0, 4)}-${randomHex(3).toUpperCase()}`,
        studentId: st.id,
        studentName: st.fullName,
        centerClass: st.centerClass,
        school: st.school || '',
        awardType,
        title: String(item.title || meta.title).trim().slice(0, 120),
        reasonText: String(item.reasonText || meta.defaultReason).trim().slice(0, 400),
        subject: String(item.subject || '').trim().slice(0, 64),
        periodLabel: String(item.periodLabel || `Tháng ${today.slice(5, 7)}/${today.slice(0, 4)}`).trim().slice(0, 64),
        holisticIndex: Math.min(100, Math.max(0, Math.round(Number(item.holisticIndex || 0)))),
        masteryScore: Math.min(100, Math.max(0, Math.round(Number(item.masteryScore || 0)))),
        growthScore: Math.min(100, Math.max(0, Math.round(Number(item.growthScore || 0)))),
        selfLearningScore: Math.min(100, Math.max(0, Math.round(Number(item.selfLearningScore || 0)))),
        smartThinkingScore: Math.min(100, Math.max(0, Math.round(Number(item.smartThinkingScore || 0)))),
        issuedByName: String(item.issuedByName || issuedByDefault).trim().slice(0, 100),
        issuedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.issuedDate || '')) ? String(item.issuedDate) : today,
        templateId,
        createdAt: nowIso,
      };
      await env.DB.prepare(
        'INSERT INTO student_awards (id, award_code, student_id, student_name, center_class, school, award_type, title, reason_text, subject, period_label, holistic_index, mastery_score, growth_score, self_learning_score, smart_thinking_score, issued_by_name, issued_date, template_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          rec.id, rec.awardCode, rec.studentId, rec.studentName, rec.centerClass, rec.school,
          rec.awardType, rec.title, rec.reasonText, rec.subject, rec.periodLabel,
          rec.holisticIndex, rec.masteryScore, rec.growthScore, rec.selfLearningScore, rec.smartThinkingScore,
          rec.issuedByName, rec.issuedDate, rec.templateId, rec.createdAt,
        )
        .run();
      created.push(rec);
    }

    if (created.length === 0) return json({ error: 'Không có học sinh hợp lệ để tạo giấy khen.' }, 400);
    return json({ ok: true, awards: created }, 201);
  }

  const delAwardMatch = pathname.match(/^\/api\/v1\/learning-radar\/awards\/([a-zA-Z0-9_-]{3,80})$/);
  if (method === 'DELETE' && delAwardMatch) {
    const adminDenied = requireRole(ADMIN_ROLES);
    if (adminDenied) return adminDenied;
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    await env.DB.prepare('DELETE FROM student_awards WHERE id = ?').bind(delAwardMatch[1]).run();
    return json({ ok: true, deletedId: delAwardMatch[1] });
  }

  if (method === 'GET' && pathname === '/api/v1/learning-radar/remedial-packs') {
    const d1 = await loadLearningRadarD1Inputs(env.DB);
    return json({ ok: true, packs: d1.remedialPacks });
  }

  if (method === 'POST' && pathname === '/api/v1/learning-radar/remedial-packs') {
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    const body = await readJson<Record<string, unknown>>();
    const topicTitle = String(body.topicTitle || '').trim().slice(0, 180);
    const subject = String(body.subject || '').trim().slice(0, 64);
    if (!topicTitle || !subject) return json({ error: 'Vui lòng nhập tên chuyên đề và môn học.' }, 400);

    const id = String(body.id || '').trim().slice(0, 80) || `rem_${randomHex(6)}`;
    const gradeMin = Math.min(12, Math.max(6, Math.round(Number(body.gradeMin || 6))));
    const gradeMax = Math.min(12, Math.max(gradeMin, Math.round(Number(body.gradeMax || gradeMin))));
    const rawDiff = String(body.difficulty || 'FOUNDATION').toUpperCase();
    const difficulty = ALLOWED_DIFFICULTIES.includes(rawDiff as (typeof ALLOWED_DIFFICULTIES)[number]) ? rawDiff : 'FOUNDATION';
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO remedial_knowledge_packs (id, grade_min, grade_max, subject, topic_title, difficulty, duration_minutes, summary_points_json, resource_url, practice_slug, is_system, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET grade_min = excluded.grade_min, grade_max = excluded.grade_max, subject = excluded.subject, topic_title = excluded.topic_title, difficulty = excluded.difficulty, duration_minutes = excluded.duration_minutes, summary_points_json = excluded.summary_points_json, resource_url = excluded.resource_url, practice_slug = excluded.practice_slug, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
    )
      .bind(
        id,
        gradeMin,
        gradeMax,
        subject,
        topicTitle,
        difficulty,
        Math.min(90, Math.max(10, Math.round(Number(body.durationMinutes || 25)))),
        JSON.stringify(safeParseStringArray(body.summaryPoints, 8)),
        sanitizeSafeHttpUrl(body.resourceUrl),
        String(body.practiceSlug || '').trim().slice(0, 80),
        String(user?.name || user?.email || 'GV').trim().slice(0, 100),
        nowIso,
        nowIso,
      )
      .run();

    const saved = await env.DB.prepare(
      'SELECT id, grade_min, grade_max, subject, topic_title, difficulty, duration_minutes, summary_points_json, resource_url, practice_slug, is_system, updated_by, created_at, updated_at FROM remedial_knowledge_packs WHERE id = ? LIMIT 1',
    ).bind(id).first<Record<string, unknown>>();
    return json({ ok: true, pack: saved ? mapRemedialRow(saved) : null }, 201);
  }

  const delPackMatch = pathname.match(/^\/api\/v1\/learning-radar\/remedial-packs\/([a-zA-Z0-9_-]{3,80})$/);
  if (method === 'DELETE' && delPackMatch) {
    if (!env.DB) return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng.' }, 503);
    await ensureLearningRadarSchema(env.DB);
    const target = await env.DB.prepare('SELECT id, is_system FROM remedial_knowledge_packs WHERE id = ? LIMIT 1')
      .bind(delPackMatch[1])
      .first<{ id: string; is_system: number }>();
    if (!target) return json({ error: 'Không tìm thấy gói bổ túc.' }, 404);
    if (Number(target.is_system) === 1) {
      const adminDenied = requireRole(ADMIN_ROLES);
      if (adminDenied) return adminDenied;
    }
    await env.DB.prepare('DELETE FROM remedial_knowledge_packs WHERE id = ?').bind(delPackMatch[1]).run();
    return json({ ok: true, deletedId: delPackMatch[1] });
  }

  return json({ error: 'Endpoint Learning Radar không tồn tại.' }, 404);
}
