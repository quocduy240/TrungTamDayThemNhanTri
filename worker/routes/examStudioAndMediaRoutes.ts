import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  nowFormatted,
  todayIso,
  appendAuditLog,
} from './routeContext.ts';
import { dispatchUpcomingReminders, getOrBuildUserNotificationPref, resolvePrefKey, validateWebhookUrl } from '../../src/lib/reminderDispatcher.ts';
import { DEFAULT_AI_AGENT_PLANS, deletePrintTemplateForActor, ensureExamStudioState, getExamStudioGovernancePayload, getOrCreateTeacherLicense, listExamStudioLibrary, listPrintTemplatesForActor, runDeterministicExamGeneration, saveExamStudioAssignment, saveExamStudioLibraryResource, updateTeacherLicensePreferences, upsertMoetExamTemplate, upsertPrintTemplateForActor } from '../../src/examStudio/server/examStudioService.ts';
import type { ScoreRecord, UserNotificationPreference, UserRole } from '../../src/types.ts';
import { mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
import { isWorkerRateLimitedDistributed } from '../lib/security.ts';
import { deleteR2Media, listBrandGalleryR2Keys, listR2Media, serveBrandGalleryFromR2, serveMediaFromR2, uploadBrandGalleryImageToR2, uploadMediaToR2 } from '../lib/r2Media.ts';

export async function handleExamStudioAndMediaRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, ctx, user, requireRole, readJson, json, loadState, saveState } = c;

  // 9. EXAM SUBMISSION
  const examSubmitMatch = pathname.match(/^\/api\/v1\/exams\/([^/]+)\/submit$/);
  if (method === 'POST' && examSubmitMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const exam = db.exams.find((e) => e.id === examSubmitMatch[1]);
    if (!exam) return json({ error: 'Không tìm thấy đề thi.' }, 404);
    const b = await readJson<{ answers?: number[]; studentId?: string }>();
    const answers = Array.isArray(b.answers) ? b.answers : [];
    let correctCount = 0;
    const breakdown = exam.questions.map((q, idx) => {
      const selected = typeof answers[idx] === 'number' ? answers[idx] : -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });
    const totalQ = exam.questions.length;
    const score = totalQ > 0 ? Math.round((correctCount / totalQ) * 10 * 100) / 100 : 0;
    exam.attemptsCount += 1;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const allowedIds = getAllowedStudentIds(user);
    const requestedStudentId = typeof b.studentId === 'string' ? b.studentId.trim() : '';
    let targetStudentId: string | undefined;
    if (isStaff) {
      targetStudentId = requestedStudentId || user!.linkedStudentId;
    } else if (requestedStudentId) {
      if (!allowedIds.includes(requestedStudentId)) {
        return json({ error: 'Bạn chỉ có thể lưu kết quả bài thi cho học sinh thuộc tài khoản của mình.' }, 403);
      }
      targetStudentId = requestedStudentId;
    } else {
      targetStudentId = user!.linkedStudentId || allowedIds[0];
    }
    const student = targetStudentId ? db.students.find((s) => s.id === targetStudentId) : undefined;
    let savedScore: ScoreRecord | null = null;
    if (student) {
      savedScore = {
        id: `sc-quiz-${Date.now()}`,
        studentId: student.id,
        studentName: student.fullName,
        centerClass: student.centerClass,
        subject: exam.subject,
        examType: 'TRAC_NGHIEM_ONLINE',
        score,
        maxScore: 10,
        date: todayIso(),
        school: student.school,
        source: 'ONLINE_QUIZ',
        verified: true,
        aiSummary: `Hoàn thành ${exam.title}: đúng ${correctCount}/${totalQ} câu.`,
      };
      db.scores.unshift(savedScore);
    }
    await saveState(env, db);
    return json({ correctCount, totalQuestions: totalQ, score, breakdown, savedScore });
  }


  if (method === 'POST' && pathname === '/api/v1/notifications/read-all') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isAdminUser = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN';
    db.notifications.forEach((n) => {
      if (isAdminUser || n.targetRole === 'ALL' || n.targetRole === user!.role) {
        n.read = true;
      }
    });
    await saveState(env, db);
    return json({ ok: true });
  }


  // 10c. NOTIFICATION PREFERENCES & 10-MINUTE DISPATCHER
  if (method === 'GET' && pathname === '/api/v1/me/notification-prefs') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    return json({ preference: getOrBuildUserNotificationPref(db, user!) });
  }

  if (method === 'PUT' && pathname === '/api/v1/me/notification-prefs') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const current = getOrBuildUserNotificationPref(db, user!);
    const b = await readJson<Record<string, unknown>>();
    const rawChannels = (b.channels || {}) as Record<string, unknown>;
    const lead = Number(b.leadMinutes);
    const validLead = lead === 5 || lead === 10 || lead === 15 ? lead : current.leadMinutes || 10;

    const updated: UserNotificationPreference = {
      userId: resolvePrefKey(user!),
      role: user!.role,
      displayName: user!.name,
      enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
      leadMinutes: validLead,
      channels: {
        WEB: typeof rawChannels.WEB === 'boolean' ? rawChannels.WEB : current.channels.WEB,
        ZALO: typeof rawChannels.ZALO === 'boolean' ? rawChannels.ZALO : current.channels.ZALO,
        EMAIL: typeof rawChannels.EMAIL === 'boolean' ? rawChannels.EMAIL : current.channels.EMAIL,
        FACEBOOK:
          typeof rawChannels.FACEBOOK === 'boolean' ? rawChannels.FACEBOOK : current.channels.FACEBOOK,
      },
      zaloPhone: typeof b.zaloPhone === 'string' ? b.zaloPhone.trim().slice(0, 30) : current.zaloPhone,
      email: typeof b.email === 'string' ? b.email.trim().slice(0, 140) : current.email,
      facebookPsid:
        typeof b.facebookPsid === 'string' ? b.facebookPsid.trim().slice(0, 120) : current.facebookPsid,
      updatedAt: nowFormatted(),
    };
    if (!Array.isArray(db.notificationPrefs)) db.notificationPrefs = [];
    const idx = db.notificationPrefs.findIndex((p) => p.userId === updated.userId);
    if (idx >= 0) db.notificationPrefs[idx] = updated;
    else db.notificationPrefs.unshift(updated);
    await saveState(env, db);
    return json({ preference: updated });
  }

  if (method === 'POST' && pathname === '/api/v1/me/notification-prefs/test') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const pref = getOrBuildUserNotificationPref(db, user!);
    const activeChannels = Object.entries(pref.channels)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k)
      .join(', ');
    const notif = {
      id: `ntf-test-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Kiểm thử nhắc lịch trước ${pref.leadMinutes} phút`,
      body: `Xin chào ${user!.name}! Kênh đang bật: ${activeChannels || 'WEB'}. Bạn sẽ nhận nhắc phòng học & giờ vào lớp tự động trước ${pref.leadMinutes} phút.`,
      channel: 'APP' as const,
      targetRole: user!.role,
      read: false,
    };
    db.notifications.unshift(notif);
    await saveState(env, db);
    return json({ ok: true, notification: notif, preference: pref });
  }

  if (method === 'GET' && pathname === '/api/v1/system/notification-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      config: db.notificationConfig,
      logs: db.reminderDispatchLogs || [],
      subscriberCount: (db.notificationPrefs || []).filter((p) => p.enabled).length,
    });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/notification-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const curr = db.notificationConfig;
    const urlFields: Array<
      'zaloWebhookUrl' | 'emailWebhookUrl' | 'facebookWebhookUrl' | 'unifiedWebhookUrl'
    > = ['zaloWebhookUrl', 'emailWebhookUrl', 'facebookWebhookUrl', 'unifiedWebhookUrl'];
    const validatedUrls: Partial<Record<(typeof urlFields)[number], string>> = {};
    for (const field of urlFields) {
      if (typeof b[field] === 'string') {
        const check = validateWebhookUrl(b[field] as string);
        if (!check.ok) return json({ error: `${field}: ${check.error}` }, 400);
        validatedUrls[field] = check.url || '';
      }
    }
    const rawCh = (b.channelsEnabled || {}) as Record<string, unknown>;
    const lead = Number(b.leadMinutes);
    const leadMinutes = Number.isFinite(lead) ? Math.min(60, Math.max(5, Math.round(lead))) : curr.leadMinutes;
    db.notificationConfig = {
      ...curr,
      leadMinutes,
      channelsEnabled: {
        WEB: typeof rawCh.WEB === 'boolean' ? rawCh.WEB : curr.channelsEnabled.WEB,
        ZALO: typeof rawCh.ZALO === 'boolean' ? rawCh.ZALO : curr.channelsEnabled.ZALO,
        EMAIL: typeof rawCh.EMAIL === 'boolean' ? rawCh.EMAIL : curr.channelsEnabled.EMAIL,
        FACEBOOK:
          typeof rawCh.FACEBOOK === 'boolean' ? rawCh.FACEBOOK : curr.channelsEnabled.FACEBOOK,
      },
      zaloOaId: typeof b.zaloOaId === 'string' ? b.zaloOaId.trim().slice(0, 100) : curr.zaloOaId,
      zaloWebhookUrl: validatedUrls.zaloWebhookUrl ?? curr.zaloWebhookUrl,
      emailWebhookUrl: validatedUrls.emailWebhookUrl ?? curr.emailWebhookUrl,
      facebookWebhookUrl: validatedUrls.facebookWebhookUrl ?? curr.facebookWebhookUrl,
      unifiedWebhookUrl: validatedUrls.unifiedWebhookUrl ?? curr.unifiedWebhookUrl,
      messageTemplate:
        typeof b.messageTemplate === 'string' && b.messageTemplate.trim().length >= 10
          ? b.messageTemplate.trim().slice(0, 400)
          : curr.messageTemplate,
      updatedAt: nowFormatted(),
    };
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Cấu hình Nhắc lịch 10 phút (Zalo/Email/Facebook)',
      detail: `Nhắc trước ${db.notificationConfig.leadMinutes} phút.`,
    });
    await saveState(env, db);
    return json({ config: db.notificationConfig });
  }

  if (method === 'POST' && pathname === '/api/v1/notifications/dispatch-upcoming') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ forceSlotId?: string; dryRun?: boolean }>();
    const db = await loadState(env);
    const result = await dispatchUpcomingReminders(db, {
      forceSlotId: typeof b.forceSlotId === 'string' ? b.forceSlotId.trim() || undefined : undefined,
      dryRun: Boolean(b.dryRun),
      triggeredBy: 'MANUAL_TEST',
    });
    await saveState(env, db);
    return json({ ...result, reminderDispatchLogs: db.reminderDispatchLogs || [] });
  }


  if (method === 'POST' && pathname === '/api/v1/media/upload') {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'media-upload', 30, 5 * 60_000)) {
      return json({ error: 'Bạn tải tệp quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const b = await readJson<{ imageBase64?: string; fileBase64?: string; mimeType?: string; originalName?: string }>();
    const payload = b.imageBase64 || b.fileBase64 || '';
    const isNonStaff = user!.role === 'STUDENT' || user!.role === 'PARENT';
    if (isNonStaff && payload.length > 420_000) {
      return json({ error: 'Ảnh đại diện học sinh phải được nén dưới 300 KB trước khi tải lên.' }, 413);
    }
    try {
      const uploaded = await uploadMediaToR2(env, {
        dataUrlOrBase64: payload,
        mimeType: b.mimeType,
        uploadedBy: user!.email,
        originalName: b.originalName,
      });
      const db = await loadState(env);
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'MEDIA_UPLOADED',
        targetLabel: uploaded.key,
        detail: `Tải tệp ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB) lên kho ${uploaded.storage}.`,
      });
      await saveState(env, db);
      return json(uploaded, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể lưu tệp tải lên.' }, 400);
    }
  }

  if (method === 'GET' && pathname === '/api/v1/media/list') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const limit = Math.min(250, Math.max(1, Number(url.searchParams.get('limit') || 120)));
    const items = await listR2Media(env, limit);
    const totalBytes = items.reduce((acc, it) => acc + it.sizeBytes, 0);
    return json({
      storage: env.MEDIA_BUCKET ? 'R2' : 'NONE',
      items,
      totalCount: items.length,
      totalBytes,
    });
  }

  const mediaMatch = pathname.match(/^\/api\/v1\/media\/(\d{4})\/(\d{2})\/([a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp|pdf))$/);
  if (method === 'GET' && mediaMatch) {
    return serveMediaFromR2(request, env, mediaMatch[1], mediaMatch[2], mediaMatch[3], ctx);
  }
  if (method === 'DELETE' && mediaMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const deleted = await deleteR2Media(env, mediaMatch[1], mediaMatch[2], mediaMatch[3]);
    if (!deleted) return json({ error: 'Không tìm thấy tệp hoặc R2 chưa được gắn.' }, 404);
    const db = await loadState(env);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'MEDIA_DELETED',
      targetLabel: `uploads/${mediaMatch[1]}/${mediaMatch[2]}/${mediaMatch[3]}`,
      detail: 'Xóa tệp khỏi kho lưu trữ Cloudflare R2.',
    });
    await saveState(env, db);
    return json({ ok: true, deleted: true });
  }

  // BRAND GALLERY R2 ROUTES (6 Pillars A..F & 60 Articles)
  const brandMediaMatch = pathname.match(
    /^\/api\/media\/brand-gallery\/([A-Fa-f])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/,
  );
  if (method === 'GET' && brandMediaMatch) {
    return serveBrandGalleryFromR2(
      request,
      env,
      brandMediaMatch[1].toUpperCase(),
      brandMediaMatch[2],
      ctx,
    );
  }

  if (method === 'GET' && pathname === '/api/admin/media/brand-gallery') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const items = await listBrandGalleryR2Keys(env);
    return json({
      ok: true,
      storage: env.R2_MEDIA || env.MEDIA_BUCKET ? 'R2' : 'NONE',
      items,
      totalCount: items.length,
    });
  }

  if (method === 'POST' && pathname === '/api/admin/media/upload') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'brand-media-upload', 60, 5 * 60_000)) {
      return json({ error: 'Bạn tải ảnh quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const b = await readJson<{
      r2Key?: string;
      key?: string;
      imageBase64?: string;
      mimeType?: string;
      articleId?: string;
    }>();
    const r2Key = String(b.r2Key || b.key || '').trim();
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64 : '';
    const mimeType = typeof b.mimeType === 'string' ? b.mimeType : 'image/webp';
    const articleId = typeof b.articleId === 'string' ? b.articleId.trim() : '';

    if (!r2Key || !imageBase64) {
      return json({ error: 'Thiếu đường dẫn r2Key hoặc dữ liệu ảnh tải lên.' }, 400);
    }

    try {
      const uploaded = await uploadBrandGalleryImageToR2(env, {
        r2Key,
        dataUrlOrBase64: imageBase64,
        mimeType,
        uploadedBy: user!.email,
      });
      const versionedUrl = `${uploaded.url}?v=${Date.now()}`;
      const db = await loadState(env);
      let updatedArticleId: string | undefined;

      if (articleId) {
        const merged = mergeWithMaster60Articles(db.editorialArticles);
        const found = merged.find((a) => a.id === articleId);
        if (found) {
          const list = Array.isArray(db.editorialArticles) ? db.editorialArticles : [];
          const existingIdx = list.findIndex((a) => a.id === articleId);
          const nextArticle = {
            ...found,
            coverR2Key: uploaded.key,
            coverImageUrl: versionedUrl,
            updatedAt: new Date().toISOString(),
          };
          if (existingIdx >= 0) {
            list[existingIdx] = nextArticle;
          } else {
            list.push(nextArticle);
          }
          db.editorialArticles = list;
          updatedArticleId = articleId;
        }
      }

      if (env.DB) {
        const slotMatch = uploaded.key.match(
          /^public\/brand-gallery\/articles\/([A-F])\/([A-F]-(?:0[1-9]|10))-([a-z0-9][a-z0-9-]{1,130})\.webp$/i,
        );
        if (slotMatch) {
          const [, pillarCode, articleCode, articleSlug] = slotMatch;
          const nowIso = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO article_media_assets (article_code, article_slug, pillar_code, r2_key, public_url, width, height, size_bytes, has_real_photo, watermark_version, alt_text, caption, updated_at)
             VALUES (?, ?, ?, ?, ?, 1200, 675, ?, 1, 'v2-navy-bar', ?, ?, ?)
             ON CONFLICT(article_code) DO UPDATE SET
               r2_key = excluded.r2_key,
               public_url = excluded.public_url,
               size_bytes = excluded.size_bytes,
               has_real_photo = 1,
               watermark_version = 'v2-navy-bar',
               updated_at = excluded.updated_at`,
          )
            .bind(
              articleCode.toUpperCase(),
              articleSlug.toLowerCase(),
              pillarCode.toUpperCase(),
              uploaded.key,
              uploaded.url,
              uploaded.sizeBytes,
              `Ảnh minh họa cẩm nang ${articleCode.toUpperCase()} — Trung Tâm Nhân Trí Long Xuyên`,
              `Ảnh thực tế đóng dấu thương hiệu Nhân Trí (${articleCode.toUpperCase()})`,
              nowIso,
            )
            .run()
            .catch(() => undefined);
        }
      }

      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'BRAND_MEDIA_UPLOADED',
        targetLabel: uploaded.key,
        detail: `Cập nhật ảnh thương hiệu đóng logo chìm ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB) lên Cloudflare R2${updatedArticleId ? ` · gắn bài ${updatedArticleId}` : ''}.`,
      });
      await saveState(env, db);
      return json(
        {
          ok: true,
          ...uploaded,
          versionedUrl,
          updatedArticleId,
        },
        201,
      );
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể tải ảnh lên Cloudflare R2.' },
        400,
      );
    }
  }


  if (method === 'GET' && pathname === '/api/v1/history/paginated') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const entity = String(url.searchParams.get('entity') || 'attendance').toLowerCase();
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.max(5, Math.min(100, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
    const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user!.role);

    if ((entity === 'audit' || entity === 'reminders') && !isAdmin) {
      return json({ error: 'Chỉ Admin / SuperAdmin mới có quyền xem nhật ký này.' }, 403);
    }
    const db = await loadState(env);
    let rows: unknown[] = [];
    if (entity === 'audit') {
      rows = (db.auditLogs || []).filter((item) =>
        !search
          ? true
          : `${item.actorEmail} ${item.action} ${item.targetLabel || ''} ${item.detail}`
              .toLowerCase()
              .includes(search),
      );
    } else if (entity === 'reminders') {
      rows = (db.reminderDispatchLogs || []).filter((item) =>
        !search
          ? true
          : `${item.recipientName} ${item.slotLabel} ${item.channel} ${item.detail}`
              .toLowerCase()
              .includes(search),
      );
    } else {
      rows = (db.attendance || []).filter((item) =>
        !search
          ? true
          : `${item.date} ${item.studentName} ${item.centerClass} ${item.shiftLabel} ${item.status} ${item.note || ''}`
              .toLowerCase()
              .includes(search),
      );
    }
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const items = rows.slice((safePage - 1) * limit, safePage * limit);
    return json({ entity, page: safePage, limit, total, totalPages, items });
  }


  // ---- EXAM STUDIO & TEACHER AUTHORING ROUTES (100% DETERMINISTIC) ----
  const examStudioRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];

  if (method === 'GET' && pathname === '/api/exam-studio/governance') {
    return json(getExamStudioGovernancePayload());
  }

  if (method === 'GET' && pathname === '/api/exam-studio/templates') {
    const db = await loadState(env);
    const state = ensureExamStudioState(db);
    return json({ templates: state.templates });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/templates') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = upsertMoetExamTemplate(db, b);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ template: result.template, templates: result.templates }, 201);
  }

  if (method === 'GET' && pathname === '/api/exam-studio/print-templates') {
    const db = await loadState(env);
    const actor = user
      ? { id: user.id, name: user.name, email: user.email, role: user.role }
      : null;
    return json(listPrintTemplatesForActor(db, actor));
  }

  if (method === 'POST' && pathname === '/api/exam-studio/print-templates') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = upsertPrintTemplateForActor(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error, code: result.code }, result.status || 400);
    await saveState(env, db);
    return json({ template: result.template }, 201);
  }

  const printTplDelMatch = pathname.match(/^\/api\/exam-studio\/print-templates\/([^/]+)$/);
  if (method === 'DELETE' && printTplDelMatch) {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deletePrintTemplateForActor(db, decodeURIComponent(printTplDelMatch[1]), {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ ok: true, id: result.id });
  }

  if (method === 'GET' && pathname === '/api/exam-studio/agent-state') {
    const db = await loadState(env);
    const email =
      user?.email || url.searchParams.get('teacherEmail')?.trim() || 'teacher@daythemnhantri.com';
    const name = user?.name || url.searchParams.get('teacherName')?.trim() || 'Giáo viên Nhân Trí';
    const license = getOrCreateTeacherLicense(db, email, name);
    return json({ plans: DEFAULT_AI_AGENT_PLANS, license });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/ai-generate-exam') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = runDeterministicExamGeneration(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output);
  }

  if (method === 'POST' && pathname === '/api/exam-studio/agent-request-upgrade') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = updateTeacherLicensePreferences(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output);
  }

  if (method === 'GET' && pathname === '/api/exam-studio/assignments') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const state = ensureExamStudioState(db);
    return json({ assignments: state.assignments });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/assignments') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = saveExamStudioAssignment(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output, 201);
  }

  if (method === 'GET' && pathname === '/api/library') {
    const db = await loadState(env);
    return json(listExamStudioLibrary(db));
  }

  if (method === 'POST' && pathname === '/api/library/resources') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = saveExamStudioLibraryResource(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ item: result.item }, 201);
  }


  return null;
}
