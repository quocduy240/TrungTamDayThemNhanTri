import type {
  CommunityModerationConfig,
  CommunityModerationStatus,
  UserRole,
} from '../types.ts';

export const DEFAULT_BLOCKED_KEYWORDS: readonly string[] = [
  // Vietnamese profanity & insults
  'du ma',
  'duma',
  'dit me',
  'ditme',
  'dmm',
  'dcm',
  'dm ',
  'vl ',
  'vcl',
  'vkl',
  'cc ',
  'cl ',
  'cai lon',
  'con cac',
  'con di',
  'thang ngu',
  'con ngu',
  'do ngu',
  'oc cho',
  'mat day',
  'vo hoc',
  'khon nan',
  'chui the',
  'cho chet',
  'thang dien',
  'con dien',
  'phe vat',
  'rac ruoi',
  'do rac',
  'cut di',
  'bien di',
  'bo lao',
  'lao toet',
  // Anti-educational / violence / unsafe content
  'danh nhau',
  'dam chem',
  'tu tu',
  'tu sat',
  'ma tuy',
  'can sa',
  'co bac',
  'ca do',
  'tai xiu',
  'no hu',
  'lua dao',
  'vay nong',
  'tin dung den',
  'quay len',
  'khieu dam',
  'sex',
  'porn',
  'xxx',
  // English profanity / hate speech
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'motherfucker',
  'cunt',
  'slut',
  'whore',
  'retard',
  'kill yourself',
  'kys',
];

export const DEFAULT_COMMUNITY_MODERATION_CONFIG: CommunityModerationConfig = {
  autoApproveTeacherPosts: true,
  autoApproveStudentComments: true,
  autoApproveParentComments: true,
  blockExternalLinksInComments: true,
  minPostLength: 6,
  customBlockedKeywords: [],
  customAllowedPhrases: [],
};

export function sanitizeCommunityModerationConfig(
  raw?: Partial<CommunityModerationConfig> | null,
): CommunityModerationConfig {
  const safeList = (arr: unknown, max = 120): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((item) => String(item || '').trim().toLowerCase())
              .filter((item) => item.length >= 2 && item.length <= 60),
          ),
        ).slice(0, max)
      : [];

  return {
    autoApproveTeacherPosts:
      typeof raw?.autoApproveTeacherPosts === 'boolean'
        ? raw.autoApproveTeacherPosts
        : DEFAULT_COMMUNITY_MODERATION_CONFIG.autoApproveTeacherPosts,
    autoApproveStudentComments:
      typeof raw?.autoApproveStudentComments === 'boolean'
        ? raw.autoApproveStudentComments
        : DEFAULT_COMMUNITY_MODERATION_CONFIG.autoApproveStudentComments,
    autoApproveParentComments:
      typeof raw?.autoApproveParentComments === 'boolean'
        ? raw.autoApproveParentComments
        : DEFAULT_COMMUNITY_MODERATION_CONFIG.autoApproveParentComments,
    blockExternalLinksInComments:
      typeof raw?.blockExternalLinksInComments === 'boolean'
        ? raw.blockExternalLinksInComments
        : DEFAULT_COMMUNITY_MODERATION_CONFIG.blockExternalLinksInComments,
    minPostLength: Math.max(
      2,
      Math.min(100, Number(raw?.minPostLength ?? DEFAULT_COMMUNITY_MODERATION_CONFIG.minPostLength) || 6),
    ),
    customBlockedKeywords: safeList(raw?.customBlockedKeywords),
    customAllowedPhrases: safeList(raw?.customAllowedPhrases, 60),
    updatedBy: raw?.updatedBy ? String(raw.updatedBy).slice(0, 120) : undefined,
    updatedAt: raw?.updatedAt ? String(raw.updatedAt).slice(0, 40) : undefined,
  };
}

/**
 * Normalizes Vietnamese diacritics, leetspeak obfuscations (0->o, 1->i, 3->e, 4->a, @->a, $->s),
 * and repeated characters so profanity & anti-educational keywords are reliably detected.
 */
export function normalizeForModeration(input: string): string {
  const lower = String(input || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const deLeet = lower
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/([a-z])\1{2,}/g, '$1$1');

  return ` ${deLeet.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ModerationEvaluationResult {
  decision: CommunityModerationStatus;
  flaggedTerms: string[];
  reason: string;
}

export function evaluateCommunityModeration(params: {
  text: string;
  authorRole: UserRole | 'GUEST';
  targetType: 'POST' | 'COMMENT';
  config?: Partial<CommunityModerationConfig> | null;
}): ModerationEvaluationResult {
  const cfg = sanitizeCommunityModerationConfig(params.config);
  const rawText = String(params.text || '').trim();
  const normalized = normalizeForModeration(rawText);

  // Strip explicitly allowed phrases before matching blocked list
  let effectiveNormalized = normalized;
  for (const allowed of cfg.customAllowedPhrases) {
    const cleanAllowed = normalizeForModeration(allowed).trim();
    if (cleanAllowed.length >= 2) {
      effectiveNormalized = effectiveNormalized.replace(
        new RegExp(`\\b${escapeRegex(cleanAllowed)}\\b`, 'g'),
        ' ',
      );
    }
  }

  const combinedKeywords = Array.from(
    new Set([
      ...DEFAULT_BLOCKED_KEYWORDS,
      ...cfg.customBlockedKeywords,
    ]),
  );

  const flaggedTerms: string[] = [];
  for (const rawKw of combinedKeywords) {
    const kwNorm = normalizeForModeration(rawKw).trim();
    if (!kwNorm || kwNorm.length < 2) continue;
    const regex = new RegExp(`(?:^|\\s)${escapeRegex(kwNorm)}(?:\\s|$)`, 'i');
    if (regex.test(effectiveNormalized)) {
      flaggedTerms.push(rawKw.trim());
    }
  }

  if (flaggedTerms.length > 0) {
    const uniqueFlags = Array.from(new Set(flaggedTerms)).slice(0, 8);
    return {
      decision: 'PENDING',
      flaggedTerms: uniqueFlags,
      reason: `Phát hiện từ ngữ nhạy cảm / chưa chuẩn mực sư phạm (${uniqueFlags.join(', ')}). Đã chuyển vào hàng đợi Admin xét duyệt.`,
    };
  }

  // Block spam external links in student/parent comments if configured
  if (
    params.targetType === 'COMMENT' &&
    cfg.blockExternalLinksInComments &&
    params.authorRole !== 'SUPER_ADMIN' &&
    params.authorRole !== 'ADMIN' &&
    params.authorRole !== 'MANAGER' &&
    params.authorRole !== 'TEACHER'
  ) {
    if (/(https?:\/\/|www\.|bit\.ly|tinyurl|t\.me\/|telegram\.me)/i.test(rawText)) {
      return {
        decision: 'PENDING',
        flaggedTerms: ['external-link'],
        reason: 'Bình luận có chứa đường dẫn bên ngoài — đã tạm giữ chờ Quản trị viên duyệt.',
      };
    }
  }

  // Admin / SuperAdmin / Manager always publish cleanly when no blocked terms
  if (
    params.authorRole === 'SUPER_ADMIN' ||
    params.authorRole === 'ADMIN' ||
    params.authorRole === 'MANAGER'
  ) {
    return {
      decision: 'PUBLISHED',
      flaggedTerms: [],
      reason: 'Nội dung sạch — tự động đăng tải bởi Quản trị viên.',
    };
  }

  if (params.targetType === 'POST') {
    if (cfg.autoApproveTeacherPosts) {
      return {
        decision: 'PUBLISHED',
        flaggedTerms: [],
        reason: 'Bài viết đạt chuẩn môi trường giáo dục — tự động hiển thị.',
      };
    }
    return {
      decision: 'PENDING',
      flaggedTerms: [],
      reason: 'Chế độ duyệt thủ công đang bật — bài viết đang chờ Admin xét duyệt.',
    };
  }

  // COMMENT
  if (params.authorRole === 'TEACHER') {
    return {
      decision: cfg.autoApproveTeacherPosts ? 'PUBLISHED' : 'PENDING',
      flaggedTerms: [],
      reason: cfg.autoApproveTeacherPosts
        ? 'Phản hồi Giáo viên đạt chuẩn — tự động hiển thị.'
        : 'Đang chờ Admin duyệt theo cấu hình hệ thống.',
    };
  }

  if (params.authorRole === 'STUDENT') {
    return {
      decision: cfg.autoApproveStudentComments ? 'PUBLISHED' : 'PENDING',
      flaggedTerms: [],
      reason: cfg.autoApproveStudentComments
        ? 'Bình luận học sinh đạt chuẩn — tự động hiển thị.'
        : 'Bình luận học sinh đang chờ Admin xét duyệt.',
    };
  }

  if (params.authorRole === 'PARENT') {
    return {
      decision: cfg.autoApproveParentComments ? 'PUBLISHED' : 'PENDING',
      flaggedTerms: [],
      reason: cfg.autoApproveParentComments
        ? 'Bình luận phụ huynh đạt chuẩn — tự động hiển thị.'
        : 'Bình luận phụ huynh đang chờ Admin xét duyệt.',
    };
  }

  return {
    decision: 'PENDING',
    flaggedTerms: [],
    reason: 'Bình luận khách vãng lai đang chờ Admin duyệt.',
  };
}
