import type { AuthUser, UserRole } from '../../src/types.ts';
import { publishRealtimeEvent } from './realtimeHub.ts';
import {
  ALLOWED_PUBLISHER_ROLES,
  buildDefaultSocialPersonas,
  dispatchToExternalSocialApi,
  maskPageId,
  normalizeScheduledAtIso,
  sanitizeChannel,
  sanitizeColorHex,
  sanitizeMode,
  sanitizeRatio,
  sanitizeSafeHttpOrRelativeUrl,
  sanitizeStatus,
  sanitizeText,
  VALID_CHANNELS,
  VALID_STATUSES,
  type SocialPersonaPreset,
  type SocialPublishChannel,
  type SocialPublisherStatusPayload,
  type SocialPublishQueueItem,
  type SocialQueueStatus,
} from './socialPublisherCore.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

export * from './socialPublisherCore.ts';

function mapPersonaRow(r: Record<string, unknown>): SocialPersonaPreset {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    channelDefault: sanitizeChannel(r.channel_default),
    authorLabel: String(r.author_label || ''),
    pronounStyle: String(r.pronoun_style || ''),
    signatureBlock: String(r.signature_block || ''),
    defaultHashtags: String(r.default_hashtags || ''),
    defaultUtmSource: String(r.default_utm_source || 'fb_fanpage'),
    accentColor: sanitizeColorHex(r.accent_color),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

function mapQueueRow(r: Record<string, unknown>): SocialPublishQueueItem {
  const channel = sanitizeChannel(r.channel);
  return {
    id: String(r.id || ''),
    sourceArticleSlug: String(r.source_article_slug || ''),
    channel,
    publishMode: sanitizeMode(r.publish_mode, channel),
    personaId: String(r.persona_id || ''),
    headline: String(r.headline || ''),
    postBody: String(r.post_body || ''),
    firstComment: String(r.first_comment || ''),
    targetUrl: String(r.target_url || ''),
    imageUrl: String(r.image_url || ''),
    imageRatio: sanitizeRatio(r.image_ratio),
    scheduledAt: String(r.scheduled_at || ''),
    status: sanitizeStatus(r.status),
    externalPostId: String(r.external_post_id || ''),
    externalPostUrl: String(r.external_post_url || ''),
    lastError: String(r.last_error || ''),
    createdBy: String(r.created_by || ''),
    publishedAt: String(r.published_at || ''),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export async function ensureSocialPublisherTables(env: WorkerEnv): Promise<boolean> {
  if (!env.DB) return false;
  try {
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS social_persona_presets (id TEXT PRIMARY KEY, name TEXT NOT NULL, channel_default TEXT NOT NULL DEFAULT \'FB_FANPAGE\', author_label TEXT NOT NULL DEFAULT \'\', pronoun_style TEXT NOT NULL DEFAULT \'\', signature_block TEXT NOT NULL DEFAULT \'\', default_hashtags TEXT NOT NULL DEFAULT \'\', default_utm_source TEXT NOT NULL DEFAULT \'fb_fanpage\', accent_color TEXT NOT NULL DEFAULT \'#1e3a8a\', created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))',
    ).run();
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS social_publish_queue (id TEXT PRIMARY KEY, source_article_slug TEXT NOT NULL DEFAULT \'\', channel TEXT NOT NULL DEFAULT \'FB_FANPAGE\', publish_mode TEXT NOT NULL DEFAULT \'ORGANIC_MANUAL\', persona_id TEXT NOT NULL DEFAULT \'\', headline TEXT NOT NULL DEFAULT \'\', post_body TEXT NOT NULL DEFAULT \'\', first_comment TEXT NOT NULL DEFAULT \'\', target_url TEXT NOT NULL DEFAULT \'\', image_url TEXT NOT NULL DEFAULT \'\', image_ratio TEXT NOT NULL DEFAULT \'1:1\', scheduled_at TEXT NOT NULL DEFAULT \'\', status TEXT NOT NULL DEFAULT \'DRAFT\', external_post_id TEXT NOT NULL DEFAULT \'\', external_post_url TEXT NOT NULL DEFAULT \'\', last_error TEXT NOT NULL DEFAULT \'\', created_by TEXT NOT NULL DEFAULT \'\', published_at TEXT NOT NULL DEFAULT \'\', created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))',
    ).run();
    return true;
  } catch {
    return false;
  }
}

export async function processScheduledSocialPosts(env: WorkerEnv): Promise<{
  processed: number;
  published: number;
  readyToCopy: number;
  failed: number;
}> {
  if (!env.DB) return { processed: 0, published: 0, readyToCopy: 0, failed: 0 };
  await ensureSocialPublisherTables(env);
  const nowIso = new Date().toISOString();
  const res = await env.DB.prepare(
    'SELECT * FROM social_publish_queue WHERE status = ? AND scheduled_at != ? AND scheduled_at <= ? ORDER BY scheduled_at ASC LIMIT 5',
  )
    .bind('SCHEDULED', '', nowIso)
    .all<Record<string, unknown>>();
  const dueRows = (res.results || []).map(mapQueueRow);
  let published = 0;
  let readyToCopy = 0;
  let failed = 0;

  for (const post of dueRows) {
    const updatedAt = new Date().toISOString();
    if (post.publishMode === 'ORGANIC_MANUAL') {
      await env.DB.prepare(
        'UPDATE social_publish_queue SET status = ?, updated_at = ? WHERE id = ?',
      )
        .bind('READY_TO_COPY', updatedAt, post.id)
        .run();
      readyToCopy += 1;
      publishRealtimeEvent(env, {
        channel: 'notifications',
        type: 'SOCIAL_POST_DUE',
        title: `Đến giờ đăng hữu cơ (${post.channel}): ${post.headline || 'Bài đăng Nhân Trí'}`,
        detail: 'Mở Studio Đăng MXH để Copy 1 chạm & dán bài.',
      });
      continue;
    }

    const dispatch = await dispatchToExternalSocialApi(post, {
      fbPageId: env.FB_PAGE_ID,
      fbPageAccessToken: env.FB_PAGE_ACCESS_TOKEN,
      zaloOaAccessToken: env.ZALO_OA_ACCESS_TOKEN,
    });
    if (dispatch.ok) {
      await env.DB.prepare(
        'UPDATE social_publish_queue SET status = ?, external_post_id = ?, external_post_url = ?, last_error = ?, published_at = ?, updated_at = ? WHERE id = ?',
      )
        .bind(
          'PUBLISHED',
          dispatch.externalPostId || '',
          dispatch.externalPostUrl || '',
          '',
          updatedAt,
          updatedAt,
          post.id,
        )
        .run();
      published += 1;
    } else {
      await env.DB.prepare(
        'UPDATE social_publish_queue SET status = ?, last_error = ?, updated_at = ? WHERE id = ?',
      )
        .bind('FAILED', String(dispatch.error || 'Xuất bản thất bại').slice(0, 500), updatedAt, post.id)
        .run();
      failed += 1;
    }
  }
  return { processed: dueRows.length, published, readyToCopy, failed };
}

export interface SocialPublisherRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  ctx?: WorkerExecutionContext;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: (request: Request) => Promise<Record<string, unknown>>;
  json: (data: unknown, status?: number) => Response;
}

export async function handleSocialPublisherRoutes(
  context: SocialPublisherRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json } = context;
  if (!pathname.startsWith('/api/v1/social-publisher')) return null;

  const denied = requireRole(ALLOWED_PUBLISHER_ROLES);
  if (denied) return denied;

  if (method === 'GET' && pathname === '/api/v1/social-publisher/status') {
    const payload: SocialPublisherStatusPayload = {
      ok: true,
      fbFanpageConfigured: Boolean(env.FB_PAGE_ID?.trim() && env.FB_PAGE_ACCESS_TOKEN?.trim()),
      zaloOaConfigured: Boolean(env.ZALO_OA_ACCESS_TOKEN?.trim()),
      pageIdMasked: maskPageId(env.FB_PAGE_ID),
      storage: env.DB ? 'D1_SQL' : 'LOCAL_JSON',
    };
    return json(payload);
  }

  if (!env.DB) return json({ error: 'Cloudflare D1 chưa được gắn vào Worker.' }, 503);
  await ensureSocialPublisherTables(env);

  if (method === 'GET' && pathname === '/api/v1/social-publisher/personas') {
    const res = await env.DB.prepare(
      'SELECT * FROM social_persona_presets ORDER BY created_at ASC LIMIT 50',
    ).all<Record<string, unknown>>();
    let personas = (res.results || []).map(mapPersonaRow);
    if (personas.length === 0) {
      personas = buildDefaultSocialPersonas();
      for (const p of personas) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO social_persona_presets (id, name, channel_default, author_label, pronoun_style, signature_block, default_hashtags, default_utm_source, accent_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
          .bind(
            p.id, p.name, p.channelDefault, p.authorLabel, p.pronounStyle,
            p.signatureBlock, p.defaultHashtags, p.defaultUtmSource, p.accentColor,
            p.createdAt, p.updatedAt,
          )
          .run();
      }
    }
    return json({ ok: true, personas });
  }

  if (method === 'POST' && pathname === '/api/v1/social-publisher/personas') {
    const body = await readJson(request);
    const name = sanitizeText(body.name, 100);
    if (!name) return json({ error: 'Vui lòng nhập tên hồ sơ Persona.' }, 400);
    const now = new Date().toISOString();
    const id =
      sanitizeText(body.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      `persona_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
    const channelDefault = sanitizeChannel(body.channelDefault);
    const preset: SocialPersonaPreset = {
      id,
      name,
      channelDefault,
      authorLabel: sanitizeText(body.authorLabel, 120) || name,
      pronounStyle: sanitizeText(body.pronounStyle, 80) || 'Trung tâm / Quý phụ huynh',
      signatureBlock: sanitizeText(body.signatureBlock, 600),
      defaultHashtags: sanitizeText(body.defaultHashtags, 240),
      defaultUtmSource:
        sanitizeText(body.defaultUtmSource, 48).replace(/[^a-zA-Z0-9_-]/g, '') ||
        channelDefault.toLowerCase(),
      accentColor: sanitizeColorHex(body.accentColor),
      createdAt: now,
      updatedAt: now,
    };
    await env.DB.prepare(
      'INSERT INTO social_persona_presets (id, name, channel_default, author_label, pronoun_style, signature_block, default_hashtags, default_utm_source, accent_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, channel_default = excluded.channel_default, author_label = excluded.author_label, pronoun_style = excluded.pronoun_style, signature_block = excluded.signature_block, default_hashtags = excluded.default_hashtags, default_utm_source = excluded.default_utm_source, accent_color = excluded.accent_color, updated_at = excluded.updated_at',
    )
      .bind(
        preset.id, preset.name, preset.channelDefault, preset.authorLabel, preset.pronounStyle,
        preset.signatureBlock, preset.defaultHashtags, preset.defaultUtmSource, preset.accentColor,
        preset.createdAt, preset.updatedAt,
      )
      .run();
    return json({ ok: true, persona: preset }, 201);
  }

  if (method === 'GET' && pathname === '/api/v1/social-publisher/posts') {
    const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
    const channelFilter = String(url.searchParams.get('channel') || '').trim().toUpperCase();
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (statusFilter && VALID_STATUSES.has(statusFilter as SocialQueueStatus)) {
      clauses.push('status = ?');
      params.push(statusFilter);
    }
    if (channelFilter && VALID_CHANNELS.has(channelFilter as SocialPublishChannel)) {
      clauses.push('channel = ?');
      params.push(channelFilter);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT * FROM social_publish_queue ${whereSql} ORDER BY CASE WHEN status = 'READY_TO_COPY' THEN 0 WHEN status = 'SCHEDULED' THEN 1 ELSE 2 END, created_at DESC LIMIT 120`;
    const res = await env.DB.prepare(sql).bind(...params).all<Record<string, unknown>>();
    return json({ ok: true, posts: (res.results || []).map(mapQueueRow) });
  }

  if (method === 'POST' && pathname === '/api/v1/social-publisher/posts') {
    const body = await readJson(request);
    const channel = sanitizeChannel(body.channel);
    const publishMode = sanitizeMode(body.publishMode, channel);
    const postBody = sanitizeText(body.postBody, 6000);
    if (!postBody) return json({ error: 'Nội dung bài đăng không được để trống.' }, 400);
    const now = new Date().toISOString();
    const scheduledAt = normalizeScheduledAtIso(body.scheduledAt);
    const requestedStatus = sanitizeStatus(body.status);
    const finalStatus: SocialQueueStatus =
      requestedStatus === 'SCHEDULED' && scheduledAt
        ? 'SCHEDULED'
        : requestedStatus === 'READY_TO_COPY'
          ? 'READY_TO_COPY'
          : 'DRAFT';
    const item: SocialPublishQueueItem = {
      id: `sp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      sourceArticleSlug: sanitizeText(body.sourceArticleSlug, 140),
      channel,
      publishMode,
      personaId: sanitizeText(body.personaId, 64),
      headline: sanitizeText(body.headline, 240),
      postBody,
      firstComment: sanitizeText(body.firstComment, 2000),
      targetUrl: sanitizeSafeHttpOrRelativeUrl(body.targetUrl, 600),
      imageUrl: sanitizeSafeHttpOrRelativeUrl(body.imageUrl, 600),
      imageRatio: sanitizeRatio(body.imageRatio),
      scheduledAt,
      status: finalStatus,
      externalPostId: '',
      externalPostUrl: '',
      lastError: '',
      createdBy: user?.email || user?.name || 'admin',
      publishedAt: '',
      createdAt: now,
      updatedAt: now,
    };
    await env.DB.prepare(
      'INSERT INTO social_publish_queue (id, source_article_slug, channel, publish_mode, persona_id, headline, post_body, first_comment, target_url, image_url, image_ratio, scheduled_at, status, external_post_id, external_post_url, last_error, created_by, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        item.id, item.sourceArticleSlug, item.channel, item.publishMode, item.personaId,
        item.headline, item.postBody, item.firstComment, item.targetUrl, item.imageUrl,
        item.imageRatio, item.scheduledAt, item.status, item.externalPostId,
        item.externalPostUrl, item.lastError, item.createdBy, item.publishedAt,
        item.createdAt, item.updatedAt,
      )
      .run();
    return json({ ok: true, post: item }, 201);
  }

  const publishNowMatch = pathname.match(/^\/api\/v1\/social-publisher\/posts\/([^/]+)\/publish-now$/);
  if (method === 'POST' && publishNowMatch) {
    const postId = decodeURIComponent(publishNowMatch[1]).trim();
    const row = await env.DB.prepare('SELECT * FROM social_publish_queue WHERE id = ? LIMIT 1')
      .bind(postId)
      .first<Record<string, unknown>>();
    if (!row) return json({ error: 'Không tìm thấy bài đăng trong hàng đợi.' }, 404);
    const post = mapQueueRow(row);
    const now = new Date().toISOString();
    const dispatch = await dispatchToExternalSocialApi(post, {
      fbPageId: env.FB_PAGE_ID,
      fbPageAccessToken: env.FB_PAGE_ACCESS_TOKEN,
      zaloOaAccessToken: env.ZALO_OA_ACCESS_TOKEN,
    });
    if (!dispatch.ok) {
      await env.DB.prepare(
        'UPDATE social_publish_queue SET status = ?, last_error = ?, updated_at = ? WHERE id = ?',
      )
        .bind('FAILED', String(dispatch.error || 'Lỗi xuất bản').slice(0, 500), now, post.id)
        .run();
      return json({ ok: false, error: dispatch.error }, 400);
    }
    await env.DB.prepare(
      'UPDATE social_publish_queue SET status = ?, external_post_id = ?, external_post_url = ?, last_error = ?, published_at = ?, updated_at = ? WHERE id = ?',
    )
      .bind('PUBLISHED', dispatch.externalPostId || '', dispatch.externalPostUrl || '', '', now, now, post.id)
      .run();
    return json({
      ok: true,
      post: {
        ...post,
        status: 'PUBLISHED',
        externalPostId: dispatch.externalPostId || '',
        externalPostUrl: dispatch.externalPostUrl || '',
        lastError: '',
        publishedAt: now,
        updatedAt: now,
      },
    });
  }

  const postIdMatch = pathname.match(/^\/api\/v1\/social-publisher\/posts\/([^/]+)$/);
  if (postIdMatch && method === 'PATCH') {
    const postId = decodeURIComponent(postIdMatch[1]).trim();
    const row = await env.DB.prepare('SELECT * FROM social_publish_queue WHERE id = ? LIMIT 1')
      .bind(postId)
      .first<Record<string, unknown>>();
    if (!row) return json({ error: 'Không tìm thấy bài đăng.' }, 404);
    const existing = mapQueueRow(row);
    const body = await readJson(request);
    const now = new Date().toISOString();
    const markOrganicPublished = body.action === 'MARK_PUBLISHED_ORGANIC';
    const nextChannel = body.channel !== undefined ? sanitizeChannel(body.channel) : existing.channel;
    const nextMode =
      body.publishMode !== undefined ? sanitizeMode(body.publishMode, nextChannel) : existing.publishMode;
    const nextScheduledAt =
      body.scheduledAt !== undefined ? normalizeScheduledAtIso(body.scheduledAt) : existing.scheduledAt;
    const nextStatus: SocialQueueStatus = markOrganicPublished
      ? 'PUBLISHED'
      : body.status !== undefined
        ? sanitizeStatus(body.status)
        : existing.status;

    const updated: SocialPublishQueueItem = {
      ...existing,
      channel: nextChannel,
      publishMode: nextMode,
      headline: body.headline !== undefined ? sanitizeText(body.headline, 240) : existing.headline,
      postBody: body.postBody !== undefined ? sanitizeText(body.postBody, 6000) : existing.postBody,
      firstComment:
        body.firstComment !== undefined ? sanitizeText(body.firstComment, 2000) : existing.firstComment,
      targetUrl:
        body.targetUrl !== undefined
          ? sanitizeSafeHttpOrRelativeUrl(body.targetUrl, 600)
          : existing.targetUrl,
      imageUrl:
        body.imageUrl !== undefined
          ? sanitizeSafeHttpOrRelativeUrl(body.imageUrl, 600)
          : existing.imageUrl,
      imageRatio: body.imageRatio !== undefined ? sanitizeRatio(body.imageRatio) : existing.imageRatio,
      scheduledAt: nextScheduledAt,
      status: nextStatus,
      lastError: markOrganicPublished ? '' : existing.lastError,
      publishedAt: markOrganicPublished ? now : existing.publishedAt,
      updatedAt: now,
    };
    await env.DB.prepare(
      'UPDATE social_publish_queue SET channel = ?, publish_mode = ?, headline = ?, post_body = ?, first_comment = ?, target_url = ?, image_url = ?, image_ratio = ?, scheduled_at = ?, status = ?, last_error = ?, published_at = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        updated.channel, updated.publishMode, updated.headline, updated.postBody,
        updated.firstComment, updated.targetUrl, updated.imageUrl, updated.imageRatio,
        updated.scheduledAt, updated.status, updated.lastError, updated.publishedAt,
        updated.updatedAt, updated.id,
      )
      .run();
    return json({ ok: true, post: updated });
  }

  if (postIdMatch && method === 'DELETE') {
    const postId = decodeURIComponent(postIdMatch[1]).trim();
    await env.DB.prepare('DELETE FROM social_publish_queue WHERE id = ?').bind(postId).run();
    return json({ ok: true, deletedId: postId });
  }

  return json({ error: 'Endpoint Social Publisher không tồn tại.' }, 404);
}
