import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, UserRole } from '../src/types.ts';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  NOTEBOOK_LABEL_READ_ROLES,
  NOTEBOOK_LABEL_WRITE_ROLES,
  sanitizePresetInput,
  sanitizeSettingsInput,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from '../worker/lib/notebookLabelCore.ts';

interface LocalNotebookLabelStore {
  presets: NotebookLabelPreset[];
  settings: NotebookLabelSettings;
}

const STORE_FILE_PATH = path.resolve(process.cwd(), 'data', 'notebook-labels-store.json');

function sortPresets(list: NotebookLabelPreset[]): NotebookLabelPreset[] {
  return [...list].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function readStore(): LocalNotebookLabelStore {
  try {
    if (!fs.existsSync(STORE_FILE_PATH)) {
      const initial: LocalNotebookLabelStore = {
        presets: buildDefaultNotebookLabelPresets(),
        settings: buildDefaultNotebookLabelSettings(),
      };
      writeStore(initial);
      return initial;
    }
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE_PATH, 'utf8')) as Partial<LocalNotebookLabelStore>;
    const presets =
      Array.isArray(parsed.presets) && parsed.presets.length > 0
        ? sortPresets(parsed.presets)
        : buildDefaultNotebookLabelPresets();
    const defaults = buildDefaultNotebookLabelSettings();
    const settings: NotebookLabelSettings = parsed.settings
      ? {
          ...defaults,
          ...sanitizeSettingsInput(parsed.settings as unknown as Record<string, unknown>, defaults),
          updatedBy: parsed.settings.updatedBy || defaults.updatedBy,
          updatedAt: parsed.settings.updatedAt || defaults.updatedAt,
        }
      : defaults;
    return { presets, settings };
  } catch {
    return {
      presets: buildDefaultNotebookLabelPresets(),
      settings: buildDefaultNotebookLabelSettings(),
    };
  }
}

function writeStore(store: LocalNotebookLabelStore): void {
  const dir = path.dirname(STORE_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${STORE_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...store, presets: sortPresets(store.presets) }, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_FILE_PATH);
}

type AuthedRequest = express.Request & { user?: AuthUser };

export function registerNotebookLabelExpressRoutes(deps: {
  app: express.Express;
  requireAuth: (allowed?: UserRole[]) => express.RequestHandler;
}): void {
  const { app, requireAuth } = deps;

  app.get('/api/v1/notebook-labels/presets', requireAuth(NOTEBOOK_LABEL_READ_ROLES), (_req, res) => {
    const store = readStore();
    res.json({ ok: true, presets: store.presets, settings: store.settings });
  });

  app.post(
    '/api/v1/notebook-labels/presets/reset-system',
    requireAuth(NOTEBOOK_LABEL_WRITE_ROLES),
    (req: AuthedRequest, res) => {
      const store = readStore();
      const actor = req.user?.email || req.user?.name || 'admin';
      const now = new Date().toISOString();
      const defaults = buildDefaultNotebookLabelPresets().map((p) => ({
        ...p,
        updatedBy: actor,
        updatedAt: now,
      }));
      const defaultIds = new Set(defaults.map((d) => d.id));
      const customPresets = store.presets.filter((p) => !defaultIds.has(p.id));
      store.presets = sortPresets([...defaults, ...customPresets]);
      writeStore(store);
      res.json({ ok: true, presets: store.presets });
    },
  );

  app.post(
    '/api/v1/notebook-labels/presets',
    requireAuth(NOTEBOOK_LABEL_WRITE_ROLES),
    (req: AuthedRequest, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const parsed = sanitizePresetInput(body);
      if (!parsed.name) {
        res.status(400).json({ error: 'Vui lòng nhập tên bộ môn tham chiếu.' });
        return;
      }
      if (parsed.items.length === 0) {
        res.status(400).json({ error: 'Bộ nhãn phải có ít nhất 1 dòng tập/môn.' });
        return;
      }
      const now = new Date().toISOString();
      const preset: NotebookLabelPreset = {
        id: `nbl_${crypto.randomBytes(6).toString('hex')}`,
        ...parsed,
        isSystem: false,
        updatedBy: req.user?.email || req.user?.name || 'admin',
        createdAt: now,
        updatedAt: now,
      };
      const store = readStore();
      store.presets = sortPresets([...store.presets, preset]);
      writeStore(store);
      res.status(201).json({ ok: true, preset, presets: store.presets });
    },
  );

  app.patch(
    '/api/v1/notebook-labels/presets/:id',
    requireAuth(NOTEBOOK_LABEL_WRITE_ROLES),
    (req: AuthedRequest, res) => {
      const store = readStore();
      const idx = store.presets.findIndex((p) => p.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({ error: 'Không tìm thấy bộ nhãn cần cập nhật.' });
        return;
      }
      const existing = store.presets[idx];
      const body = (req.body || {}) as Record<string, unknown>;
      const parsed = sanitizePresetInput(body, existing);
      if (!parsed.name) {
        res.status(400).json({ error: 'Tên bộ nhãn không được để trống.' });
        return;
      }
      if (parsed.items.length === 0) {
        res.status(400).json({ error: 'Bộ nhãn phải có ít nhất 1 dòng tập/môn.' });
        return;
      }
      const updated: NotebookLabelPreset = {
        ...existing,
        ...parsed,
        updatedBy: req.user?.email || req.user?.name || 'admin',
        updatedAt: new Date().toISOString(),
      };
      store.presets[idx] = updated;
      store.presets = sortPresets(store.presets);
      writeStore(store);
      res.json({ ok: true, preset: updated, presets: store.presets });
    },
  );

  app.delete(
    '/api/v1/notebook-labels/presets/:id',
    requireAuth(NOTEBOOK_LABEL_WRITE_ROLES),
    (req, res) => {
      const store = readStore();
      const existing = store.presets.find((p) => p.id === req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy bộ nhãn cần xóa.' });
        return;
      }
      if (existing.isSystem) {
        res.status(400).json({
          error:
            'Đây là bộ nhãn chuẩn mặc định của hệ thống. Bạn có thể chỉnh sửa trực tiếp hoặc Nhân bản thay vì xóa gốc.',
        });
        return;
      }
      store.presets = store.presets.filter((p) => p.id !== req.params.id);
      writeStore(store);
      res.json({ ok: true, deletedId: req.params.id, presets: store.presets });
    },
  );

  app.put(
    '/api/v1/notebook-labels/settings',
    requireAuth(NOTEBOOK_LABEL_WRITE_ROLES),
    (req: AuthedRequest, res) => {
      const store = readStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const parsed = sanitizeSettingsInput(body, store.settings);
      store.settings = {
        id: 'default',
        ...parsed,
        updatedBy: req.user?.email || req.user?.name || 'admin',
        updatedAt: new Date().toISOString(),
      };
      writeStore(store);
      res.json({ ok: true, settings: store.settings });
    },
  );
}
