import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, DatabaseState, UserRole } from '../src/types.ts';
import {
  AWARD_CATALOG,
  computeLearningRadarOverview,
  DEFAULT_REMEDIAL_PACKS,
  isInterventionOverdue,
  type AwardType,
  type CertificateTemplateId,
  type InterventionStatus,
  type InterventionTriggerType,
  type LearningInterventionRecord,
  type PracticeAttemptLite,
  type RecitationLogLite,
  type RemedialKnowledgePack,
  type StudentAwardRecord,
} from '../src/lib/learningRadarEngine.ts';

type AuthedRequest = express.Request & { user?: AuthUser };

const DATA_DIR = path.resolve(process.cwd(), 'data');
const INTERVENTIONS_FILE = path.join(DATA_DIR, 'learning-interventions.json');
const AWARDS_FILE = path.join(DATA_DIR, 'student-awards.json');
const REMEDIAL_FILE = path.join(DATA_DIR, 'remedial-knowledge-packs.json');
const RECITATION_FILE = path.join(DATA_DIR, 'daily-recitation-logs.json');
const PRACTICE_FILE = path.join(DATA_DIR, 'student-practice-attempts.json');

const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];
const ADMIN_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];
const ALLOWED_TRIGGERS: readonly InterventionTriggerType[] = [
  'UNDER_5',
  'SCORE_DROP',
  'MISSING_RECITATION',
  'MANUAL',
];
const ALLOWED_STATUSES: readonly InterventionStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
const ALLOWED_TEMPLATES: readonly CertificateTemplateId[] = [
  'GOLD_ROYAL_A4',
  'COMEBACK_STAR_A4',
  'MINI_A5_DUAL',
  'CONGRATS_BADGE_SHEET',
];
const ALLOWED_DIFFICULTIES = ['FOUNDATION', 'BRIDGE', 'EXAM_CORE'] as const;
const ALLOWED_AWARD_TYPES = new Set<string>(AWARD_CATALOG.map((a) => a.type));

function readJsonList<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonList<T>(filePath: string, list: T[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list.slice(0, 1500), null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function sanitizeSafeHttpUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return '';
  }
  return '';
}

function toNullableNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function ensureLocalRemedialPacks(): RemedialKnowledgePack[] {
  const existing = readJsonList<RemedialKnowledgePack>(REMEDIAL_FILE);
  if (existing.length > 0) return existing;
  const nowIso = new Date().toISOString();
  const seeded: RemedialKnowledgePack[] = DEFAULT_REMEDIAL_PACKS.map((p) => ({
    ...p,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
  writeJsonList(REMEDIAL_FILE, seeded);
  return seeded;
}

function loadLocalInputs() {
  const recitations = readJsonList<RecitationLogLite>(RECITATION_FILE);
  const practiceAttempts = readJsonList<PracticeAttemptLite>(PRACTICE_FILE);
  const interventions = readJsonList<LearningInterventionRecord>(INTERVENTIONS_FILE);
  const awards = readJsonList<StudentAwardRecord>(AWARDS_FILE);
  const remedialPacks = ensureLocalRemedialPacks();
  return { recitations, practiceAttempts, interventions, awards, remedialPacks };
}

export function registerLearningRadarExpressRoutes(deps: {
  app: express.Express;
  loadDb: () => DatabaseState;
  requireAuth: (allowed?: UserRole[]) => express.RequestHandler;
}): void {
  const { app, loadDb, requireAuth } = deps;

  app.get('/api/v1/learning-radar/overview', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDb();
    const local = loadLocalInputs();
    const overview = computeLearningRadarOverview({
      students: db.students || [],
      scores: db.scores || [],
      attendance: db.attendance || [],
      ...local,
    });
    res.json(overview);
  });

  app.get('/api/v1/learning-radar/summary-badges', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDb();
    const local = loadLocalInputs();
    const overview = computeLearningRadarOverview({
      students: db.students || [],
      scores: db.scores || [],
      attendance: db.attendance || [],
      ...local,
    });
    const openByStudent: Record<
      string,
      { count: number; weakTopic: string; status: string; slaDueAt: string; overdue: boolean }
    > = {};
    for (const inv of local.interventions) {
      if (inv.status === 'RESOLVED') continue;
      const cur = openByStudent[inv.studentId];
      const overdue = isInterventionOverdue(inv);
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
    res.json({
      ok: true,
      under5Count: overview.summary.under5Count,
      openInterventionsCount: overview.summary.openInterventionsCount,
      overdueSlaCount: overview.summary.overdueSlaCount,
      risingStarCount: overview.summary.risingStarCount,
      openByStudent,
    });
  });

  app.get('/api/v1/learning-radar/interventions', requireAuth(STAFF_ROLES), (req, res) => {
    const statusFilter = String(req.query.status || '').trim().toUpperCase();
    const list = readJsonList<LearningInterventionRecord>(INTERVENTIONS_FILE);
    res.json({
      ok: true,
      interventions: statusFilter ? list.filter((i) => i.status === statusFilter) : list,
    });
  });

  app.post('/api/v1/learning-radar/interventions', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      res.status(400).json({ error: 'Thiếu mã học sinh (studentId).' });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const slaHours = Math.min(168, Math.max(12, Number(body.slaHours || 48)));
    const rawTrigger = String(body.triggerType || 'UNDER_5').toUpperCase() as InterventionTriggerType;
    const record: LearningInterventionRecord = {
      id: `intv_${crypto.randomBytes(6).toString('hex')}`,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject: String(body.subject || student.enrolledSubjects?.[0] || 'Toán').trim().slice(0, 64),
      triggerType: ALLOWED_TRIGGERS.includes(rawTrigger) ? rawTrigger : 'UNDER_5',
      baselineScore: toNullableNum(body.baselineScore),
      latestScore: toNullableNum(body.latestScore),
      deltaScore: toNullableNum(body.deltaScore),
      weakTopic: String(body.weakTopic || '').trim().slice(0, 220),
      actionPlan: String(body.actionPlan || '').trim().slice(0, 500),
      remedialPackId: String(body.remedialPackId || '').trim().slice(0, 80),
      assignedTutorId: String(body.assignedTutorId || '').trim().slice(0, 64),
      assignedTutorName: String(body.assignedTutorName || student.homeroomTeacher || 'Tổ GV Trả bài')
        .trim()
        .slice(0, 100),
      status: 'OPEN',
      slaDueAt: new Date(now.getTime() + slaHours * 3600_000).toISOString(),
      parentContactedAt: '',
      resolutionNote: '',
      resolvedScore: null,
      createdBy: String(req.user?.name || req.user?.email || 'Quản lý').trim().slice(0, 100),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const list = readJsonList<LearningInterventionRecord>(INTERVENTIONS_FILE);
    list.unshift(record);
    writeJsonList(INTERVENTIONS_FILE, list);
    res.status(201).json({ ok: true, intervention: record });
  });

  app.patch('/api/v1/learning-radar/interventions/:id', requireAuth(STAFF_ROLES), (req, res) => {
    const id = String(req.params.id || '').trim();
    const list = readJsonList<LearningInterventionRecord>(INTERVENTIONS_FILE);
    const idx = list.findIndex((i) => i.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy phiếu kèm cặp.' });
      return;
    }
    const existing = list[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const rawStatus = String(body.status || existing.status).toUpperCase() as InterventionStatus;
    const updated: LearningInterventionRecord = {
      ...existing,
      status: ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : existing.status,
      weakTopic:
        body.weakTopic !== undefined ? String(body.weakTopic || '').trim().slice(0, 220) : existing.weakTopic,
      actionPlan:
        body.actionPlan !== undefined ? String(body.actionPlan || '').trim().slice(0, 500) : existing.actionPlan,
      remedialPackId:
        body.remedialPackId !== undefined
          ? String(body.remedialPackId || '').trim().slice(0, 80)
          : existing.remedialPackId,
      assignedTutorName:
        body.assignedTutorName !== undefined
          ? String(body.assignedTutorName || '').trim().slice(0, 100)
          : existing.assignedTutorName,
      parentContactedAt:
        body.markParentContacted === true
          ? new Date().toISOString()
          : body.parentContactedAt !== undefined
            ? String(body.parentContactedAt || '').trim().slice(0, 40)
            : existing.parentContactedAt,
      resolutionNote:
        body.resolutionNote !== undefined
          ? String(body.resolutionNote || '').trim().slice(0, 500)
          : existing.resolutionNote,
      resolvedScore:
        body.resolvedScore !== undefined ? toNullableNum(body.resolvedScore) : existing.resolvedScore,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    writeJsonList(INTERVENTIONS_FILE, list);
    res.json({ ok: true, intervention: updated });
  });

  app.get('/api/v1/learning-radar/awards', requireAuth(STAFF_ROLES), (_req, res) => {
    res.json({ ok: true, awards: readJsonList<StudentAwardRecord>(AWARDS_FILE) });
  });

  app.post('/api/v1/learning-radar/awards', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [body];
    if (rawItems.length === 0 || rawItems.length > 40) {
      res.status(400).json({ error: 'Số lượng giấy khen mỗi đợt phải từ 1 đến 40.' });
      return;
    }
    const db = loadDb();
    const studentMap = new Map((db.students || []).map((s) => [s.id, s]));
    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const issuedByDefault = String(req.user?.name || 'Cô Nguyễn Thị Mẫn').trim().slice(0, 100);
    const list = readJsonList<StudentAwardRecord>(AWARDS_FILE);
    const created: StudentAwardRecord[] = [];

    for (const raw of rawItems) {
      const item = (raw || {}) as Record<string, unknown>;
      const st = studentMap.get(String(item.studentId || '').trim());
      if (!st) continue;
      const rawType = String(item.awardType || 'MOST_IMPROVED').toUpperCase();
      const awardType = (ALLOWED_AWARD_TYPES.has(rawType) ? rawType : 'MOST_IMPROVED') as AwardType;
      const meta = AWARD_CATALOG.find((a) => a.type === awardType) || AWARD_CATALOG[2];
      const rawTpl = String(item.templateId || meta.defaultTemplate) as CertificateTemplateId;
      const rec: StudentAwardRecord = {
        id: `awd_${crypto.randomBytes(6).toString('hex')}`,
        awardCode: `NT-${today.slice(0, 4)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        studentId: st.id,
        studentName: st.fullName,
        centerClass: st.centerClass,
        school: st.school || '',
        awardType,
        title: String(item.title || meta.title).trim().slice(0, 120),
        reasonText: String(item.reasonText || meta.defaultReason).trim().slice(0, 400),
        subject: String(item.subject || '').trim().slice(0, 64),
        periodLabel: String(item.periodLabel || `Tháng ${today.slice(5, 7)}/${today.slice(0, 4)}`)
          .trim()
          .slice(0, 64),
        holisticIndex: Math.min(100, Math.max(0, Math.round(Number(item.holisticIndex || 0)))),
        masteryScore: Math.min(100, Math.max(0, Math.round(Number(item.masteryScore || 0)))),
        growthScore: Math.min(100, Math.max(0, Math.round(Number(item.growthScore || 0)))),
        selfLearningScore: Math.min(100, Math.max(0, Math.round(Number(item.selfLearningScore || 0)))),
        smartThinkingScore: Math.min(100, Math.max(0, Math.round(Number(item.smartThinkingScore || 0)))),
        issuedByName: String(item.issuedByName || issuedByDefault).trim().slice(0, 100),
        issuedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.issuedDate || ''))
          ? String(item.issuedDate)
          : today,
        templateId: ALLOWED_TEMPLATES.includes(rawTpl) ? rawTpl : 'GOLD_ROYAL_A4',
        createdAt: nowIso,
      };
      list.unshift(rec);
      created.push(rec);
    }

    if (created.length === 0) {
      res.status(400).json({ error: 'Không có học sinh hợp lệ để tạo giấy khen.' });
      return;
    }
    writeJsonList(AWARDS_FILE, list);
    res.status(201).json({ ok: true, awards: created });
  });

  app.delete('/api/v1/learning-radar/awards/:id', requireAuth(ADMIN_ROLES), (req, res) => {
    const id = String(req.params.id || '').trim();
    const list = readJsonList<StudentAwardRecord>(AWARDS_FILE).filter((a) => a.id !== id);
    writeJsonList(AWARDS_FILE, list);
    res.json({ ok: true, deletedId: id });
  });

  app.get('/api/v1/learning-radar/remedial-packs', requireAuth(STAFF_ROLES), (_req, res) => {
    res.json({ ok: true, packs: ensureLocalRemedialPacks() });
  });

  app.post('/api/v1/learning-radar/remedial-packs', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const topicTitle = String(body.topicTitle || '').trim().slice(0, 180);
    const subject = String(body.subject || '').trim().slice(0, 64);
    if (!topicTitle || !subject) {
      res.status(400).json({ error: 'Vui lòng nhập tên chuyên đề và môn học.' });
      return;
    }
    const list = ensureLocalRemedialPacks();
    const id = String(body.id || '').trim().slice(0, 80) || `rem_${crypto.randomBytes(5).toString('hex')}`;
    const idx = list.findIndex((p) => p.id === id);
    const nowIso = new Date().toISOString();
    const gradeMin = Math.min(12, Math.max(6, Math.round(Number(body.gradeMin || 6))));
    const gradeMax = Math.min(12, Math.max(gradeMin, Math.round(Number(body.gradeMax || gradeMin))));
    const rawDiff = String(body.difficulty || 'FOUNDATION').toUpperCase();
    const difficulty = (
      ALLOWED_DIFFICULTIES.includes(rawDiff as (typeof ALLOWED_DIFFICULTIES)[number])
        ? rawDiff
        : 'FOUNDATION'
    ) as RemedialKnowledgePack['difficulty'];
    const summaryPoints = Array.isArray(body.summaryPoints)
      ? body.summaryPoints.map((v) => String(v || '').trim().slice(0, 220)).filter(Boolean).slice(0, 8)
      : [];
    const pack: RemedialKnowledgePack = {
      id,
      gradeMin,
      gradeMax,
      subject,
      topicTitle,
      difficulty,
      durationMinutes: Math.min(90, Math.max(10, Math.round(Number(body.durationMinutes || 25)))),
      summaryPoints,
      resourceUrl: sanitizeSafeHttpUrl(body.resourceUrl),
      practiceSlug: String(body.practiceSlug || '').trim().slice(0, 80),
      isSystem: idx >= 0 ? list[idx].isSystem : false,
      updatedBy: String(req.user?.name || req.user?.email || 'GV').trim().slice(0, 100),
      createdAt: idx >= 0 ? list[idx].createdAt : nowIso,
      updatedAt: nowIso,
    };
    if (idx >= 0) list[idx] = pack;
    else list.unshift(pack);
    writeJsonList(REMEDIAL_FILE, list);
    res.status(201).json({ ok: true, pack });
  });

  app.delete('/api/v1/learning-radar/remedial-packs/:id', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const list = ensureLocalRemedialPacks();
    const target = list.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy gói bổ túc.' });
      return;
    }
    if (target.isSystem && !ADMIN_ROLES.includes(req.user?.role || 'TEACHER')) {
      res.status(403).json({ error: 'Chỉ Quản trị viên mới được xóa gói kiến thức chuẩn hệ thống.' });
      return;
    }
    writeJsonList(
      REMEDIAL_FILE,
      list.filter((p) => p.id !== id),
    );
    res.json({ ok: true, deletedId: id });
  });
}
