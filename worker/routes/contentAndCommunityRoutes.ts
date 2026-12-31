import {
  type WorkerRouteContext,
  getAllowedStudentIds,
} from './routeContext.ts';
import { autoSelectContextualImageForArticle } from '../../src/lib/activityImageGallery.ts';
import { addCommunityComment, createCommunityPost, createTeacherResource, deleteCommunityPost, deleteTeacherResource, likeCommunityPost, moderateCommunityComment, moderateCommunityPost, projectCommunityPostsForViewer, updateCommunityModerationConfig } from '../../src/lib/domainMutations.ts';
import { DEFAULT_EDITORIAL_ARTICLES, sanitizeRichHtml, sanitizeSafeUrl, slugifyVietnamese } from '../../src/lib/contentStudioEngine.ts';
import type { LessonPrepRecord } from '../../src/types.ts';
import { buildDynamicTokensPayload, resolveDynamicTokens } from '../../src/lib/dynamicTokensEngine.ts';
import { MASTER_60_ARTICLES, mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
import { buildTutorPrepQueue, createHomeworkAssignment } from '../../src/lib/lifecycleEngine.ts';
import { getEdgeCachedJson, putEdgeCachedJson } from '../lib/edgeCache.ts';
import { SECURITY_HEADERS, isWorkerRateLimited } from '../lib/security.ts';
import { getDynamicTokensFromKv } from '../lib/storage.ts';

export async function handleContentAndCommunityRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, ctx, user, requireRole, readJson, json, loadState, saveState } = c;

  if (method === 'POST' && pathname === '/api/v1/homework') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    try {
      const assignment = createHomeworkAssignment(
        db,
        {
          title: String(b.title || ''),
          centerClass: String(b.centerClass || ''),
          subject: String(b.subject || 'Toán'),
          dueDate: String(b.dueDate || ''),
          examId: typeof b.examId === 'string' ? b.examId : undefined,
          description: typeof b.description === 'string' ? b.description : undefined,
        },
        { email: user!.email, role: user!.role },
      );
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ assignment, stateVersion: nextVersion }, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể giao bài tập.' }, 400);
    }
  }

  const hwSubMatch = pathname.match(/^\/api\/v1\/homework\/([^/]+)\/submission$/);
  if (method === 'PATCH' && hwSubMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const hw = (db.homeworkAssignments || []).find((h) => h.id === hwSubMatch[1]);
    if (!hw) return json({ error: 'Không tìm thấy bài tập.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const studentId = String(b.studentId || user!.linkedStudentId || '').trim();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    if (!isStaff && !getAllowedStudentIds(user).includes(studentId)) {
      return json({ error: 'Không có quyền cập nhật bài làm của học sinh khác.' }, 403);
    }
    let sub = hw.submissions.find((s) => s.studentId === studentId);
    if (!sub) {
      const st = db.students.find((s) => s.id === studentId);
      if (!st) return json({ error: 'Không tìm thấy học sinh.' }, 404);
      sub = { studentId: st.id, studentName: st.fullName, studentCode: st.code, status: 'NOT_STARTED' };
      hw.submissions.push(sub);
    }
    const staffStatuses = ['NOT_STARTED', 'SUBMITTED', 'NEEDS_REVIEW', 'COMPLETED'];
    const studentStatuses = ['NOT_STARTED', 'SUBMITTED'];
    const allowedStatuses = isStaff ? staffStatuses : studentStatuses;
    if (typeof b.status === 'string' && allowedStatuses.includes(b.status)) {
      sub.status = b.status as typeof sub.status;
    } else if (!isStaff) {
      sub.status = 'SUBMITTED';
    }
    if (isStaff && b.score !== undefined && Number.isFinite(Number(b.score))) {
      sub.score = Math.max(0, Math.min(10, Number(b.score)));
    }
    if (isStaff && Array.isArray(b.weakTopics)) {
      sub.weakTopics = b.weakTopics.map((x) => String(x).trim()).filter(Boolean).slice(0, 6);
    }
    if (isStaff && typeof b.tutorNote === 'string') {
      sub.tutorNote = b.tutorNote.trim().slice(0, 400);
    }
    sub.updatedAt = new Date().toISOString();
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ assignment: hw, submission: sub, stateVersion: nextVersion });
  }

  if (method === 'GET' && pathname === '/api/v1/homework/tutor-prep') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const classFilter = url.searchParams.get('classFilter') || undefined;
    const queue = buildTutorPrepQueue(db, classFilter);
    return json({ queue, total: queue.length });
  }


  // EDITORIAL ARTICLES CRUD
  if (method === 'POST' && pathname === '/api/v1/articles') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài viết.' }, 400);
    const nowIso = new Date().toISOString();
    const status = b.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    if (!Array.isArray(db.editorialArticles)) db.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
    const category = String(b.category || 'Tin tức & Thông báo').trim().slice(0, 80);
    const excerpt = String(b.excerpt || '').trim().slice(0, 420);
    const rawCover = sanitizeSafeUrl(String(b.coverImageUrl || ''), true);
    const existingCovers = db.editorialArticles
      .map((a) => a.coverImageUrl)
      .filter((u): u is string => Boolean(u));
    const coverImageUrl =
      rawCover ||
      autoSelectContextualImageForArticle({
        title,
        excerpt,
        category,
        seed: `${title}-${Date.now()}`,
        existingUrls: existingCovers,
        allowSyntheticWhenExhausted: true,
      }).url;
    const rawPillar = Number(b.pillar);
    const pillar = rawPillar >= 1 && rawPillar <= 6 ? (rawPillar as 1 | 2 | 3 | 4 | 5 | 6) : undefined;
    const article = {
      id: `art-${Date.now().toString(36)}`,
      title: title.slice(0, 220),
      slug: slugifyVietnamese(title),
      category,
      pillar,
      orderNum: Number.isFinite(Number(b.orderNum)) ? Number(b.orderNum) : undefined,
      brandCoverCode: typeof b.brandCoverCode === 'string' ? b.brandCoverCode.trim().slice(0, 16) : undefined,
      coverR2Key:
        typeof b.coverR2Key === 'string' &&
        /^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(
          b.coverR2Key.trim(),
        )
          ? b.coverR2Key.trim()
          : undefined,
      linkedCourseId: typeof b.linkedCourseId === 'string' ? b.linkedCourseId.trim().slice(0, 60) : undefined,
      linkedModule: typeof b.linkedModule === 'string' ? b.linkedModule.trim().slice(0, 60) : undefined,
      excerpt,
      coverImageUrl,
      contentHtml: sanitizeRichHtml(String(b.contentHtml || '')),
      authorName: user!.name || 'Ban Quản Trị',
      authorEmail: user!.email,
      status: status as 'DRAFT' | 'PUBLISHED',
      featured: Boolean(b.featured),
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: status === 'PUBLISHED' ? nowIso : undefined,
    };
    db.editorialArticles.unshift(article);
    await saveState(env, db);
    return json({ article }, 201);
  }

  const artMatch = pathname.match(/^\/api\/v1\/articles\/([^/]+)$/);
  if (artMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.editorialArticles)) db.editorialArticles = [];
    if (method === 'DELETE') {
      db.editorialArticles = db.editorialArticles.filter((a) => a.id !== artMatch[1]);
      await saveState(env, db);
      return json({ deleted: true });
    }
    let article = db.editorialArticles.find((a) => a.id === artMatch[1]);
    if (!article) {
      const masterSeed = MASTER_60_ARTICLES.find((m) => m.id === artMatch[1]);
      if (masterSeed) {
        article = structuredClone(masterSeed);
        db.editorialArticles.push(article);
      }
    }
    if (!article) return json({ error: 'Không tìm thấy bài viết.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim().length >= 3) {
      article.title = b.title.trim().slice(0, 220);
      article.slug = slugifyVietnamese(article.title);
    }
    if (typeof b.category === 'string') article.category = b.category.trim().slice(0, 80);
    if (typeof b.excerpt === 'string') article.excerpt = b.excerpt.trim().slice(0, 420);
    if (typeof b.coverImageUrl === 'string') article.coverImageUrl = sanitizeSafeUrl(b.coverImageUrl, true);
    if (typeof b.contentHtml === 'string') article.contentHtml = sanitizeRichHtml(b.contentHtml);
    if (b.pillar !== undefined) {
      const p = Number(b.pillar);
      if (p >= 1 && p <= 6) article.pillar = p as 1 | 2 | 3 | 4 | 5 | 6;
    }
    if (typeof b.brandCoverCode === 'string') article.brandCoverCode = b.brandCoverCode.trim().slice(0, 16);
    if (typeof b.coverR2Key === 'string') {
      const trimmedKey = b.coverR2Key.trim();
      if (!trimmedKey) {
        article.coverR2Key = undefined;
      } else if (/^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(trimmedKey)) {
        article.coverR2Key = trimmedKey;
      }
    }
    if (typeof b.linkedCourseId === 'string') article.linkedCourseId = b.linkedCourseId.trim().slice(0, 60) || undefined;
    if (typeof b.linkedModule === 'string') article.linkedModule = b.linkedModule.trim().slice(0, 60) || undefined;
    if (b.status === 'DRAFT' || b.status === 'PUBLISHED') {
      article.status = b.status;
      if (article.status === 'PUBLISHED' && !article.publishedAt) article.publishedAt = new Date().toISOString();
    }
    if (typeof b.featured === 'boolean') article.featured = b.featured;
    article.updatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({ article });
  }


  if (method === 'GET' && pathname === '/api/articles') {
    const summaryOnly = url.searchParams.get('summary') === '1';
    if (summaryOnly) {
      const cachedList = await getEdgeCachedJson(request, env, ['news']);
      if (cachedList) return cachedList;
    }
    const db = await loadState(env);
    const tokens = await getDynamicTokensFromKv(env, db);
    const pillarFilter = Number(url.searchParams.get('pillar') || 0);
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const stripHtmlLength = (html?: string) =>
      (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const articles = mergeWithMaster60Articles(db.editorialArticles)
      .filter((a) => a.status === 'PUBLISHED')
      .filter((a) => (pillarFilter >= 1 && pillarFilter <= 6 ? a.pillar === pillarFilter : true))
      .map(({ authorEmail: _ae, ...pub }) => {
        const resolvedTitle = resolveDynamicTokens(pub.title, tokens, false);
        const resolvedSummary = resolveDynamicTokens(pub.excerpt, tokens, false);
        const resolvedModule = pub.linkedModule ? resolveDynamicTokens(pub.linkedModule, tokens, false) : undefined;
        const readTimeMinutes = Math.max(2, Math.ceil(stripHtmlLength(pub.contentHtml) / 900));
        if (summaryOnly) {
          return {
            id: pub.id,
            slug: pub.slug,
            title: resolvedTitle,
            excerpt: resolvedSummary.slice(0, 220),
            category: pub.category,
            pillar: pub.pillar,
            orderNum: pub.orderNum,
            brandCoverCode: pub.brandCoverCode,
            coverImageUrl: pub.coverImageUrl,
            coverR2Key: pub.coverR2Key,
            publishedAt: pub.publishedAt || pub.updatedAt || pub.createdAt,
            updatedAt: pub.updatedAt,
            authorName: pub.authorName,
            status: pub.status,
            featured: Boolean(pub.featured),
            linkedCourseId: pub.linkedCourseId,
            linkedModule: resolvedModule,
            readTimeMinutes,
            isSummaryOnly: true,
          };
        }
        const resolvedHtml = resolveDynamicTokens(pub.contentHtml, tokens, true);
        const resolvedMd = pub.contentMd ? resolveDynamicTokens(pub.contentMd, tokens, false) : undefined;
        return {
          ...pub,
          title: resolvedTitle,
          excerpt: resolvedSummary,
          summary: resolvedSummary,
          contentHtml: resolvedHtml,
          contentMd: resolvedMd,
          content_md: resolvedMd,
          order_num: pub.orderNum,
          cover_r2_key: pub.coverR2Key,
          linked_course_id: pub.linkedCourseId,
          linkedModule: resolvedModule,
          linked_module: resolvedModule,
          published_at: pub.publishedAt,
          readTimeMinutes,
        };
      })
      .filter((a) =>
        !q
          ? true
          : `${a.title} ${a.excerpt} ${a.category} ${a.brandCoverCode || ''} ${a.slug}`.toLowerCase().includes(q),
      );
    const payload = summaryOnly
      ? { articles, total: articles.length }
      : { articles, total: articles.length, dynamicTokens: tokens };
    if (summaryOnly) {
      return putEdgeCachedJson(request, env, ['news'], JSON.stringify(payload), 300, ctx);
    }
    return json(payload);
  }

  const publicArticleSlugMatch = pathname.match(/^\/api\/articles\/([^/]+)$/);
  if (method === 'GET' && publicArticleSlugMatch) {
    const cachedArticle = await getEdgeCachedJson(request, env, ['news']);
    if (cachedArticle) return cachedArticle;
    const db = await loadState(env);
    const tokens = await getDynamicTokensFromKv(env, db);
    const slugParam = decodeURIComponent(publicArticleSlugMatch[1]).trim();
    const found = mergeWithMaster60Articles(db.editorialArticles).find(
      (a) => a.status === 'PUBLISHED' && (a.slug === slugParam || a.id === slugParam),
    );
    if (!found) {
      return json({ error: 'Không tìm thấy bài viết.' }, 404);
    }
    const { authorEmail: _ae, ...pub } = found;
    const resolvedTitle = resolveDynamicTokens(pub.title, tokens, false);
    const resolvedSummary = resolveDynamicTokens(pub.excerpt, tokens, false);
    const resolvedHtml = resolveDynamicTokens(pub.contentHtml, tokens, true);
    const resolvedMd = pub.contentMd ? resolveDynamicTokens(pub.contentMd, tokens, false) : undefined;
    const resolvedModule = pub.linkedModule ? resolveDynamicTokens(pub.linkedModule, tokens, false) : undefined;
    const stripHtmlLength = (html?: string) =>
      (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const payload = {
      article: {
        ...pub,
        title: resolvedTitle,
        excerpt: resolvedSummary,
        summary: resolvedSummary,
        contentHtml: resolvedHtml,
        contentMd: resolvedMd,
        content_md: resolvedMd,
        order_num: pub.orderNum,
        cover_r2_key: pub.coverR2Key,
        linked_course_id: pub.linkedCourseId,
        linkedModule: resolvedModule,
        linked_module: resolvedModule,
        published_at: pub.publishedAt,
        readTimeMinutes: Math.max(2, Math.ceil(stripHtmlLength(resolvedHtml) / 900)),
        isSummaryOnly: false,
      },
      dynamicTokens: tokens,
    };
    return putEdgeCachedJson(request, env, ['news'], JSON.stringify(payload), 300, ctx);
  }


  if (method === 'GET' && pathname === '/api/v1/lesson-preps') {
    const isStaff = Boolean(user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role));
    if (!isStaff) {
      const cachedPreps = await getEdgeCachedJson(request, env, ['news'], {
        browserMaxAgeSec: 60,
        edgeMaxAgeSec: 300,
      });
      if (cachedPreps) return cachedPreps;
    }
    const db = await loadState(env);
    const items = isStaff
      ? (db.lessonPreps || [])
      : (db.lessonPreps || [])
          .filter((p) => p.isPublished)
          .map(({ updatedBy: _ub, r2FileKey: _rk, ...pub }) => pub);
    if (!isStaff) {
      return putEdgeCachedJson(request, env, ['news'], JSON.stringify({ items, total: items.length }), 300, ctx);
    }
    return json({ items, total: items.length });
  }

  if (method === 'POST' && pathname === '/api/v1/lesson-preps') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài soạn.' }, 400);
    const gradeNum = Number(b.grade);
    const grade = Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? gradeNum : 6;
    const weekNum = Number(b.weekNumber);
    const weekNumber = Number.isInteger(weekNum) && weekNum >= 1 && weekNum <= 52 ? weekNum : 1;
    const nowIso = new Date().toISOString();
    const item: LessonPrepRecord = {
      id: `prep-${Date.now().toString(36)}`,
      title: title.slice(0, 180),
      grade,
      level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
      subject: String(b.subject || 'Toán học').trim().slice(0, 60),
      weekNumber,
      schoolTag: String(b.schoolTag || 'Chung').trim().slice(0, 80),
      summary: String(b.summary || '').trim().slice(0, 420),
      keyTakeaways: Array.isArray(b.keyTakeaways)
        ? b.keyTakeaways.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8)
        : undefined,
      r2FileKey: typeof b.r2FileKey === 'string' ? b.r2FileKey.trim().slice(0, 220) : undefined,
      fileUrl: typeof b.fileUrl === 'string' ? sanitizeSafeUrl(b.fileUrl, true) : undefined,
      isPublished: b.isPublished !== false,
      updatedAt: nowIso,
      updatedBy: user!.name || user!.email,
    };
    if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
    db.lessonPreps.unshift(item);
    db.dynamicTokensUpdatedAt = nowIso;
    await saveState(env, db);
    return json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) }, 201);
  }

  const lessonPrepMatch = pathname.match(/^\/api\/v1\/lesson-preps\/([^/]+)$/);
  if (lessonPrepMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = method === 'DELETE' ? requireRole(['MANAGER']) : requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
    const targetId = decodeURIComponent(lessonPrepMatch[1]);
    if (method === 'DELETE') {
      const before = db.lessonPreps.length;
      db.lessonPreps = db.lessonPreps.filter((p) => p.id !== targetId);
      if (db.lessonPreps.length === before) return json({ error: 'Không tìm thấy bài soạn cần xóa.' }, 404);
      db.dynamicTokensUpdatedAt = new Date().toISOString();
      await saveState(env, db);
      return json({ ok: true, deleted: true, dynamicTokens: buildDynamicTokensPayload(db) });
    }
    const item = db.lessonPreps.find((p) => p.id === targetId);
    if (!item) return json({ error: 'Không tìm thấy bài soạn cần cập nhật.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim().length >= 3) item.title = b.title.trim().slice(0, 180);
    if (b.grade !== undefined) {
      const g = Number(b.grade);
      if (Number.isInteger(g) && g >= 1 && g <= 12) {
        item.grade = g;
        item.level = g <= 5 ? 'CAP_1' : g <= 9 ? 'CAP_2' : 'CAP_3';
      }
    }
    if (b.weekNumber !== undefined) {
      const w = Number(b.weekNumber);
      if (Number.isInteger(w) && w >= 1 && w <= 52) item.weekNumber = w;
    }
    if (typeof b.subject === 'string') item.subject = b.subject.trim().slice(0, 60);
    if (typeof b.schoolTag === 'string') item.schoolTag = b.schoolTag.trim().slice(0, 80);
    if (typeof b.summary === 'string') item.summary = b.summary.trim().slice(0, 420);
    if (Array.isArray(b.keyTakeaways)) {
      item.keyTakeaways = b.keyTakeaways.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8);
    }
    if (typeof b.r2FileKey === 'string') item.r2FileKey = b.r2FileKey.trim().slice(0, 220);
    if (typeof b.fileUrl === 'string') item.fileUrl = sanitizeSafeUrl(b.fileUrl, true);
    if (typeof b.isPublished === 'boolean') item.isPublished = b.isPublished;
    item.updatedAt = new Date().toISOString();
    item.updatedBy = user!.name || user!.email;
    db.dynamicTokensUpdatedAt = item.updatedAt;
    await saveState(env, db);
    return json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) });
  }

  const prepDownloadMatch = pathname.match(/^\/api\/v1\/library\/lesson-preps\/([^/]+)\/download$/);
  if (method === 'GET' && prepDownloadMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const item = (db.lessonPreps || []).find((p) => p.id === decodeURIComponent(prepDownloadMatch[1]));
    if (!item) return json({ error: 'Không tìm thấy bài soạn học tập.' }, 404);
    const r2 = env.MEDIA_BUCKET || env.R2_MEDIA;
    if (r2 && item.r2FileKey) {
      const obj = await r2.get(item.r2FileKey);
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${slugifyVietnamese(item.title).slice(0, 60) || item.id}"`,
            ...SECURITY_HEADERS,
          },
        });
      }
    }
    const safeName = `${slugifyVietnamese(item.title).slice(0, 60) || item.id}.txt`;
    const sheet = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — KHO BÀI SOẠN RIÊNG (PROTECTED)',
      'CS1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang',
      'Hotline/Zalo: 0383.88.45.75 (Cô Mẫn)',
      '====================================================================',
      `Tài liệu: ${item.title}`,
      `Môn: ${item.subject} · Khối ${item.grade} · Trường: ${item.schoolTag}`,
      `Tuần học: Tuần ${item.weekNumber}`,
      `Người tải: ${user!.name} (${user!.role})`,
      '--------------------------------------------------------------------',
      'NỘI DUNG TÓM TẮT & HƯỚNG DẪN TỰ HỌC / TRẢ BÀI:',
      item.summary,
      ...(item.keyTakeaways && item.keyTakeaways.length > 0
        ? ['', 'KIẾN THỨC TRỌNG TÂM:', ...item.keyTakeaways.map((k, idx) => `${idx + 1}. ${k}`)]
        : []),
      '',
      'BƯỚC 1: Ôn lý thuyết trọng tâm 15 phút theo khung sơ đồ kiến thức.',
      'BƯỚC 2: Hoàn thành tối thiểu 03 bài tập tự luyện trước giờ Trả bài tại Trung tâm.',
      'BƯỚC 3: Ghi chú lại các câu hỏi chưa rõ để Giáo viên Quản nhiệm kèm riêng 1-1.',
      item.fileUrl ? `\nTệp đính kèm gốc: ${item.fileUrl}` : '',
    ].join('\n');
    return new Response(sheet, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        ...SECURITY_HEADERS,
      },
    });
  }

  const examDownloadMatch = pathname.match(/^\/api\/v1\/library\/exams\/([^/]+)\/download$/);
  if (method === 'GET' && examDownloadMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const exam = (db.exams || []).find((ex) => ex.id === decodeURIComponent(examDownloadMatch[1]));
    if (!exam) return json({ error: 'Không tìm thấy đề thi trong thư viện.' }, 404);
    const safeName = `${slugifyVietnamese(exam.title).slice(0, 60) || exam.id}.txt`;
    const lines = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — THƯ VIỆN ĐỀ THI CHUẨN GDPT 2018',
      `Đề thi: ${exam.title}`,
      `Môn: ${exam.subject} · Khối ${exam.grade} · Thời gian: ${exam.durationMinutes} phút`,
      `Người tải: ${user!.name} (${user!.role})`,
      '====================================================================',
      '',
      ...(exam.questions || []).flatMap((q, idx) => [
        `Câu ${idx + 1}: ${q.prompt}`,
        ...(q.options || []).map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`),
        `   => Đáp án đúng: ${String.fromCharCode(65 + (q.correctIndex ?? 0))}${q.explanation ? ` (${q.explanation})` : ''}`,
        '',
      ]),
    ];
    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        ...SECURITY_HEADERS,
      },
    });
  }


  // TEACHER RESOURCES & GOOGLE DRIVE CONTRIBUTIONS
  if (method === 'POST' && pathname === '/api/v1/teacher-resources') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createTeacherResource(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ resource: result.resource, teacherResources: db.teacherResources }, 201);
  }

  const resDeleteMatch = pathname.match(/^\/api\/v1\/teacher-resources\/([^/]+)$/);
  if (method === 'DELETE' && resDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteTeacherResource(db, resDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, teacherResources: db.teacherResources });
  }

  // MINI SOCIAL NETWORK & MODERATION
  if (method === 'POST' && pathname === '/api/v1/community/posts') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createCommunityPost(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        post: result.post,
        moderationReason: result.moderationReason,
        communityPosts: projectCommunityPostsForViewer(db, user!),
      },
      201,
    );
  }

  const commLikeMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/like$/);
  if (method === 'POST' && commLikeMatch) {
    if (isWorkerRateLimited(request, 'community-like', 30, 60_000)) {
      return json({ error: 'Thao tác thả tim quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const db = await loadState(env);
    const actorKey = user ? `u:${user.id}` : `ip:${request.headers.get('cf-connecting-ip') || 'anon'}`;
    const result = likeCommunityPost(db, commLikeMatch[1], actorKey);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  const commCommentMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/comments$/);
  if (method === 'POST' && commCommentMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = addCommunityComment(db, commCommentMatch[1], b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        comment: result.comment,
        moderationReason: result.moderationReason,
        communityPosts: projectCommunityPostsForViewer(db, user!),
      },
      201,
    );
  }

  const commPostModMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/moderate$/);
  if (method === 'PATCH' && commPostModMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = moderateCommunityPost(
      db,
      commPostModMatch[1],
      String(b.status || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'PENDING' | 'REJECTED',
      typeof b.reason === 'string' ? b.reason : undefined,
      user!,
    );
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ post: result.post, communityPosts: db.communityPosts });
  }

  const commCmtModMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/comments\/([^/]+)\/moderate$/);
  if (method === 'PATCH' && commCmtModMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const action = String(b.action || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'REJECTED' | 'DELETE';
    const result = moderateCommunityComment(db, commCmtModMatch[1], commCmtModMatch[2], action, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ post: result.post, communityPosts: db.communityPosts });
  }

  const commDeleteMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)$/);
  if (method === 'DELETE' && commDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteCommunityPost(db, commDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, communityPosts: projectCommunityPostsForViewer(db, user!) });
  }

  if (method === 'PATCH' && pathname === '/api/v1/community/moderation-config') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const config = updateCommunityModerationConfig(db, b, user!);
    await saveState(env, db);
    return json({ config });
  }


  return null;
}
