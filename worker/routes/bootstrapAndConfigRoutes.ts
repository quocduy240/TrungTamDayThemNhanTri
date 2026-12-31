import {
  type WorkerRouteContext,
  getPolicy,
  sanitizePolicyPatch,
  appendAuditLog,
} from './routeContext.ts';
import { getOrBuildPublicBootstrapJson } from '../lib/homeSsrShell.ts';
import { CLOUDFLARE_D1_SCHEMA_SQL } from '../lib/schemaSql.ts';
import { formatLevelVisibilitySummary, sanitizeLevelVisibility } from '../../src/lib/gradeLevelConfig.ts';
import { canonicalizeSubjectName, DEFAULT_SUBJECT_CATALOG, normalizeSubjectKey, sanitizeSubjectCatalog } from '../../src/lib/subjectCatalog.ts';
import { applyCoursePatch, applySiteConfigOverride, createCampus, createCoursePackageMutation, createSchool, deleteCampus, deleteCoursePackageMutation, deleteSchool, updateCampus, updateSchool } from '../../src/lib/domainMutations.ts';
import { cascadeSyncRoomUpdate } from '../../src/lib/workspaceIntegrity.ts';
import { DEFAULT_PROMO_BANNERS, ensureDefaultReusableBlocks, sanitizeRichHtml, sanitizeSafeUrl } from '../../src/lib/contentStudioEngine.ts';
import type { PricingRulesConfig, Room } from '../../src/types.ts';
import { buildDynamicTokensPayload, DEFAULT_PRICING_RULES, restoreMissingDefaultCourses } from '../../src/lib/dynamicTokensEngine.ts';
import { SECURITY_HEADERS } from '../lib/security.ts';
import { getDynamicTokensFromKv, loadStateReadOnly } from '../lib/storage.ts';
import { getEdgeCachedJson, putEdgeCachedJson } from '../lib/edgeCache.ts';
import { buildWeakEtag, isEtagMatched } from '../lib/threeTierCache.ts';

export async function handleBootstrapAndConfigRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, ctx, user, requireRole, readJson, json, loadState, saveState } = c;

  // 1. BOOTSTRAP (STRICTLY PUBLIC — 3-TIER L1/L2/L3 CACHED + ETAG 304)
  if (method === 'GET' && pathname === '/api/v1/bootstrap') {
    const built = await getOrBuildPublicBootstrapJson(env, ctx, (e) => loadStateReadOnly(e, ctx));
    const etag = buildWeakEtag(built.payload, `v${built.version}`);
    const cacheControl = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';
    const tierHeader =
      built.cacheStatus === 'L1-HIT'
        ? 'L1-MEMORY'
        : built.cacheStatus === 'KV-HIT'
          ? 'L2-KV'
          : 'MISS';
    if (isEtagMatched(request, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': cacheControl,
          'Cache-Tag': 'public,bootstrap',
          'X-Edge-Cache': built.cacheStatus,
          'X-Cache-Tier': tierHeader,
          Vary: 'Accept-Encoding',
          ...SECURITY_HEADERS,
        },
      });
    }
    return new Response(built.payload, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
        ETag: etag,
        'Cache-Tag': 'public,bootstrap',
        'X-Edge-Cache': built.cacheStatus,
        'X-Cache-Tier': tierHeader,
        Vary: 'Accept-Encoding',
        ...SECURITY_HEADERS,
      },
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/auth-policy') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ authPolicy: getPolicy(db), auditLogs: db.auditLogs || [] });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/auth-policy') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const nextPolicy = sanitizePolicyPatch(getPolicy(db), b);
    db.authPolicy = nextPolicy;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Chính sách Định danh & Phân quyền',
      detail: `Ngưỡng Gmail cá nhân HS: Lớp ${nextPolicy.minGradeForPersonalGmail}+ · Yêu cầu xác thực vào lớp: ${nextPolicy.requireAuthForClassroom ? 'Bật' : 'Tắt'} · PIN Phụ huynh: ${nextPolicy.requireParentPinOrCode ? 'Bắt buộc' : 'Tùy chọn'}.`,
    });
    await saveState(env, db);
    return json({ authPolicy: nextPolicy, auditLogs: db.auditLogs || [] });
  }

  if (method === 'GET' && pathname === '/api/v1/system/level-visibility') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      levelVisibility: sanitizeLevelVisibility(db.levelVisibility),
      stateVersion: db.stateVersion || 1,
    });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/level-visibility') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const prev = sanitizeLevelVisibility(db.levelVisibility);
    const b = await readJson<Record<string, unknown>>();
    const next = sanitizeLevelVisibility(
      {
        ...b,
        updatedAt: new Date().toISOString(),
        updatedBy: user!.email,
      },
      prev,
    );
    db.levelVisibility = next;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'LEVEL_VISIBILITY_UPDATE',
      targetLabel: 'Hiển thị Cấp học & Khối lớp (Công khai / Tạm ẩn)',
      detail: formatLevelVisibilitySummary(next),
      status: 'UPDATED',
    });
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({
      levelVisibility: next,
      summary: formatLevelVisibilitySummary(next),
      stateVersion: db.stateVersion || 1,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const subjects = sanitizeSubjectCatalog(db.subjectCatalog, [
      ...db.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
      ...db.timetable.filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
    ]);
    return json({ subjects, stateVersion: db.stateVersion || 1 });
  }

  if (method === 'POST' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ name?: string }>();
    const rawName = String(b.name || '').trim();
    if (rawName.length < 2 || rawName.length > 60) {
      return json({ error: 'Tên môn học cần từ 2 đến 60 ký tự.' }, 400);
    }
    if (/[,;+]/.test(rawName)) {
      return json({ error: 'Vui lòng nhập từng môn học riêng lẻ (không gộp bằng dấu phẩy hoặc dấu +).' }, 400);
    }
    const canonical = canonicalizeSubjectName(rawName);
    const nextCatalog = sanitizeSubjectCatalog(db.subjectCatalog, [canonical]);
    db.subjectCatalog = nextCatalog;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SUBJECT_CATALOG_ADD',
      targetLabel: canonical,
      detail: `Thêm môn học "${canonical}" vào danh mục môn học Trung tâm (tổng ${nextCatalog.length} môn).`,
      status: 'UPDATED',
    });
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({ subject: canonical, subjects: nextCatalog, stateVersion: db.stateVersion || 1 }, 201);
  }

  if (method === 'DELETE' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ name?: string }>();
    const rawName = String(b.name || url.searchParams.get('name') || '').trim();
    const key = normalizeSubjectKey(rawName);
    if (!key) return json({ error: 'Thiếu tên môn học cần xóa.' }, 400);
    const isDefault = DEFAULT_SUBJECT_CATALOG.some((s) => normalizeSubjectKey(s) === key);
    if (isDefault) return json({ error: 'Không thể xóa môn học chuẩn mặc định của hệ thống.' }, 400);
    const current = sanitizeSubjectCatalog(db.subjectCatalog);
    const next = current.filter((s) => normalizeSubjectKey(s) !== key);
    db.subjectCatalog = next;
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({ subjects: next, stateVersion: db.stateVersion || 1 });
  }


  // 5B. ROOMS, 2-GROUP TEACHERS, AVAILABILITY & LEAVES
  if (method === 'POST' && pathname === '/api/v1/rooms') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const code = String(b.code || '').trim().toUpperCase().slice(0, 24);
    const name = String(b.name || '').trim().slice(0, 80);
    if (code.length < 2 || name.length < 2) {
      return json({ error: 'Vui lòng nhập Mã phòng (VD: P106) và Tên phòng hợp lệ.' }, 400);
    }
    if (db.rooms.some((r) => r.code.toUpperCase() === code || r.name.toLowerCase() === name.toLowerCase())) {
      return json({ error: `Phòng ${name} (${code}) đã tồn tại.` }, 409);
    }
    const room: Room = {
      id: `room-${Date.now()}`,
      code,
      name,
      campus: String(b.campus || 'Cơ sở 1 (35 Lý Thường Kiệt)').trim().slice(0, 120),
      capacity: Math.max(1, Math.min(100, Number(b.capacity) || 18)),
      active: b.active !== false,
      note: b.note ? String(b.note).trim().slice(0, 240) : undefined,
    };
    db.rooms.push(room);
    await saveState(env, db);
    return json({ room }, 201);
  }

  const roomIdMatch = pathname.match(/^\/api\/v1\/rooms\/([^/]+)$/);
  if (method === 'PATCH' && roomIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const room = db.rooms.find((r) => r.id === roomIdMatch[1]);
    if (!room) return json({ error: 'Không tìm thấy phòng học.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const oldName = room.name;
    if (typeof b.code === 'string' && b.code.trim().length >= 2) room.code = b.code.trim().toUpperCase().slice(0, 24);
    if (typeof b.name === 'string' && b.name.trim().length >= 2) room.name = b.name.trim().slice(0, 80);
    if (typeof b.campus === 'string' && b.campus.trim()) room.campus = b.campus.trim().slice(0, 120);
    if (b.capacity !== undefined) room.capacity = Math.max(1, Math.min(100, Number(b.capacity) || room.capacity));
    if (typeof b.active === 'boolean') room.active = b.active;
    if (typeof b.note === 'string') room.note = b.note.trim().slice(0, 240) || undefined;
    const synced = cascadeSyncRoomUpdate(db, room, oldName);
    await saveState(env, db);
    return json({ room, synced });
  }

  if (method === 'DELETE' && roomIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const room = db.rooms.find((r) => r.id === roomIdMatch[1]);
    if (!room) return json({ error: 'Không tìm thấy phòng học.' }, 404);
    if (db.timetable.some((s) => s.status !== 'OFF' && (s.roomId === room.id || s.room === room.name))) {
      return json({ error: `Phòng ${room.name} đang có tiết học trong Thời khóa biểu.` }, 409);
    }
    db.rooms = db.rooms.filter((r) => r.id !== room.id);
    await saveState(env, db);
    return json({ deleted: true });
  }


  if (method === 'GET' && pathname === '/api/v1/system/cloudflare-schema') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    return json({
      sql: CLOUDFLARE_D1_SCHEMA_SQL,
      workerNotes:
        'Cloudflare Worker (worker/index.ts) và Pages Functions (functions/api/[[path]].ts) đã sẵn sàng. Hỗ trợ tự động lưu Cloudflare D1 (binding DB), KV (NHANTRI_KV) và Cron Trigger nhắc lịch 10 phút.',
    });
  }


  // REUSABLE CONTENT BLOCKS CRUD
  if (method === 'POST' && pathname === '/api/v1/content-blocks') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim();
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên Block tĩnh.' }, 400);
    const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
    const block = {
      id: `blk-${Date.now().toString(36)}`,
      name: name.slice(0, 120),
      category: (validCats.includes(String(b.category)) ? b.category : 'CUSTOM') as 'CONTACT' | 'SCHEDULE' | 'TUITION_OFFER' | 'CTA' | 'PARENT_NOTE' | 'CUSTOM',
      description: String(b.description || '').trim().slice(0, 260),
      htmlContent: sanitizeRichHtml(String(b.htmlContent || '')),
      isSystemDefault: false,
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.reusableBlocks.unshift(block);
    await saveState(env, db);
    return json({ block, blocks: db.reusableBlocks }, 201);
  }

  const blkMatch = pathname.match(/^\/api\/v1\/content-blocks\/([^/]+)$/);
  if (blkMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
    if (method === 'DELETE') {
      db.reusableBlocks = db.reusableBlocks.filter((item) => item.id !== blkMatch[1]);
      await saveState(env, db);
      return json({ deleted: true, blocks: db.reusableBlocks });
    }
    const block = db.reusableBlocks.find((item) => item.id === blkMatch[1]);
    if (!block) return json({ error: 'Không tìm thấy Block tĩnh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) block.name = b.name.trim().slice(0, 120);
    const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
    if (validCats.includes(String(b.category))) block.category = b.category as typeof block.category;
    if (typeof b.description === 'string') block.description = b.description.trim().slice(0, 260);
    if (typeof b.htmlContent === 'string') block.htmlContent = sanitizeRichHtml(b.htmlContent);
    block.updatedAt = new Date().toISOString();
    block.updatedBy = user!.email;
    await saveState(env, db);
    return json({ block, blocks: db.reusableBlocks });
  }

  // PROMOTIONAL BANNERS CRUD
  const cleanHex = (v: unknown, fb: string) => (/^#[0-9a-fA-F]{3,8}$/.test(String(v || '').trim()) ? String(v).trim() : fb);
  if (method === 'POST' && pathname === '/api/v1/promo-banners') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.promoBanners)) db.promoBanners = structuredClone(DEFAULT_PROMO_BANNERS);
    const b = await readJson<Record<string, unknown>>();
    const headline = String(b.headline || '').trim();
    if (headline.length < 3) return json({ error: 'Vui lòng nhập tiêu đề Banner.' }, 400);
    const banner = {
      id: `bnr-${Date.now().toString(36)}`,
      templateKey: String(b.templateKey || 'tpl-admissions-newyear').slice(0, 80),
      category: (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(String(b.category)) ? b.category : 'ADMISSIONS') as 'ADMISSIONS' | 'HOLIDAY' | 'URGENT',
      kicker: String(b.kicker || '').trim().slice(0, 120),
      headline: headline.slice(0, 220),
      subheadline: String(b.subheadline || '').trim().slice(0, 420),
      ctaLabel: String(b.ctaLabel || 'Tìm hiểu thêm').trim().slice(0, 60),
      ctaHref: sanitizeSafeUrl(String(b.ctaHref || '#courses'), false) || '#courses',
      imageUrl: sanitizeSafeUrl(String(b.imageUrl || ''), true),
      bgStart: cleanHex(b.bgStart, '#1E3A8A'),
      bgEnd: cleanHex(b.bgEnd, '#0F172A'),
      accentColor: cleanHex(b.accentColor, '#F59E0B'),
      textColor: cleanHex(b.textColor, '#FFFFFF'),
      layoutStyle: (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(String(b.layoutStyle))
        ? b.layoutStyle
        : 'SPLIT_IMAGE') as 'SPLIT_IMAGE' | 'FULL_BG' | 'CENTER_CARD' | 'SLIM_STRIP',
      textAlign: (b.textAlign === 'center' ? 'center' : 'left') as 'left' | 'center',
      fontSizeScale: Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1)),
      overlayOpacity: Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45)),
      borderStyle: (['NONE', 'CLEAN', 'FESTIVE'].includes(String(b.borderStyle)) ? b.borderStyle : 'CLEAN') as 'NONE' | 'CLEAN' | 'FESTIVE',
      placement: (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(String(b.placement))
        ? b.placement
        : 'HERO_SPOTLIGHT') as 'TOP_BAR' | 'HERO_SPOTLIGHT' | 'MID_PAGE' | 'POPUP',
      audience: (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(String(b.audience))
        ? b.audience
        : 'ALL') as 'ALL' | 'NEW_CUSTOMER' | 'PARENT' | 'TEACHER_STUDENT',
      startDate: b.startDate ? String(b.startDate).slice(0, 10) : undefined,
      endDate: b.endDate ? String(b.endDate).slice(0, 10) : undefined,
      active: b.active !== false,
      priority: Math.max(0, Math.min(100, Number(b.priority) || 10)),
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.promoBanners.unshift(banner);
    await saveState(env, db);
    return json({ banner, banners: db.promoBanners }, 201);
  }

  const bnrMatch = pathname.match(/^\/api\/v1\/promo-banners\/([^/]+)$/);
  if (bnrMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.promoBanners)) db.promoBanners = [];
    if (method === 'DELETE') {
      db.promoBanners = db.promoBanners.filter((item) => item.id !== bnrMatch[1]);
      await saveState(env, db);
      return json({ deleted: true, banners: db.promoBanners });
    }
    const banner = db.promoBanners.find((item) => item.id === bnrMatch[1]);
    if (!banner) return json({ error: 'Không tìm thấy Banner.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.templateKey === 'string') banner.templateKey = b.templateKey.slice(0, 80);
    if (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(String(b.category))) banner.category = b.category as typeof banner.category;
    if (typeof b.kicker === 'string') banner.kicker = b.kicker.trim().slice(0, 120);
    if (typeof b.headline === 'string' && b.headline.trim().length >= 3) banner.headline = b.headline.trim().slice(0, 220);
    if (typeof b.subheadline === 'string') banner.subheadline = b.subheadline.trim().slice(0, 420);
    if (typeof b.ctaLabel === 'string') banner.ctaLabel = b.ctaLabel.trim().slice(0, 60);
    if (typeof b.ctaHref === 'string') banner.ctaHref = sanitizeSafeUrl(b.ctaHref, false) || '#courses';
    if (typeof b.imageUrl === 'string') banner.imageUrl = sanitizeSafeUrl(b.imageUrl, true);
    if (b.bgStart) banner.bgStart = cleanHex(b.bgStart, banner.bgStart);
    if (b.bgEnd) banner.bgEnd = cleanHex(b.bgEnd, banner.bgEnd);
    if (b.accentColor) banner.accentColor = cleanHex(b.accentColor, banner.accentColor);
    if (b.textColor) banner.textColor = cleanHex(b.textColor, banner.textColor);
    if (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(String(b.layoutStyle))) banner.layoutStyle = b.layoutStyle as typeof banner.layoutStyle;
    if (b.textAlign === 'left' || b.textAlign === 'center') banner.textAlign = b.textAlign;
    if (b.fontSizeScale !== undefined) banner.fontSizeScale = Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1));
    if (b.overlayOpacity !== undefined) banner.overlayOpacity = Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45));
    if (['NONE', 'CLEAN', 'FESTIVE'].includes(String(b.borderStyle))) banner.borderStyle = b.borderStyle as typeof banner.borderStyle;
    if (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(String(b.placement))) banner.placement = b.placement as typeof banner.placement;
    if (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(String(b.audience))) banner.audience = b.audience as typeof banner.audience;
    if (b.startDate !== undefined) banner.startDate = b.startDate ? String(b.startDate).slice(0, 10) : undefined;
    if (b.endDate !== undefined) banner.endDate = b.endDate ? String(b.endDate).slice(0, 10) : undefined;
    if (typeof b.active === 'boolean') banner.active = b.active;
    if (b.priority !== undefined) banner.priority = Math.max(0, Math.min(100, Number(b.priority) || 10));
    banner.updatedAt = new Date().toISOString();
    banner.updatedBy = user!.email;
    await saveState(env, db);
    return json({ banner, banners: db.promoBanners });
  }


  // SITE CONFIG & COURSE DUAL-WRITE
  if (method === 'PATCH' && pathname === '/api/v1/site-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const overrides = applySiteConfigOverride(db, b, user!.email, user!.role === 'SUPER_ADMIN');
    await saveState(env, db);
    return json({ siteConfigOverrides: overrides, stateVersion: db.stateVersion });
  }

  if (method === 'GET' && pathname === '/api/v1/courses') {
    const isAdminCaller = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
    if (!isAdminCaller) {
      const cachedCourses = await getEdgeCachedJson(request, env, ['courses', 'bootstrap'], {
        browserMaxAgeSec: 60,
        edgeMaxAgeSec: 300,
      });
      if (cachedCourses) return cachedCourses;
    }
    const db = isAdminCaller ? await loadState(env) : await loadStateReadOnly(env, ctx);
    const sorted = [...(db.courses || [])].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
    );
    const courses = isAdminCaller ? sorted : sorted.filter((c) => c.isActive !== false);
    const bodyPayload = {
      ok: true,
      courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    };
    if (!isAdminCaller) {
      return putEdgeCachedJson(request, env, ['courses', 'bootstrap'], JSON.stringify(bodyPayload), 300, ctx);
    }
    return json(bodyPayload);
  }

  if (method === 'POST' && pathname === '/api/v1/courses') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const { course, error } = createCoursePackageMutation(db, b);
    if (error || !course) {
      return json({ error: error || 'Dữ liệu gói khóa học không hợp lệ.' }, 400);
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json(
      {
        ok: true,
        course,
        courses: db.courses,
        dynamicTokens: buildDynamicTokensPayload(db),
        stateVersion: db.stateVersion,
      },
      201,
    );
  }

  if (method === 'POST' && pathname === '/api/v1/courses/restore-defaults') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const { restored, courses } = restoreMissingDefaultCourses(db);
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      restoredCount: restored.length,
      restored,
      courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  const courseItemMatch = pathname.match(/^\/api\/v1\/courses\/([^/]+)$/);
  if (method === 'PATCH' && courseItemMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const updated = applyCoursePatch(db, decodeURIComponent(courseItemMatch[1]), b);
    if (!updated) return json({ error: 'Không tìm thấy khóa học cần cập nhật.' }, 404);
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      course: updated,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  if (method === 'DELETE' && courseItemMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const { deleted, error } = deleteCoursePackageMutation(db, decodeURIComponent(courseItemMatch[1]));
    if (error || !deleted) {
      return json({ error: error || 'Không tìm thấy gói khóa học cần xóa.' }, 404);
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      deleted,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  // MASTER CMS: DYNAMIC TOKENS, LIVE PRICING RULES, 60-ARTICLES & PROTECTED LIBRARY
  if (method === 'GET' && pathname === '/api/v1/dynamic-tokens') {
    const cachedTokens = await getEdgeCachedJson(request, env, ['courses', 'bootstrap'], {
      browserMaxAgeSec: 60,
      edgeMaxAgeSec: 300,
    });
    if (cachedTokens) return cachedTokens;
    const db = await loadStateReadOnly(env, ctx);
    const tokens = await getDynamicTokensFromKv(env, db);
    return putEdgeCachedJson(
      request,
      env,
      ['courses', 'bootstrap'],
      JSON.stringify({ tokens, pricingRules: db.pricingRules || DEFAULT_PRICING_RULES }),
      300,
      ctx,
    );
  }


  if (method === 'PUT' && pathname === '/api/v1/pricing-rules') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawRules = (b.pricingRules && typeof b.pricingRules === 'object' ? b.pricingRules : b) as Record<string, unknown>;
    const current: PricingRulesConfig = { ...DEFAULT_PRICING_RULES, ...(db.pricingRules || {}) };
    const clampMoney = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? Math.round(n) : fallback;
    };
    const clampPct = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 && n <= 60 ? Math.round(n * 10) / 10 : fallback;
    };
    const nextRules: PricingRulesConfig = {
      boardingFee: clampMoney(rawRules.boardingFee, current.boardingFee),
      shuttleFee: clampMoney(rawRules.shuttleFee, current.shuttleFee),
      annualDiscountPct: clampPct(rawRules.annualDiscountPct, current.annualDiscountPct),
      sibling2Pct: clampPct(rawRules.sibling2Pct ?? rawRules.sibling2DiscountPct, current.sibling2Pct),
      sibling3Pct: clampPct(rawRules.sibling3Pct ?? rawRules.sibling3DiscountPct, current.sibling3Pct),
      sibling4Pct: clampPct(rawRules.sibling4Pct ?? rawRules.sibling4DiscountPct, current.sibling4Pct),
      maxGroupSize: (() => {
        const g = Number(rawRules.maxGroupSize);
        return Number.isInteger(g) && g >= 1 && g <= 40 ? g : current.maxGroupSize;
      })(),
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.pricingRules = nextRules;
    db.siteConfigOverrides = {
      ...(db.siteConfigOverrides || {}),
      annualDiscountPercent: nextRules.annualDiscountPct,
    };
    if (Array.isArray(b.courses)) {
      for (const rawCourse of b.courses) {
        if (!rawCourse || typeof rawCourse !== 'object') continue;
        const rc = rawCourse as Record<string, unknown>;
        const cid = String(rc.id || '').trim();
        const target = db.courses.find((c) => c.id === cid || c.courseKey === cid);
        if (!target) continue;
        const rawPrice = rc.monthlyPrice !== undefined ? rc.monthlyPrice : rc.monthlyFee;
        if (rawPrice !== undefined) target.monthlyPrice = clampMoney(rawPrice, target.monthlyPrice);
        if (typeof rc.title === 'string' && rc.title.trim().length >= 3) target.title = rc.title.trim().slice(0, 140);
        if (rc.maxGroupSize !== undefined) {
          const g = Number(rc.maxGroupSize);
          if (Number.isInteger(g) && g >= 1 && g <= 40) target.maxGroupSize = g;
        }
        if (typeof rc.unitLabel === 'string' && rc.unitLabel.trim().length >= 1) {
          target.unitLabel = rc.unitLabel.trim().slice(0, 40);
        }
        if (typeof rc.isActive === 'boolean') target.isActive = rc.isActive;
        target.annualDiscountPercent = nextRules.annualDiscountPct;
        if (target.boardingAddonPrice !== undefined) target.boardingAddonPrice = nextRules.boardingFee;
        if (target.shuttleAddonPrice !== undefined) target.shuttleAddonPrice = nextRules.shuttleFee;
      }
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      pricingRules: db.pricingRules,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }


  // MULTI-CAMPUS MANAGEMENT (CS1, CS2, CS3...)
  if (method === 'POST' && pathname === '/api/v1/campuses') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createCampus(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ campus: result.campus, campuses: result.campuses }, 201);
  }

  const campusCodeMatch = pathname.match(/^\/api\/v1\/campuses\/([^/]+)$/);
  if (method === 'PATCH' && campusCodeMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = updateCampus(db, decodeURIComponent(campusCodeMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ campus: result.campus, campuses: result.campuses });
  }

  if (method === 'DELETE' && campusCodeMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteCampus(db, decodeURIComponent(campusCodeMatch[1]), user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ deleted: true, campuses: result.campuses });
  }


  // SCHOOL DIRECTORY MANAGEMENT (CẤP 1 / CẤP 2 / CẤP 3)
  if (method === 'POST' && pathname === '/api/v1/schools') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createSchool(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ school: result.school, schools: result.schools }, 201);
  }

  const schoolIdMatch = pathname.match(/^\/api\/v1\/schools\/([^/]+)$/);
  if (method === 'PATCH' && schoolIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = updateSchool(db, decodeURIComponent(schoolIdMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ school: result.school, schools: result.schools });
  }

  if (method === 'DELETE' && schoolIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteSchool(db, decodeURIComponent(schoolIdMatch[1]), user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ deleted: true, schools: result.schools });
  }


  return null;
}
