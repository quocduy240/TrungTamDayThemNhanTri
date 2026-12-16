import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, UserRole } from '../src/types.ts';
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
  type SocialPersonaPreset,
  type SocialPublisherStatusPayload,
  type SocialPublishQueueItem,
  type SocialQueueStatus,
} from '../worker/lib/socialPublisherRoutes.ts';

interface LocalSocialPublisherStore {
  personas: SocialPersonaPreset[];
  posts: SocialPublishQueueItem[];
}

const STORE_FILE_PATH = path.resolve(process.cwd(), 'data', 'social-publisher-store.json');

function readStore(): LocalSocialPublisherStore {
  try {
    if (!fs.existsSync(STORE_FILE_PATH)) {
      const initial: LocalSocialPublisherStore = {
        personas: buildDefaultSocialPersonas(),
        posts: [],
      };
      writeStore(initial);
      return initial;
    }
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE_PATH, 'utf8')) as Partial<LocalSocialPublisherStore>;
    const personas =
      Array.isArray(parsed.personas) && parsed.personas.length > 0
        ? parsed.personas
        : buildDefaultSocialPersonas();
    const posts = Array.isArray(parsed.posts) ? parsed.posts : [];
    return { personas, posts };
  } catch {
    return { personas: buildDefaultSocialPersonas(), posts: [] };
  }
}

function writeStore(store: LocalSocialPublisherStore): void {
  const dir = path.dirname(STORE_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${STORE_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_FILE_PATH);
}

type AuthedRequest = express.Request & { user?: AuthUser };

export function registerSocialPublisherExpressRoutes(deps: {
  app: express.Express;
  requireAuth: (allowed?: UserRole[]) => express.RequestHandler;
}): void {
  const { app, requireAuth } = deps;

  app.get('/api/v1/social-publisher/status', requireAuth(ALLOWED_PUBLISHER_ROLES), (_req, res) => {
    const payload: SocialPublisherStatusPayload = {
      ok: true,
      fbFanpageConfigured: Boolean(
        process.env.FB_PAGE_ID?.trim() && process.env.FB_PAGE_ACCESS_TOKEN?.trim(),
      ),
      zaloOaConfigured: Boolean(process.env.ZALO_OA_ACCESS_TOKEN?.trim()),
      pageIdMasked: maskPageId(process.env.FB_PAGE_ID),
      storage: 'LOCAL_JSON',
    };
    res.json(payload);
  });

  app.get('/api/v1/social-publisher/personas', requireAuth(ALLOWED_PUBLISHER_ROLES), (_req, res) => {
    const store = readStore();
    res.json({ ok: true, personas: store.personas });
  });

  app.post('/api/v1/social-publisher/personas', requireAuth(ALLOWED_PUBLISHER_ROLES), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = sanitizeText(body.name, 100);
    if (!name) {
      res.status(400).json({ error: 'Vui lòng nhập tên hồ sơ Persona.' });
      return;
    }
    const store = readStore();
    const now = new Date().toISOString();
    const id =
      sanitizeText(body.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      `persona_${crypto.randomBytes(5).toString('hex')}`;
    const channelDefault = sanitizeChannel(body.channelDefault);
    const existingIdx = store.personas.findIndex((p) => p.id === id);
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
      createdAt: existingIdx >= 0 ? store.personas[existingIdx].createdAt : now,
      updatedAt: now,
    };
    if (existingIdx >= 0) {
      store.personas[existingIdx] = preset;
    } else {
      store.personas.push(preset);
    }
    writeStore(store);
    res.status(201).json({ ok: true, persona: preset });
  });

  app.get('/api/v1/social-publisher/posts', requireAuth(ALLOWED_PUBLISHER_ROLES), (req, res) => {
    const store = readStore();
    const nowIso = new Date().toISOString();
    let changed = false;
    for (const p of store.posts) {
      if (
        p.status === 'SCHEDULED' &&
        p.publishMode === 'ORGANIC_MANUAL' &&
        p.scheduledAt &&
        p.scheduledAt <= nowIso
      ) {
        p.status = 'READY_TO_COPY';
        p.updatedAt = nowIso;
        changed = true;
      }
    }
    if (changed) writeStore(store);

    const statusFilter = String(req.query.status || '').trim().toUpperCase();
    const channelFilter = String(req.query.channel || '').trim().toUpperCase();
    let list = [...store.posts];
    if (statusFilter) list = list.filter((p) => p.status === statusFilter);
    if (channelFilter) list = list.filter((p) => p.channel === channelFilter);
    list.sort((a, b) => {
      const rank = (s: SocialQueueStatus) =>
        s === 'READY_TO_COPY' ? 0 : s === 'SCHEDULED' ? 1 : 2;
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      return b.createdAt.localeCompare(a.createdAt);
    });
    res.json({ ok: true, posts: list.slice(0, 120) });
  });

  app.post('/api/v1/social-publisher/posts', requireAuth(ALLOWED_PUBLISHER_ROLES), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const channel = sanitizeChannel(body.channel);
    const publishMode = sanitizeMode(body.publishMode, channel);
    const postBody = sanitizeText(body.postBody, 6000);
    if (!postBody) {
      res.status(400).json({ error: 'Nội dung bài đăng không được để trống.' });
      return;
    }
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
      id: `sp_${crypto.randomBytes(6).toString('hex')}`,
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
      createdBy: req.user?.email || req.user?.name || 'admin',
      publishedAt: '',
      createdAt: now,
      updatedAt: now,
    };

    const store = readStore();
    store.posts.unshift(item);
    writeStore(store);
    res.status(201).json({ ok: true, post: item });
  });

  app.post(
    '/api/v1/social-publisher/posts/:id/publish-now',
    requireAuth(ALLOWED_PUBLISHER_ROLES),
    async (req, res) => {
      const store = readStore();
      const idx = store.posts.findIndex((p) => p.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({ error: 'Không tìm thấy bài đăng trong hàng đợi.' });
        return;
      }
      const post = store.posts[idx];
      const now = new Date().toISOString();
      const dispatch = await dispatchToExternalSocialApi(post, {
        fbPageId: process.env.FB_PAGE_ID,
        fbPageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN,
        zaloOaAccessToken: process.env.ZALO_OA_ACCESS_TOKEN,
      });
      if (!dispatch.ok) {
        store.posts[idx] = {
          ...post,
          status: 'FAILED',
          lastError: String(dispatch.error || 'Lỗi xuất bản').slice(0, 500),
          updatedAt: now,
        };
        writeStore(store);
        res.status(400).json({ ok: false, error: dispatch.error });
        return;
      }
      store.posts[idx] = {
        ...post,
        status: 'PUBLISHED',
        externalPostId: dispatch.externalPostId || '',
        externalPostUrl: dispatch.externalPostUrl || '',
        lastError: '',
        publishedAt: now,
        updatedAt: now,
      };
      writeStore(store);
      res.json({ ok: true, post: store.posts[idx] });
    },
  );

  app.patch('/api/v1/social-publisher/posts/:id', requireAuth(ALLOWED_PUBLISHER_ROLES), (req, res) => {
    const store = readStore();
    const idx = store.posts.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy bài đăng.' });
      return;
    }
    const existing = store.posts[idx];
    const body = (req.body || {}) as Record<string, unknown>;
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
    store.posts[idx] = updated;
    writeStore(store);
    res.json({ ok: true, post: updated });
  });

  app.delete('/api/v1/social-publisher/posts/:id', requireAuth(ALLOWED_PUBLISHER_ROLES), (req, res) => {
    const store = readStore();
    store.posts = store.posts.filter((p) => p.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true, deletedId: req.params.id });
  });
}
