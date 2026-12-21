import type { AuthUser, UserRole } from '../../src/types.ts';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  NOTEBOOK_LABEL_READ_ROLES,
  NOTEBOOK_LABEL_WRITE_ROLES,
  sanitizeCategory,
  sanitizeCutMode,
  sanitizeEducationLevel,
  sanitizeFontStyle,
  sanitizeGradesArray,
  sanitizeGridPreset,
  sanitizeLabelItems,
  sanitizeLabelText,
  sanitizeOffsetMm,
  sanitizePresetInput,
  sanitizeSettingsInput,
  sanitizeTemplateId,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from './notebookLabelCore.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

export * from './notebookLabelCore.ts';

export interface NotebookLabelRouteContext {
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

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw === 'string' && raw.trim()) return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
  return fallback;
}

function mapPresetRow(r: Record<string, unknown>): NotebookLabelPreset {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    category: sanitizeCategory(r.category),
    educationLevel: sanitizeEducationLevel(r.education_level),
    grades: sanitizeGradesArray(parseJsonSafe(r.grades_json, [6, 7, 8, 9])),
    description: String(r.description || ''),
    items: sanitizeLabelItems(parseJsonSafe(r.items_json, [])),
    isSystem: Number(r.is_system || 0) === 1,
    sortOrder: Number(r.sort_order || 100),
    updatedBy: String(r.updated_by || ''),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

function mapSettingsRow(r: Record<string, unknown> | null): NotebookLabelSettings {
  const def = buildDefaultNotebookLabelSettings();
  if (!r) return def;
  return {
    id: String(r.id || 'default'),
    schoolYear: sanitizeLabelText(r.school_year, 32) || def.schoolYear,
    defaultTemplateId: sanitizeTemplateId(r.default_template_id),
    defaultGridPreset: sanitizeGridPreset(r.default_grid_preset),
    defaultCutMode: sanitizeCutMode(r.default_cut_mode),
    defaultFontStyle: sanitizeFontStyle(r.default_font_style),
    showCenterBrand: Number(r.show_center_brand || 0) === 1,
    showStudentCode: Number(r.show_student_code || 0) === 1,
    showQrBadge: Number(r.show_qr_badge || 0) === 1,
    autoFillLastPage: r.auto_fill_last_page === undefined ? true : Number(r.auto_fill_last_page) === 1,
    offsetXMm: sanitizeOffsetMm(r.offset_x_mm, 0),
    offsetYMm: sanitizeOffsetMm(r.offset_y_mm, 0),
    customBrandLine: sanitizeLabelText(r.custom_brand_line, 120) || def.customBrandLine,
    updatedBy: String(r.updated_by || ''),
    updatedAt: String(r.updated_at || def.updatedAt),
  };
}

const SETTINGS_PRO_ALTER_STATEMENTS: string[] = [
  "ALTER TABLE notebook_label_settings ADD COLUMN default_font_style TEXT NOT NULL DEFAULT 'STANDARD_SANS'",
  'ALTER TABLE notebook_label_settings ADD COLUMN show_qr_badge INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE notebook_label_settings ADD COLUMN offset_x_mm REAL NOT NULL DEFAULT 0',
  'ALTER TABLE notebook_label_settings ADD COLUMN offset_y_mm REAL NOT NULL DEFAULT 0',
];

let notebookLabelSchemaCheckedInIsolate = false;

export async function ensureNotebookLabelSchema(env: WorkerEnv): Promise<boolean> {
  if (!env.DB) return false;
  if (notebookLabelSchemaCheckedInIsolate) return true;
  try {
    await env.DB.batch([
      env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS notebook_label_presets (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'SCHOOL_SET', education_level TEXT NOT NULL DEFAULT 'CAP_2', grades_json TEXT NOT NULL DEFAULT '[6,7,8,9]', description TEXT NOT NULL DEFAULT '', items_json TEXT NOT NULL DEFAULT '[]', is_system INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 100, updated_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
      ),
      env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS notebook_label_settings (id TEXT PRIMARY KEY, school_year TEXT NOT NULL DEFAULT '2026 - 2027', default_template_id TEXT NOT NULL DEFAULT 'CLASSIC_DOTS', default_grid_preset TEXT NOT NULL DEFAULT 'GRID_2X7', default_cut_mode TEXT NOT NULL DEFAULT 'DASHED_BOX', default_font_style TEXT NOT NULL DEFAULT 'STANDARD_SANS', show_center_brand INTEGER NOT NULL DEFAULT 0, show_student_code INTEGER NOT NULL DEFAULT 0, show_qr_badge INTEGER NOT NULL DEFAULT 0, auto_fill_last_page INTEGER NOT NULL DEFAULT 1, offset_x_mm REAL NOT NULL DEFAULT 0, offset_y_mm REAL NOT NULL DEFAULT 0, custom_brand_line TEXT NOT NULL DEFAULT 'Trung Tâm Nhân Trí · Long Xuyên', updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
      ),
    ]);
    for (const alterSql of SETTINGS_PRO_ALTER_STATEMENTS) {
      try {
        await env.DB.prepare(alterSql).run();
      } catch {
        /* Column already exists on upgraded table */
      }
    }
    notebookLabelSchemaCheckedInIsolate = true;
    return true;
  } catch {
    return false;
  }
}

export const ensureNotebookLabelTables = ensureNotebookLabelSchema;

async function seedDefaultPresetsIfEmpty(env: WorkerEnv): Promise<NotebookLabelPreset[]> {
  if (!env.DB) return buildDefaultNotebookLabelPresets();
  const res = await env.DB.prepare(
    'SELECT * FROM notebook_label_presets ORDER BY sort_order ASC, created_at ASC LIMIT 100',
  ).all<Record<string, unknown>>();
  const rows = (res.results || []).map(mapPresetRow);
  if (rows.length > 0) return rows;

  const defaults = buildDefaultNotebookLabelPresets();
  for (const p of defaults) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO notebook_label_presets (id, name, category, education_level, grades_json, description, items_json, is_system, sort_order, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        p.id,
        p.name,
        p.category,
        p.educationLevel,
        JSON.stringify(p.grades),
        p.description,
        JSON.stringify(p.items),
        p.isSystem ? 1 : 0,
        p.sortOrder,
        p.updatedBy,
        p.createdAt,
        p.updatedAt,
      )
      .run();
  }
  return defaults;
}

async function loadSettings(env: WorkerEnv): Promise<NotebookLabelSettings> {
  if (!env.DB) return buildDefaultNotebookLabelSettings();
  const row = await env.DB.prepare('SELECT * FROM notebook_label_settings WHERE id = ? LIMIT 1')
    .bind('default')
    .first<Record<string, unknown>>();
  return mapSettingsRow(row || null);
}

function generatePresetId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `nbl_${hex}`;
}

export async function handleNotebookLabelRoutes(
  context: NotebookLabelRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json } = context;
  if (!pathname.startsWith('/api/v1/notebook-labels')) return null;

  if (method === 'GET' && pathname === '/api/v1/notebook-labels/presets') {
    const denied = requireRole(NOTEBOOK_LABEL_READ_ROLES);
    if (denied) return denied;
    if (!env.DB) {
      return json({
        ok: true,
        presets: buildDefaultNotebookLabelPresets(),
        settings: buildDefaultNotebookLabelSettings(),
      });
    }
    await ensureNotebookLabelTables(env);
    const [presets, settings] = await Promise.all([
      seedDefaultPresetsIfEmpty(env),
      loadSettings(env),
    ]);
    return json({ ok: true, presets, settings });
  }

  const writeDenied = requireRole(NOTEBOOK_LABEL_WRITE_ROLES);
  if (writeDenied) return writeDenied;
  if (!env.DB) return json({ error: 'Cloudflare D1 chưa được gắn vào Worker.' }, 503);
  await ensureNotebookLabelTables(env);

  const actor = user?.email || user?.name || 'admin';

  if (method === 'POST' && pathname === '/api/v1/notebook-labels/presets/reset-system') {
    const defaults = buildDefaultNotebookLabelPresets();
    const now = new Date().toISOString();
    for (const p of defaults) {
      await env.DB.prepare(
        'INSERT INTO notebook_label_presets (id, name, category, education_level, grades_json, description, items_json, is_system, sort_order, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, education_level = excluded.education_level, grades_json = excluded.grades_json, description = excluded.description, items_json = excluded.items_json, sort_order = excluded.sort_order, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
      )
        .bind(
          p.id,
          p.name,
          p.category,
          p.educationLevel,
          JSON.stringify(p.grades),
          p.description,
          JSON.stringify(p.items),
          p.sortOrder,
          actor,
          now,
          now,
        )
        .run();
    }
    const presets = await seedDefaultPresetsIfEmpty(env);
    return json({ ok: true, presets });
  }

  if (method === 'POST' && pathname === '/api/v1/notebook-labels/presets') {
    const body = await readJson(request);
    const parsed = sanitizePresetInput(body);
    if (!parsed.name) return json({ error: 'Vui lòng nhập tên bộ môn tham chiếu.' }, 400);
    if (parsed.items.length === 0) {
      return json({ error: 'Bộ nhãn phải có ít nhất 1 dòng tập/môn.' }, 400);
    }
    const now = new Date().toISOString();
    const id = generatePresetId();
    const preset: NotebookLabelPreset = {
      id,
      ...parsed,
      isSystem: false,
      updatedBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    await env.DB.prepare(
      'INSERT INTO notebook_label_presets (id, name, category, education_level, grades_json, description, items_json, is_system, sort_order, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
    )
      .bind(
        preset.id,
        preset.name,
        preset.category,
        preset.educationLevel,
        JSON.stringify(preset.grades),
        preset.description,
        JSON.stringify(preset.items),
        preset.sortOrder,
        preset.updatedBy,
        preset.createdAt,
        preset.updatedAt,
      )
      .run();
    const presets = await seedDefaultPresetsIfEmpty(env);
    return json({ ok: true, preset, presets }, 201);
  }

  const presetMatch = pathname.match(/^\/api\/v1\/notebook-labels\/presets\/([^/]+)$/);
  if (presetMatch && method === 'PATCH') {
    const targetId = decodeURIComponent(presetMatch[1]).trim();
    const existingRow = await env.DB.prepare('SELECT * FROM notebook_label_presets WHERE id = ? LIMIT 1')
      .bind(targetId)
      .first<Record<string, unknown>>();
    if (!existingRow) return json({ error: 'Không tìm thấy bộ nhãn cần cập nhật.' }, 404);
    const existing = mapPresetRow(existingRow);
    const body = await readJson(request);
    const parsed = sanitizePresetInput(body, existing);
    if (!parsed.name) return json({ error: 'Tên bộ nhãn không được để trống.' }, 400);
    if (parsed.items.length === 0) {
      return json({ error: 'Bộ nhãn phải có ít nhất 1 dòng tập/môn.' }, 400);
    }
    const now = new Date().toISOString();
    await env.DB.prepare(
      'UPDATE notebook_label_presets SET name = ?, category = ?, education_level = ?, grades_json = ?, description = ?, items_json = ?, sort_order = ?, updated_by = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        parsed.name,
        parsed.category,
        parsed.educationLevel,
        JSON.stringify(parsed.grades),
        parsed.description,
        JSON.stringify(parsed.items),
        parsed.sortOrder,
        actor,
        now,
        targetId,
      )
      .run();
    const updated: NotebookLabelPreset = {
      ...existing,
      ...parsed,
      updatedBy: actor,
      updatedAt: now,
    };
    const presets = await seedDefaultPresetsIfEmpty(env);
    return json({ ok: true, preset: updated, presets });
  }

  if (presetMatch && method === 'DELETE') {
    const targetId = decodeURIComponent(presetMatch[1]).trim();
    const existingRow = await env.DB.prepare('SELECT * FROM notebook_label_presets WHERE id = ? LIMIT 1')
      .bind(targetId)
      .first<Record<string, unknown>>();
    if (!existingRow) return json({ error: 'Không tìm thấy bộ nhãn cần xóa.' }, 404);
    if (Number(existingRow.is_system || 0) === 1) {
      return json(
        {
          error:
            'Đây là bộ nhãn chuẩn mặc định của hệ thống. Bạn có thể chỉnh sửa trực tiếp hoặc Nhân bản thay vì xóa gốc.',
        },
        400,
      );
    }
    await env.DB.prepare('DELETE FROM notebook_label_presets WHERE id = ?').bind(targetId).run();
    const presets = await seedDefaultPresetsIfEmpty(env);
    return json({ ok: true, deletedId: targetId, presets });
  }

  if (method === 'PUT' && pathname === '/api/v1/notebook-labels/settings') {
    const current = await loadSettings(env);
    const body = await readJson(request);
    const parsed = sanitizeSettingsInput(body, current);
    const now = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO notebook_label_settings (id, school_year, default_template_id, default_grid_preset, default_cut_mode, default_font_style, show_center_brand, show_student_code, show_qr_badge, auto_fill_last_page, offset_x_mm, offset_y_mm, custom_brand_line, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET school_year = excluded.school_year, default_template_id = excluded.default_template_id, default_grid_preset = excluded.default_grid_preset, default_cut_mode = excluded.default_cut_mode, default_font_style = excluded.default_font_style, show_center_brand = excluded.show_center_brand, show_student_code = excluded.show_student_code, show_qr_badge = excluded.show_qr_badge, auto_fill_last_page = excluded.auto_fill_last_page, offset_x_mm = excluded.offset_x_mm, offset_y_mm = excluded.offset_y_mm, custom_brand_line = excluded.custom_brand_line, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
    )
      .bind(
        'default',
        parsed.schoolYear,
        parsed.defaultTemplateId,
        parsed.defaultGridPreset,
        parsed.defaultCutMode,
        parsed.defaultFontStyle,
        parsed.showCenterBrand ? 1 : 0,
        parsed.showStudentCode ? 1 : 0,
        parsed.showQrBadge ? 1 : 0,
        parsed.autoFillLastPage ? 1 : 0,
        parsed.offsetXMm,
        parsed.offsetYMm,
        parsed.customBrandLine,
        actor,
        now,
      )
      .run();
    const settings: NotebookLabelSettings = {
      id: 'default',
      ...parsed,
      updatedBy: actor,
      updatedAt: now,
    };
    return json({ ok: true, settings });
  }

  return json({ error: 'Endpoint nhãn tập A4 không tồn tại.' }, 404);
}
