import type { DatabaseState } from '../../src/types.ts';
import { DEFAULT_AUTH_POLICY } from '../../src/lib/identityPolicy.ts';
import {
  applyVisibilityToCourse,
  isGradePublished,
  isStudentPublished,
  isTeacherPublishedForLevels,
  sanitizeLevelVisibility,
} from '../../src/lib/gradeLevelConfig.ts';
import { sanitizeSubjectCatalog } from '../../src/lib/subjectCatalog.ts';
import { sanitizeSchoolCatalog } from '../../src/lib/schoolCatalog.ts';
import { projectPublicCommunityPosts } from '../../src/lib/domainMutations.ts';
import {
  DEFAULT_PRICING_RULES,
  resolveDynamicTokens,
} from '../../src/lib/dynamicTokensEngine.ts';
import { mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
import { OFFICIAL_FANPAGE_URL, REAL_CENTER_GALLERY } from './seedData.ts';
import { SECURITY_HEADERS } from './security.ts';
import {
  getDynamicTokensFromKv,
  getKvBootstrapCache,
  setKvBootstrapCache,
} from './storage.ts';
import { getEdgeCachedTextOrHtml, putEdgeCachedTextOrHtml } from './edgeCache.ts';
import {
  clearL1BootstrapSnapshot,
  coalesceInFlight,
  getL1BootstrapSnapshot,
  setL1BootstrapSnapshot,
} from './threeTierCache.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

const L1_BOOTSTRAP_TTL_MS = 20_000;

export function clearL1BootstrapCache(): void {
  clearL1BootstrapSnapshot();
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScript(jsonOrData: string | unknown): string {
  const raw = typeof jsonOrData === 'string' ? jsonOrData : JSON.stringify(jsonOrData);
  return raw
    .replace(/<\/script/gi, '<\\/script')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function truncateAtWordBoundary(raw: string, maxLen: number): string {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = (lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—]+$/g, '')
    .trim();
  return `${trimmed}…`;
}

export async function getOrBuildPublicBootstrapJson(
  env: WorkerEnv,
  ctx: WorkerExecutionContext | undefined,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
): Promise<{ version: number; payload: string; cacheStatus: 'L1-HIT' | 'KV-HIT' | 'FRESH' }> {
  const l1Hit = getL1BootstrapSnapshot();
  if (l1Hit) {
    return {
      version: l1Hit.version,
      payload: l1Hit.payload,
      cacheStatus: 'L1-HIT',
    };
  }

  return coalesceInFlight('public-bootstrap-v2', async () => {
    const cached = await getKvBootstrapCache(env);
    if (cached) {
      setL1BootstrapSnapshot(cached.version, cached.payload, L1_BOOTSTRAP_TTL_MS);
      return { version: cached.version, payload: cached.payload, cacheStatus: 'KV-HIT' };
    }

    const db = await loadState(env);
  const levelVis = sanitizeLevelVisibility(db.levelVisibility);
  const hasEnvPass = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
  const visibleCourses = [...(db.courses || [])]
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
    .map((c) => applyVisibilityToCourse(c, levelVis))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const visibleExams = (db.exams || []).filter((ex) => isGradePublished(ex.grade, levelVis));
  const visibleTeachers = (db.teachers || [])
    .filter((t) => isTeacherPublishedForLevels(t, levelVis))
    .map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      teacherGroup: t.teacherGroup,
      subjects: t.subjects,
      teachableGrades: t.teachableGrades,
      campuses: t.campuses,
      multiSubjectSupport: t.multiSubjectSupport,
      degree: t.degree,
      experienceYears: t.experienceYears,
      roomDefault: t.roomDefault,
      status: t.status,
      avatarUrl: t.avatarUrl,
      avatarMode: t.avatarMode,
      avatarPresetId: t.avatarPresetId,
      phone: '',
    }));
  const visibleActiveStudentsCount = (db.students || []).filter(
    (s) => s.status === 'ACTIVE' && isStudentPublished(s, levelVis),
  ).length;
  const ov = db.siteConfigOverrides || {};
  const { updatedBy: _omitSiteUpdatedBy, ...publicSiteOverrides } = ov;
  const { updatedBy: _omitLevelUpdatedBy, ...publicLevelVis } = levelVis;
  const activeCampuses = (db.campuses || []).filter((c) => c.active !== false);
  const campusLabels =
    activeCampuses.length > 0
      ? activeCampuses.map((c) => `${c.name}${c.address ? `: ${c.address}` : ''}`)
      : [
          ov.campus1 || 'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
          ov.campus2 || 'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
        ];
  const dynamicTokens = await getDynamicTokensFromKv(env, db);
  const publicLessonPreps = (db.lessonPreps || [])
    .filter((p) => p.isPublished)
    .map((p) => ({
      id: p.id,
      title: p.title,
      level: p.level,
      grade: p.grade,
      subject: p.subject,
      schoolTag: p.schoolTag,
      summary: truncateAtWordBoundary(String(p.summary || ''), 160),
      isPublished: true,
      updatedAt: p.updatedAt,
    }));
  const publicExams = visibleExams.map((ex) => ({
    id: ex.id,
    title: ex.title,
    level: ex.level,
    grade: ex.grade,
    subject: ex.subject,
    durationMinutes: ex.durationMinutes,
    curriculumStandard: ex.curriculumStandard,
    difficulty: ex.difficulty,
    attemptsCount: ex.attemptsCount,
    questions: (ex.questions || []).map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: '',
    })),
  }));
  const stripHtmlLength = (html?: string) =>
    (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
  const allPublishedArticles = mergeWithMaster60Articles(db.editorialArticles).filter(
    (a) => a.status === 'PUBLISHED',
  );
  const editorialArticlesTotal = allPublishedArticles.length;
  const publicEditorialArticles = [...allPublishedArticles]
    .sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      return (a.orderNum ?? 999) - (b.orderNum ?? 999);
    })
    .slice(0, 9)
    .map((pub) => ({
      id: pub.id,
      slug: pub.slug,
      title: resolveDynamicTokens(pub.title, dynamicTokens, false),
      excerpt: truncateAtWordBoundary(resolveDynamicTokens(pub.excerpt, dynamicTokens, false), 165),
      category: pub.category,
      pillar: pub.pillar,
      orderNum: pub.orderNum,
      brandCoverCode: pub.brandCoverCode,
      coverImageUrl: pub.coverImageUrl,
      publishedAt: pub.publishedAt || pub.updatedAt || pub.createdAt,
      updatedAt: pub.updatedAt,
      authorName: pub.authorName,
      status: pub.status,
      featured: Boolean(pub.featured),
      linkedCourseId: pub.linkedCourseId,
      readTimeMinutes: Math.max(2, Math.ceil(stripHtmlLength(pub.contentHtml) / 900)),
      isSummaryOnly: true,
    }));

  const ver = db.stateVersion || 1;
  const bootstrapPayload = {
    stateVersion: ver,
    center: {
      name: ov.centerName || 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
      shortName: ov.shortName || 'Nhân Trí',
      slogan: ov.slogan || 'Trao tri thức – Gửi yêu thương',
      philosophy:
        ov.philosophy ||
        'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình',
      campuses: campusLabels,
      campusDetails: activeCampuses,
      hotlineZalo: ov.hotlineZalo || '0383.88.45.75 (Cô Mẫn)',
      zaloUrl: ov.zaloUrl || 'https://zalo.me/0383884575',
      email: ov.contactEmail || 'trungtamnhantri.lxag@gmail.com',
      facebookUrl: ov.facebookUrl || OFFICIAL_FANPAGE_URL,
      domain: ov.domain || 'daythemnhantri.com',
    },
    courses: visibleCourses,
    teachers: visibleTeachers,
    exams: publicExams,
    gallery: REAL_CENTER_GALLERY,
    fanpagePosts: [],
    examsSummary: visibleExams.map(
      ({ id, title, level, grade, subject, durationMinutes, curriculumStandard, difficulty, attemptsCount, questions }) => ({
        id,
        title,
        level,
        grade,
        subject,
        durationMinutes,
        curriculumStandard,
        difficulty,
        attemptsCount,
        questionCount: Array.isArray(questions) ? questions.length : 0,
      }),
    ),
    stats: {
      activeStudents: visibleActiveStudentsCount,
      teachersCount: visibleTeachers.length,
      examsCount: visibleExams.length,
      lessonPrepsCount: publicLessonPreps.length,
      editorialArticlesTotal,
      campusesCount: activeCampuses.length || 2,
    },
    dynamicTokens,
    pricingRules: db.pricingRules || DEFAULT_PRICING_RULES,
    lessonPreps: publicLessonPreps,
    security: {
      adminPasscodeConfigured: hasEnvPass || Boolean(db.adminPasscodeHash),
    },
    authPolicy: { ...DEFAULT_AUTH_POLICY, ...(db.authPolicy || {}) },
    levelVisibility: publicLevelVis,
    subjectCatalog: sanitizeSubjectCatalog(db.subjectCatalog),
    socialChannels: (db.socialChannels || []).filter((c) => c.active),
    socialPosts: (db.socialPosts || []).filter((p) => p.visible),
    editorialArticles: publicEditorialArticles,
    editorialArticlesTotal,
    promoBanners: (db.promoBanners || [])
      .filter((b) => b.active)
      .map(({ updatedBy: _u, ...pub }) => pub),
    timetableSpecialBlocks: (db.timetableSpecialBlocks || [])
      .filter((b) => b.active)
      .map(({ updatedBy: _u, ...pub }) => pub),
    notificationLeadMinutes: db.notificationConfig?.leadMinutes || 10,
    siteConfigOverrides: db.siteConfigOverrides ? publicSiteOverrides : undefined,
    campuses: db.campuses || [],
    schools: sanitizeSchoolCatalog(db.schools),
    communityPosts: projectPublicCommunityPosts(db),
    teacherResources: (db.teacherResources || [])
      .filter((r) => r.status === 'PUBLISHED')
      .slice(0, 60)
      .map(({ contributorEmail: _ce, ...pub }) => pub),
    productionMode: true,
  };

  const payload = JSON.stringify(bootstrapPayload);
  setL1BootstrapSnapshot(ver, payload, L1_BOOTSTRAP_TTL_MS);
  if (ctx?.waitUntil) {
    ctx.waitUntil(setKvBootstrapCache(env, ver, payload));
  } else {
    await setKvBootstrapCache(env, ver, payload);
  }
  return { version: ver, payload, cacheStatus: 'FRESH' };
  });
}

interface HomeBootstrapPreview {
  center?: {
    name?: string;
    slogan?: string;
    philosophy?: string;
    campuses?: string[];
    hotlineZalo?: string;
    zaloUrl?: string;
  };
  courses?: Array<{ id: string; title: string; grades?: string; priceLabel?: string }>;
}

const FALLBACK_COURSES: Array<{ title: string; grades: string; priceLabel: string }> = [
  { title: 'Tiểu học (Cấp 1) — Rèn chữ & Toán - Tiếng Việt', grades: 'Lớp 1–5', priceLabel: 'Liên hệ tư vấn' },
  { title: 'THCS Trọn gói (Cấp 2) — Soạn bài, Trả bài & Bán trú', grades: 'Lớp 6–9', priceLabel: 'Gói linh hoạt' },
  { title: 'Luyện thi Tuyển sinh vào Lớp 10 chuyên & công lập', grades: 'Lớp 8–9', priceLabel: 'Lộ trình GDPT 2018' },
  { title: 'THPT Chuyên sâu 6 môn & Luyện thi ĐGNL', grades: 'Lớp 10–12', priceLabel: 'Theo môn / tổ hợp' },
  { title: 'Công nghệ STEM & Tư duy AI ứng dụng học tập', grades: 'Lớp 6–12', priceLabel: 'Độc bản Nhân Trí' },
  { title: 'Phụ đạo 1-1 & Ôn thi Giữa kỳ / Cuối kỳ TT22', grades: 'Mọi khối lớp', priceLabel: 'Cá nhân hóa' },
];

export function buildHomeSemanticFallbackHtml(rawBootstrapJson: string | null): string {
  let parsed: HomeBootstrapPreview = {};
  if (rawBootstrapJson) {
    try {
      parsed = JSON.parse(rawBootstrapJson) as HomeBootstrapPreview;
    } catch {
      parsed = {};
    }
  }
  const centerName = parsed.center?.name || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí';
  const slogan = parsed.center?.slogan || 'Trao tri thức – Gửi yêu thương';
  const philosophy =
    parsed.center?.philosophy ||
    'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình';
  const campuses =
    parsed.center?.campuses && parsed.center.campuses.length > 0
      ? parsed.center.campuses.slice(0, 3)
      : [
          'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
          'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
        ];
  const hotline = parsed.center?.hotlineZalo || '0383.88.45.75 (Cô Mẫn)';
  const zaloUrl = parsed.center?.zaloUrl || 'https://zalo.me/0383884575';
  const courseItems =
    parsed.courses && parsed.courses.length > 0
      ? parsed.courses.slice(0, 6).map((c) => ({
          title: c.title,
          grades: c.grades || '',
          priceLabel: c.priceLabel || '',
        }))
      : FALLBACK_COURSES;

  const campusesHtml = campuses.map((c) => `<li>${escapeHtml(c)}</li>`).join('');
  const coursesHtml = courseItems
    .map(
      (c) =>
        `<article style="border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;background:#fff"><h3 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a">${escapeHtml(c.title)}</h3><p style="margin:0;font-size:13px;color:#475569">${escapeHtml([c.grades, c.priceLabel].filter(Boolean).join(' · '))}</p></article>`,
    )
    .join('');

  return `<main data-edge-ssr="home-shell" style="max-width:960px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><header style="margin-bottom:20px"><p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#1e3a8a;text-transform:uppercase">${escapeHtml(slogan)}</p><h1 style="margin:0 0 8px;font-size:26px;line-height:1.25;font-weight:800;color:#0f172a">${escapeHtml(centerName)}</h1><p style="margin:0;font-size:14px;color:#334155">${escapeHtml(philosophy)}</p></header><section aria-label="Cơ sở Long Xuyên" style="margin-bottom:20px;padding:14px 16px;background:#fff;border:1px solid #e2e8f0;border-radius:12px"><h2 style="margin:0 0 8px;font-size:16px;font-weight:700">2 Cơ sở tại Long Xuyên, An Giang</h2><ul style="margin:0 0 10px;padding-left:18px;font-size:14px;color:#334155">${campusesHtml}</ul><p style="margin:0;font-size:14px">Hotline / Zalo tư vấn: <a href="${escapeHtml(zaloUrl)}" style="color:#1e3a8a;font-weight:700">${escapeHtml(hotline)}</a></p></section><section aria-label="Nhóm khóa học nổi bật"><h2 style="margin:0 0 10px;font-size:16px;font-weight:700">Các nhóm khóa học chuẩn GDPT 2018</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">${coursesHtml}</div></section><nav aria-label="Liên kết nhanh" style="margin-top:18px;font-size:13px;display:flex;gap:14px;flex-wrap:wrap"><a href="/khoa-hoc" style="color:#1e3a8a;font-weight:600">Danh mục khóa học</a><a href="/kho-de" style="color:#1e3a8a;font-weight:600">Kho đề luyện thi GDPT 2018</a><a href="/llms.txt" style="color:#475569">Hồ sơ dữ liệu trung tâm</a></nav></main>`;
}

export async function serveHomeSsrShell(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext | undefined,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== '/' && url.pathname !== '/index.html') return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!env.ASSETS) return null;

  // Only serve 3-tier cached home HTML for clean root URLs (skip when query params like ?report= or ?invite= are present)
  const isCacheableCleanHome = !url.search || url.search === '?';
  if (isCacheableCleanHome) {
    const cachedHome = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['public', 'bootstrap', 'seo'],
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 60, edgeMaxAgeSec: 300, l1TtlMs: 20_000 },
    );
    if (cachedHome) return cachedHome;
  }

  const assetReq = new Request(new URL('/index.html', request.url).toString(), {
    method: 'GET',
    headers: { Accept: 'text/html' },
  });
  const assetRes = await env.ASSETS.fetch(assetReq);
  if (!assetRes.ok) return null;

  let html = await assetRes.text();
  let bootstrapJson: string | null = null;
  let cacheStatus: 'L1-HIT' | 'KV-HIT' | 'FRESH' | 'FALLBACK' = 'FALLBACK';
  try {
    const built = await getOrBuildPublicBootstrapJson(env, ctx, loadState);
    bootstrapJson = built.payload;
    cacheStatus = built.cacheStatus;
  } catch {
    bootstrapJson = null;
    cacheStatus = 'FALLBACK';
  }

  if (bootstrapJson) {
    const inlineScript = `<script>window.__INITIAL_BOOTSTRAP__=${safeJsonForScript(bootstrapJson)};window.__INITIAL_BOOTSTRAP_AT__=${Date.now()};</script>`;
    if (html.includes('</head>')) {
      html = html.replace('</head>', `${inlineScript}\n  </head>`);
    } else {
      html = `${inlineScript}${html}`;
    }
  }

  const semanticFallback = buildHomeSemanticFallbackHtml(bootstrapJson);
  if (html.includes('<div id="root"></div>')) {
    html = html.replace('<div id="root"></div>', `<div id="root">${semanticFallback}</div>`);
  }

  if (isCacheableCleanHome && bootstrapJson) {
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['public', 'bootstrap', 'seo'],
      html,
      'text/html; charset=utf-8',
      {
        browserMaxAgeSec: 60,
        edgeMaxAgeSec: 300,
        l1TtlMs: 20_000,
        extraHeaders: { 'X-Edge-SSR': 'home-shell' },
      },
      ctx,
    );
  }

  const headers = new Headers();
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
  headers.set('X-Edge-SSR', 'home-shell');
  headers.set('X-Edge-Cache', cacheStatus);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 200,
    headers,
  });
}
