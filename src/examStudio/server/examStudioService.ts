import {
  DEFAULT_AI_AGENT_PLANS,
  DEFAULT_MOET_EXAM_TEMPLATES,
  createDefaultPrintTemplateProfile,
  type AiAgentTierId,
  type MoetExamTemplate,
  type OnlineExamAssignment,
  type PrintTemplateProfile,
  type TeacherAgentLicense,
} from '../types/examStudioAndCommerce.ts';
import {
  createInitialPlatformGovernanceConfig,
  resolveExamStudioFeaturePolicy,
  type PlatformGovernanceConfig,
} from '../types/platformGovernance.ts';
import type { LibraryFolder, LibraryResourceItem } from '../types/library.ts';
import { composeDeterministicMoetExam } from '../utils/deterministicExamBuilder.ts';
import { isSafeDataImageUrl } from '../utils/examExportAndPrint.ts';
import type { DatabaseState, NationalExam, TeacherResourceContribution } from '../../types.ts';

export interface ExamStudioPersistentState {
  templates: MoetExamTemplate[];
  printTemplates: PrintTemplateProfile[];
  assignments: OnlineExamAssignment[];
  licenses: Record<string, TeacherAgentLicense>;
  folders: LibraryFolder[];
  resources: LibraryResourceItem[];
}

export interface ExamStudioActor {
  id: string;
  name: string;
  email: string;
  role: string;
}

const DEFAULT_NHAN_TRI_FOLDERS: LibraryFolder[] = [
  {
    id: 'folder-nt-exams',
    name: 'Đề thi & Kiểm tra Nhân Trí',
    color: '#0F2D52',
    iconName: 'FileText',
    scope: 'center_shared',
    ownerUid: 'usr-admin',
    ownerEmail: 'admin@daythemnhantri.com',
    description:
      'Bộ đề chuẩn Bộ GD&ĐT (GDPT 2018 · CV 7991 · Vào 10 · THPT QG) soạn tại Trung Tâm Nhân Trí',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'folder-nt-worksheets',
    name: 'Phiếu Bài Tập & Chuyên Đề Lớp',
    color: '#C8102E',
    iconName: 'BookOpen',
    scope: 'center_shared',
    ownerUid: 'usr-admin',
    ownerEmail: 'admin@daythemnhantri.com',
    description:
      'Phiếu tự luyện, ca Trả bài & Soạn bài phân tầng năng lực theo từng khối lớp 6–12',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'folder-nt-teacher',
    name: 'Tài Liệu Cá Nhân Giáo Viên',
    color: '#0F766E',
    iconName: 'Folder',
    scope: 'personal',
    ownerUid: 'usr-teacher',
    ownerEmail: 'teacher@daythemnhantri.com',
    description: 'Kho giáo án, đề tự soạn và tài liệu lưu trữ riêng của thầy cô đứng lớp',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export function isExamStudioAdmin(role?: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGER';
}

export function isExamStudioStaff(role?: string): boolean {
  return isExamStudioAdmin(role) || role === 'TEACHER';
}

export function ensureExamStudioState(db: DatabaseState): ExamStudioPersistentState {
  const existing = db.examStudioState as ExamStudioPersistentState | undefined;
  if (existing && typeof existing === 'object') {
    if (!Array.isArray(existing.templates) || existing.templates.length === 0) {
      existing.templates = DEFAULT_MOET_EXAM_TEMPLATES.map((t) => ({ ...t }));
    }
    if (!Array.isArray(existing.printTemplates)) {
      existing.printTemplates = [];
    }
    if (!Array.isArray(existing.assignments)) {
      existing.assignments = [];
    }
    if (!existing.licenses || typeof existing.licenses !== 'object') {
      existing.licenses = {};
    }
    if (!Array.isArray(existing.folders) || existing.folders.length === 0) {
      existing.folders = DEFAULT_NHAN_TRI_FOLDERS.map((f) => ({ ...f }));
    }
    if (!Array.isArray(existing.resources)) {
      existing.resources = [];
    }
    return existing;
  }

  const fresh: ExamStudioPersistentState = {
    templates: DEFAULT_MOET_EXAM_TEMPLATES.map((t) => ({ ...t })),
    printTemplates: [],
    assignments: [],
    licenses: {},
    folders: DEFAULT_NHAN_TRI_FOLDERS.map((f) => ({ ...f })),
    resources: [],
  };
  db.examStudioState = fresh;
  return fresh;
}

export function getExamStudioGovernancePayload(): { config: PlatformGovernanceConfig } {
  const base = createInitialPlatformGovernanceConfig();
  return {
    config: {
      ...base,
      examStudioFeaturePolicy: {
        freeMaxSavedPrintTemplates: 10,
        features: {
          openInNewTab: { enabledForFree: true, enabledForPro: true },
          geometry3dInsert: { enabledForFree: true, enabledForPro: true },
          graph2dInsert: { enabledForFree: true, enabledForPro: true },
          variationTableAndSketch: { enabledForFree: true, enabledForPro: true },
          meetExamQrInsert: { enabledForFree: true, enabledForPro: true },
          advancedPrintTemplates: { enabledForFree: true, enabledForPro: true },
          answerKeyAndOmrExport: { enabledForFree: true, enabledForPro: true },
          wordAndDriveExport: { enabledForFree: true, enabledForPro: true },
          multiPlatformShare: { enabledForFree: true, enabledForPro: true },
        },
      },
      socialSharePolicy: {
        ...base.socialSharePolicy,
        enabled: true,
        referralUtmSource: 'nhantri_exam_studio',
        centerShareTagline:
          'Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Học sâu hiểu kỹ, tiến bộ từng ngày',
        defaultHashtags: ['#TrungTamNhanTri', '#DayThemLongXuyen', '#ChuanGDPT2018'],
      },
    },
  };
}

export function getOrCreateTeacherLicense(
  db: DatabaseState,
  teacherEmail: string,
  teacherName: string,
): TeacherAgentLicense {
  const state = ensureExamStudioState(db);
  const key = (teacherEmail || 'teacher@daythemnhantri.com').trim().toLowerCase();
  if (state.licenses[key]) {
    return state.licenses[key];
  }
  const now = new Date();
  const expires = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const license: TeacherAgentLicense = {
    teacherEmail: key,
    teacherName: (teacherName || 'Giáo viên Nhân Trí').trim().slice(0, 120),
    planId: 'center_department_annual',
    status: 'active',
    quotaMonthly: 450,
    quotaUsedThisMonth: 0,
    personaPrompt:
      'Soạn đề chuẩn Bộ GD&ĐT (GDPT 2018), rõ ràng, có bài toán thực tế gần gũi và phân hóa theo trình độ học sinh Trung Tâm Nhân Trí.',
    preferredCircularCode: 'MOET-THPT-2025',
    activatedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    updatedAt: now.toISOString(),
  };
  state.licenses[key] = license;
  return license;
}

export function listPrintTemplatesForActor(
  db: DatabaseState,
  actor?: ExamStudioActor | null,
): { templates: PrintTemplateProfile[]; policy: ReturnType<typeof resolveExamStudioFeaturePolicy> } {
  const state = ensureExamStudioState(db);
  const defaultProfile = createDefaultPrintTemplateProfile('system@daythemnhantri.com');
  const actorEmail = (actor?.email || '').trim().toLowerCase();
  const isAdmin = isExamStudioAdmin(actor?.role);

  const personal = state.printTemplates.filter((tpl) => {
    if (!actorEmail) return false;
    if (isAdmin) return true;
    return (tpl.ownerEmail || '').trim().toLowerCase() === actorEmail;
  });

  const gov = getExamStudioGovernancePayload().config;
  return {
    templates: [defaultProfile, ...personal],
    policy: resolveExamStudioFeaturePolicy(gov.examStudioFeaturePolicy),
  };
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

export function upsertPrintTemplateForActor(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: ExamStudioActor,
): { template?: PrintTemplateProfile; error?: string; status?: number; code?: string } {
  const state = ensureExamStudioState(db);
  const actorEmail = actor.email.trim().toLowerCase();
  const isAdmin = isExamStudioAdmin(actor.role);

  const rawId = cleanText(body.id, 80);
  const isUpdatingExisting =
    rawId && rawId !== 'tpl-default-moet-a4'
      ? state.printTemplates.find((t) => t.id === rawId)
      : undefined;

  if (isUpdatingExisting) {
    const owner = (isUpdatingExisting.ownerEmail || '').trim().toLowerCase();
    if (!isAdmin && owner !== actorEmail) {
      return { error: 'Bạn không có quyền chỉnh sửa mẫu trang in của giáo viên khác.', status: 403 };
    }
  } else {
    const ownedCount = state.printTemplates.filter(
      (t) => (t.ownerEmail || '').trim().toLowerCase() === actorEmail,
    ).length;
    if (!isAdmin && ownedCount >= 30) {
      return {
        error: 'Đã đạt giới hạn 30 mẫu trang in cá nhân. Hãy xóa bớt mẫu cũ trước khi lưu mới.',
        status: 400,
      };
    }
  }

  const rawLogo = typeof body.logoDataUrl === 'string' ? body.logoDataUrl.trim() : '';
  if (rawLogo && !isSafeDataImageUrl(rawLogo)) {
    return {
      error: 'Ảnh Logo không hợp lệ. Chỉ chấp nhận ảnh PNG/JPEG/WebP hoặc SVG an toàn (< 4MB).',
      status: 400,
    };
  }

  const marginsRaw =
    body.marginsMm && typeof body.marginsMm === 'object'
      ? (body.marginsMm as Record<string, unknown>)
      : {};

  const paperSize = body.paperSize === 'A5' ? 'A5' : 'A4';
  const orientation = body.orientation === 'landscape' ? 'landscape' : 'portrait';
  const columns: 1 | 2 = Number(body.columns) === 2 ? 2 : 1;
  const fontFamily = body.fontFamily === 'sans' ? 'sans' : 'serif';

  const id = isUpdatingExisting
    ? isUpdatingExisting.id
    : `ptpl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const saved: PrintTemplateProfile = {
    id,
    name: cleanText(body.name, 100, 'Mẫu trang in cá nhân'),
    ownerEmail: isUpdatingExisting ? isUpdatingExisting.ownerEmail : actorEmail,
    paperSize,
    orientation,
    marginsMm: {
      top: clampNum(marginsRaw.top, 6, 40, 18),
      bottom: clampNum(marginsRaw.bottom, 6, 40, 18),
      left: clampNum(marginsRaw.left, 6, 40, 20),
      right: clampNum(marginsRaw.right, 6, 40, 16),
    },
    columns,
    fontFamily,
    fontSizePt: clampNum(body.fontSizePt, 10, 18, 13),
    departmentHeader: cleanText(body.departmentHeader, 120, 'SỞ GIÁO DỤC VÀ ĐÀO TẠO'),
    schoolHeader: cleanText(body.schoolHeader, 120, 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ'),
    examTitleBanner: cleanText(body.examTitleBanner, 140, 'ĐỀ KIỂM TRA CHẤT LƯỢNG'),
    examCodeLabel: cleanText(body.examCodeLabel, 50, 'Mã đề: 101'),
    durationLabel: cleanText(body.durationLabel, 140, 'Thời gian làm bài: 90 phút'),
    showStudentInfoLines: body.showStudentInfoLines !== false,
    showScoreBox: body.showScoreBox !== false,
    showPageNumbers: body.showPageNumbers !== false,
    footerNote: cleanText(
      body.footerNote,
      200,
      'Trung Tâm Dạy Thêm Học Thêm Nhân Trí · daythemnhantri.com',
    ),
    logoDataUrl: rawLogo,
    watermarkText: cleanText(body.watermarkText, 80, ''),
    includeAnswerKeyPage: Boolean(body.includeAnswerKeyPage),
    includeOmrBubbleSheet: Boolean(body.includeOmrBubbleSheet),
    isDefault: false,
    updatedAt: new Date().toISOString(),
  };

  if (isUpdatingExisting) {
    state.printTemplates = state.printTemplates.map((t) => (t.id === id ? saved : t));
  } else {
    state.printTemplates.unshift(saved);
  }

  return { template: saved };
}

export function deletePrintTemplateForActor(
  db: DatabaseState,
  templateId: string,
  actor: ExamStudioActor,
): { ok?: boolean; id?: string; error?: string; status?: number } {
  const state = ensureExamStudioState(db);
  if (templateId === 'tpl-default-moet-a4') {
    return { error: 'Không thể xóa mẫu trang in chuẩn mặc định của hệ thống.', status: 400 };
  }
  const existing = state.printTemplates.find((t) => t.id === templateId);
  if (!existing) {
    return { error: 'Không tìm thấy mẫu trang in cần xóa.', status: 404 };
  }
  if (existing.isDefault) {
    return { error: 'Không thể xóa mẫu mặc định.', status: 400 };
  }
  const actorEmail = actor.email.trim().toLowerCase();
  if (!isExamStudioAdmin(actor.role) && existing.ownerEmail.trim().toLowerCase() !== actorEmail) {
    return { error: 'Bạn chỉ có thể xóa mẫu trang in do chính mình tạo.', status: 403 };
  }
  state.printTemplates = state.printTemplates.filter((t) => t.id !== templateId);
  return { ok: true, id: templateId };
}

export function runDeterministicExamGeneration(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: ExamStudioActor,
): { result: ReturnType<typeof composeDeterministicMoetExam>; license: TeacherAgentLicense; engine: string } {
  const state = ensureExamStudioState(db);
  const license = getOrCreateTeacherLicense(db, actor.email, actor.name);

  const templateId = cleanText(body.templateId, 80);
  const matchedTemplate =
    state.templates.find((t) => t.id === templateId) || state.templates[0] || DEFAULT_MOET_EXAM_TEMPLATES[0];

  const modeRaw = cleanText(body.mode, 40, 'full_exam');
  const mode: 'full_exam' | 'contextual_hint' | 'shuffle_variant' =
    modeRaw === 'contextual_hint' || modeRaw === 'shuffle_variant' ? modeRaw : 'full_exam';

  const result = composeDeterministicMoetExam({
    templateId: matchedTemplate.id,
    grade: cleanText(body.grade, 40, 'Lớp 12'),
    topic: cleanText(body.topic, 180, 'Hàm số & Phương trình'),
    difficultyFocus: cleanText(body.difficultyFocus, 140, 'Chuẩn phân hóa 4 mức độ'),
    mode,
    currentDraft: typeof body.currentDraft === 'string' ? body.currentDraft.slice(0, 60000) : '',
    personaOverride: cleanText(body.personaOverride, 600, license.personaPrompt),
  });

  license.quotaUsedThisMonth = (license.quotaUsedThisMonth || 0) + 1;
  license.updatedAt = new Date().toISOString();

  return {
    result,
    license,
    engine: 'DETERMINISTIC_MOET_COMPOSER',
  };
}

export function updateTeacherLicensePreferences(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: ExamStudioActor,
): { license: TeacherAgentLicense } {
  const license = getOrCreateTeacherLicense(db, actor.email, actor.name);
  if (typeof body.personaPrompt === 'string') {
    license.personaPrompt = body.personaPrompt.trim().slice(0, 1000);
  }
  if (typeof body.preferredCircularCode === 'string' && body.preferredCircularCode.trim()) {
    license.preferredCircularCode = body.preferredCircularCode.trim().slice(0, 60);
  }
  const allowedPlans: AiAgentTierId[] = [
    'free_basic',
    'teacher_pro_monthly',
    'teacher_pro_annual',
    'center_department_annual',
  ];
  if (
    typeof body.requestedPlanId === 'string' &&
    (allowedPlans as string[]).includes(body.requestedPlanId)
  ) {
    license.requestedPlanId = body.requestedPlanId as AiAgentTierId;
    license.requestedNote = cleanText(body.requestedNote, 300);
  }
  license.updatedAt = new Date().toISOString();
  return { license };
}

export function saveExamStudioAssignment(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: ExamStudioActor,
): { assignment: OnlineExamAssignment } {
  const state = ensureExamStudioState(db);
  const title = cleanText(body.title, 180, 'Đề kiểm tra Trung Tâm Nhân Trí');
  const grade = cleanText(body.grade, 40, 'Lớp 12');
  const groupName = cleanText(body.groupName, 120, 'Lớp Trung Tâm Nhân Trí');
  const durationMinutes = clampNum(body.durationMinutes, 10, 240, 45);
  const questions = Array.isArray(body.questions) ? body.questions.slice(0, 100) : [];
  const embeddedFigures = Array.isArray(body.embeddedFigures) ? body.embeddedFigures.slice(0, 30) : [];

  const assignment: OnlineExamAssignment = {
    id: `asgn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    resourceId: cleanText(body.resourceId, 80, `res-${Date.now()}`),
    title,
    grade,
    groupName,
    teacherEmail: actor.email,
    teacherName: actor.name,
    durationMinutes,
    dueDateLabel: cleanText(body.dueDateLabel, 60, 'Trong tuần này'),
    gradingMode:
      body.gradingMode === 'teacher_manual' ? 'teacher_manual' : 'ai_then_teacher_approve',
    questions: questions as OnlineExamAssignment['questions'],
    embeddedFigures: embeddedFigures as OnlineExamAssignment['embeddedFigures'],
    createdAt: new Date().toISOString(),
  };

  state.assignments.unshift(assignment);
  if (state.assignments.length > 200) {
    state.assignments = state.assignments.slice(0, 200);
  }

  // Mirror cleanly into db.exams so authored exams appear in Trung Tâm Nhân Trí's Exam Library
  if (Array.isArray(db.exams)) {
    const gradeNumMatch = grade.match(/\d+/);
    const gradeNumber = gradeNumMatch ? Number(gradeNumMatch[0]) : 12;
    const clampedGrade = gradeNumber >= 1 && gradeNumber <= 12 ? gradeNumber : 12;
    const examLevel: NationalExam['level'] =
      clampedGrade <= 5 ? 'CAP_1' : clampedGrade <= 9 ? 'CAP_2' : 'CAP_3';
    const mappedQuestions = (assignment.questions || []).slice(0, 25).map((q, idx) => ({
      id: q.id || `q-${idx + 1}`,
      prompt: q.promptText || `Câu ${idx + 1}`,
      options: ['A', 'B', 'C', 'D'],
      correctIndex: Math.max(0, ['A', 'B', 'C', 'D'].indexOf((q.expectedAnswer || 'A').toUpperCase())),
      explanation: `Đáp án chuẩn: ${q.expectedAnswer || 'A'} (${q.topicTag || 'GDPT 2018'}).`,
    }));

    const mirroredExam: NationalExam = {
      id: `exam-studio-${assignment.id}`,
      title: `[Trình Soạn Đề] ${title}`,
      level: examLevel,
      grade: clampedGrade,
      subject: 'Toán',
      durationMinutes,
      curriculumStandard: `GDPT 2018 · ${actor.name} · ${groupName}`,
      difficulty: 'KHA',
      attemptsCount: 0,
      questions:
        mappedQuestions.length > 0
          ? mappedQuestions
          : [
              {
                id: 'q-default-1',
                prompt: `Đề thi "${title}" đã được biên soạn và lưu trong Trình Soạn Đề (#exam-studio).`,
                options: ['Đã hoàn thành', 'Đang làm', 'Cần hướng dẫn thêm', 'Xem đáp án'],
                correctIndex: 0,
                explanation: 'Mở Trình Soạn Đề (#exam-studio) để xem bản in A4 đầy đủ công thức LaTeX & hình vẽ.',
              },
            ],
    };
    db.exams.unshift(mirroredExam);
  }

  return { assignment };
}

export function listExamStudioLibrary(db: DatabaseState): {
  folders: LibraryFolder[];
  items: LibraryResourceItem[];
} {
  const state = ensureExamStudioState(db);
  return {
    folders: state.folders,
    items: state.resources,
  };
}

export function saveExamStudioLibraryResource(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: ExamStudioActor,
): { item?: LibraryResourceItem; error?: string; status?: number } {
  const state = ensureExamStudioState(db);
  const title = cleanText(body.title, 200);
  if (!title) {
    return { error: 'Vui lòng nhập tiêu đề tài liệu / đề thi.', status: 400 };
  }

  const now = new Date().toISOString();
  const id = `lib-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const folderId = cleanText(body.folderId, 80, state.folders[0]?.id || 'folder-nt-exams');
  const grade = cleanText(body.grade, 40, 'Lớp 12');
  const subjectTopic = cleanText(body.subjectTopic || body.topic, 140, 'Toán học');
  const summary = cleanText(
    body.summary,
    600,
    `Tài liệu chuẩn Bộ GD&ĐT do ${actor.name} biên soạn.`,
  );
  const contentMarkdown =
    typeof body.contentMarkdown === 'string' ? body.contentMarkdown.slice(0, 100000) : '';
  const latexSnippets = Array.isArray(body.latexSnippets)
    ? body.latexSnippets
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 40)
    : [];
  const tags = Array.isArray(body.tags)
    ? body.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 12)
    : ['Chuẩn GDPT 2018'];

  const itemType: LibraryResourceItem['type'] =
    body.type === 'document' || body.type === 'video' || body.type === 'resource'
      ? body.type
      : 'exam';

  const scope: LibraryResourceItem['scope'] =
    body.scope === 'personal' ? 'personal' : 'center_shared';

  const zpdZone: LibraryResourceItem['zpdZone'] =
    body.zpdZone === 'actual' || body.zpdZone === 'zpd' || body.zpdZone === 'scaffold'
      ? body.zpdZone
      : 'all';

  const externalUrl = cleanText(body.externalUrl, 500);
  const item: LibraryResourceItem = {
    id,
    title,
    type: itemType,
    scope,
    ownerUid: actor.id,
    ownerEmail: actor.email,
    ownerName: actor.name,
    ownerRole: isExamStudioAdmin(actor.role) ? 'admin' : 'teacher',
    grade,
    subjectTopic,
    zpdZone,
    folderId,
    tags,
    accentColor: cleanText(body.accentColor, 20, '#0F2D52'),
    summary,
    contentMarkdown,
    latexSnippets,
    videoUrl: cleanText(body.videoUrl, 500),
    externalUrl,
    attachmentName: cleanText(body.attachmentName, 140),
    attachmentMime: cleanText(body.attachmentMime, 80),
    isPinned: false,
    isFavorite: false,
    personalNote: '',
    downloadsCount: 0,
    viewsCount: 0,
    clonedFromId: '',
    allowPublicShare: true,
    createdAt: now,
    updatedAt: now,
  };

  state.resources.unshift(item);
  if (state.resources.length > 300) {
    state.resources = state.resources.slice(0, 300);
  }

  // Mirror cleanly into Nhân Trí's Teacher Resource Hub
  if (!Array.isArray(db.teacherResources)) {
    db.teacherResources = [];
  }
  const gradeNumMatch = grade.match(/\d+/);
  const gradeNum = gradeNumMatch ? Number(gradeNumMatch[0]) : 12;
  const teacherResource: TeacherResourceContribution = {
    id: `tr-es-${id}`,
    title,
    category: itemType === 'exam' ? 'EXAM_PAPER' : 'WORKSHEET',
    subject: 'Toán',
    grade: gradeNum >= 6 && gradeNum <= 12 ? gradeNum : 12,
    description: summary,
    sourceType: externalUrl ? 'GOOGLE_DRIVE' : 'LINK',
    fileUrl: externalUrl || `/#exam-studio?draftId=tks-active-draft`,
    contributorTeacherId: actor.id,
    contributorName: actor.name,
    contributorEmail: actor.email,
    status: 'PUBLISHED',
    createdAt: now,
  };
  db.teacherResources.unshift(teacherResource);

  return { item };
}

export function upsertMoetExamTemplate(
  db: DatabaseState,
  body: Record<string, unknown>,
): { template?: MoetExamTemplate; templates: MoetExamTemplate[]; error?: string } {
  const state = ensureExamStudioState(db);
  const title = cleanText(body.title, 200);
  if (!title) {
    return { templates: state.templates, error: 'Thiếu tiêu đề mẫu đề chuẩn Bộ GD&ĐT.' };
  }
  const id = cleanText(body.id, 80) || `moet-custom-${Date.now()}`;
  const now = new Date().toISOString();
  const base = state.templates.find((t) => t.id === id) || DEFAULT_MOET_EXAM_TEMPLATES[0];
  const updated: MoetExamTemplate = {
    ...base,
    id,
    code: cleanText(body.code, 40, base.code),
    title,
    circularRef: cleanText(body.circularRef, 160, base.circularRef),
    updatedYear: cleanText(body.updatedYear, 20, '2025–2026'),
    gradeScope: cleanText(body.gradeScope, 60, base.gradeScope),
    durationMinutes: clampNum(body.durationMinutes, 15, 240, base.durationMinutes),
    summary: cleanText(body.summary, 600, base.summary),
    scaffoldMarkdown:
      typeof body.scaffoldMarkdown === 'string' && body.scaffoldMarkdown.trim()
        ? body.scaffoldMarkdown.slice(0, 50000)
        : base.scaffoldMarkdown,
    updatedAt: now,
  };
  const exists = state.templates.some((t) => t.id === id);
  state.templates = exists
    ? state.templates.map((t) => (t.id === id ? updated : t))
    : [updated, ...state.templates];
  return { template: updated, templates: state.templates };
}

export { DEFAULT_AI_AGENT_PLANS };
