import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DatabaseState, MediaUploadResult } from '../src/types.ts';
import {
  BRAND_PILLAR_GALLERY,
  BRAND_R2_KEY_REGEX,
  type BrandPillarSet,
} from '../src/lib/brandGalleryConfig.ts';
import {
  ALL_SHIFT_KEYS,
  resolveCampusFromRoom,
  sanitizeCampuses,
  sanitizeTeachableGrades,
} from '../src/lib/timetableEngine.ts';
import { buildDeterministicQrToken } from '../src/lib/smartCodeAndQr.ts';
import { ensureSystemPrintTemplates, normalizeLookupKey } from '../src/lib/workspaceIntegrity.ts';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  DEFAULT_PROMO_BANNERS,
  ensureDefaultReusableBlocks,
} from '../src/lib/contentStudioEngine.ts';
import { sanitizeLevelVisibility } from '../src/lib/gradeLevelConfig.ts';
import { sanitizeSubjectCatalog } from '../src/lib/subjectCatalog.ts';
import { ensureDomainCollections } from '../src/lib/domainMutations.ts';
import { DEFAULT_AUTH_POLICY } from '../src/lib/identityPolicy.ts';
import {
  isLegacyDefaultContact,
  OFFICIAL_ZALO_URL,
  upgradeLegacyContactText,
} from '../src/lib/brandWatermark.ts';
import { mergeCenterClassCatalog } from '../src/lib/schoolTimetableUtils.ts';
import { reconcileReviewGroupsFromState } from '../src/lib/reviewGroupsEngine.ts';
import { ensureMasterCatalogDefaults } from '../src/lib/dynamicTokensEngine.ts';
import { INITIAL_DB } from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'nhantri-db.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const BRAND_GALLERY_DIR = path.resolve(DATA_DIR, 'brand-gallery');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public');

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_MEDIA_EXT: Record<string, { ext: 'jpg' | 'png' | 'webp' | 'pdf'; mime: string; maxBytes: number }> = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'image/jpg': { ext: 'jpg', mime: 'image/jpeg', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'image/png': { ext: 'png', mime: 'image/png', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'image/webp': { ext: 'webp', mime: 'image/webp', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'application/pdf': { ext: 'pdf', mime: 'application/pdf', maxBytes: MAX_PDF_UPLOAD_BYTES },
};

export class StateConflictError extends Error {
  statusCode = 409;
  currentVersion: number;

  constructor(currentVersion: number, message?: string) {
    super(
      message ||
        `Dữ liệu hệ thống đã được cập nhật ở phiên bản v${currentVersion}. Vui lòng tải lại dữ liệu mới nhất trước khi lưu để tránh ghi đè.`,
    );
    this.name = 'StateConflictError';
    this.currentVersion = currentVersion;
  }
}

let memoryDb: DatabaseState | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeDbState(parsed: DatabaseState): DatabaseState {
  parsed.productionMode = true;
  parsed.productionActivatedAt = parsed.productionActivatedAt || new Date().toISOString();
  parsed.authPolicy = {
    ...DEFAULT_AUTH_POLICY,
    ...(parsed.authPolicy || {}),
    allowDemoPreview: false,
  };
  if (!Array.isArray(parsed.rooms)) {
    parsed.rooms = structuredClone(INITIAL_DB.rooms);
  }
  if (!Array.isArray(parsed.teacherLeaves)) {
    parsed.teacherLeaves = [];
  }
  if (!Array.isArray(parsed.families)) {
    parsed.families = [];
  }
  if (!Array.isArray(parsed.socialChannels)) {
    parsed.socialChannels = structuredClone(INITIAL_DB.socialChannels);
  }
  if (!Array.isArray(parsed.socialPosts)) {
    parsed.socialPosts = [];
  }
  if (!parsed.notificationConfig) {
    parsed.notificationConfig = structuredClone(INITIAL_DB.notificationConfig);
  }
  if (!Array.isArray(parsed.notificationPrefs)) {
    parsed.notificationPrefs = [];
  }
  if (!Array.isArray(parsed.classCheckins)) {
    parsed.classCheckins = [];
  }
  if (!Array.isArray(parsed.reminderDispatchLogs)) {
    parsed.reminderDispatchLogs = [];
  }
  parsed.printTemplates = ensureSystemPrintTemplates(parsed.printTemplates);
  if (!parsed.timetableUpdatedAt) {
    parsed.timetableUpdatedAt = new Date().toISOString();
  }
  if (typeof parsed.timetableVersion !== 'number' || !Number.isFinite(parsed.timetableVersion)) {
    parsed.timetableVersion = 1;
  }
  if (typeof parsed.stateVersion !== 'number' || !Number.isFinite(parsed.stateVersion) || parsed.stateVersion < 1) {
    parsed.stateVersion = 1;
  }
  if (!Array.isArray(parsed.timetableChanges)) {
    parsed.timetableChanges = [];
  }
  if (!Array.isArray(parsed.archivedStudents)) {
    parsed.archivedStudents = [];
  }
  if (!Array.isArray(parsed.archivedTeachers)) {
    parsed.archivedTeachers = [];
  }
  if (typeof parsed.editorialArticles === 'undefined' || !Array.isArray(parsed.editorialArticles)) {
    parsed.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
  }
  parsed.reusableBlocks = ensureDefaultReusableBlocks(parsed.reusableBlocks);
  if (typeof parsed.promoBanners === 'undefined' || !Array.isArray(parsed.promoBanners)) {
    parsed.promoBanners = structuredClone(DEFAULT_PROMO_BANNERS);
  }
  if (!Array.isArray(parsed.timetableSpecialBlocks)) {
    parsed.timetableSpecialBlocks = [];
  }
  parsed.levelVisibility = sanitizeLevelVisibility(parsed.levelVisibility);
  // Upgrade persisted Cấp 1 course copy if it still only lists Grades 3-5
  if (Array.isArray(parsed.courses)) {
    parsed.courses = parsed.courses.map((c) => {
      if (c.level === 'CAP_1' && !c.grades.includes('Lớp 1')) {
        const seedCap1 = INITIAL_DB.courses.find((sc) => sc.level === 'CAP_1');
        return {
          ...c,
          title: c.title.includes('Khối 3, 4, 5')
            ? c.title.replace('Khối 3, 4, 5', 'Khối 1, 2, 3, 4, 5')
            : c.title,
          titleEn: c.titleEn.includes('3, 4, 5')
            ? c.titleEn.replace('3, 4, 5', '1–5')
            : c.titleEn,
          grades: seedCap1?.grades || 'Lớp 1 · Lớp 2 · Lớp 3 · Lớp 4 · Lớp 5',
        };
      }
      return c;
    });
  }
  if (!Array.isArray(parsed.exams)) {
    parsed.exams = [];
  }
  ensureMasterCatalogDefaults(parsed);
  parsed.teachers = (parsed.teachers || []).map((t) => {
    const teacherGroup =
      t.teacherGroup || (t.subjects.some((s) => s.toLowerCase().includes('trả bài')) ? 'TUTOR_REVIEW' : 'SUBJECT');
    const multiSubjectSupport =
      typeof t.multiSubjectSupport === 'boolean'
        ? t.multiSubjectSupport
        : teacherGroup === 'TUTOR_REVIEW' ||
          (t.subjects || []).some((s) => s.toLowerCase().includes('nhiều môn'));
    return {
      ...t,
      teacherGroup,
      teachableGrades: sanitizeTeachableGrades(t.teachableGrades),
      campuses: sanitizeCampuses(t.campuses),
      multiSubjectSupport,
      availability: Array.isArray(t.availability) && t.availability.length > 0 ? t.availability : [...ALL_SHIFT_KEYS],
      scheduleAlertEnabled: typeof t.scheduleAlertEnabled === 'boolean' ? t.scheduleAlertEnabled : true,
      scheduleAlertSound: typeof t.scheduleAlertSound === 'boolean' ? t.scheduleAlertSound : true,
    };
  });
  const roomById = new Map(parsed.rooms.map((r) => [r.id, r]));
  const roomByName = new Map(parsed.rooms.map((r) => [normalizeLookupKey(r.name), r]));
  parsed.timetable = (parsed.timetable || []).map((sl) => {
    const matchedRoom = (sl.roomId && roomById.get(sl.roomId)) || roomByName.get(normalizeLookupKey(sl.room));
    return {
      ...sl,
      campus: sl.campus || resolveCampusFromRoom(matchedRoom, sl.room),
      groupLabel: sl.groupLabel ? sl.groupLabel.trim() : undefined,
    };
  });
  parsed.subjectCatalog = sanitizeSubjectCatalog(parsed.subjectCatalog, [
    ...(parsed.teachers || []).flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
    ...(parsed.timetable || []).filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
  ]);
  const teacherByKey = new Map<string, string>();
  parsed.teachers.forEach((t) => {
    teacherByKey.set(normalizeLookupKey(t.name), t.id);
    teacherByKey.set(normalizeLookupKey(t.shortName), t.id);
  });
  const roomByKey = new Map<string, string>();
  parsed.rooms.forEach((r) => {
    roomByKey.set(normalizeLookupKey(r.name), r.id);
    roomByKey.set(normalizeLookupKey(r.code), r.id);
  });
  parsed.students = (parsed.students || []).map((st) => ({
    ...st,
    qrToken: st.qrToken || buildDeterministicQrToken(st.id, st.code),
    homeroomTeacherId: st.homeroomTeacherId || teacherByKey.get(normalizeLookupKey(st.homeroomTeacher)),
    roomId: st.roomId || roomByKey.get(normalizeLookupKey(st.room)),
  }));
  parsed.centerClasses = mergeCenterClassCatalog(
    parsed.centerClasses,
    parsed.students,
    parsed.timetable,
  );
  parsed.reviewGroups = reconcileReviewGroupsFromState(
    parsed.reviewGroups,
    parsed.timetable,
    parsed.students,
    parsed.centerClasses,
  );
  // Migrate legacy contact numbers (0947 376 444 / 0987 405 186 / 0918 656 265) to Cô Mẫn 0383 884 575
  // while leaving any custom contact configured by Admin completely untouched.
  if (parsed.siteConfigOverrides) {
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.hotlineZalo)) {
      parsed.siteConfigOverrides.hotlineZalo = upgradeLegacyContactText(parsed.siteConfigOverrides.hotlineZalo);
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.zaloUrl)) {
      parsed.siteConfigOverrides.zaloUrl = OFFICIAL_ZALO_URL;
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.momoPhone)) {
      parsed.siteConfigOverrides.momoPhone = upgradeLegacyContactText(parsed.siteConfigOverrides.momoPhone);
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.announcementBanner)) {
      parsed.siteConfigOverrides.announcementBanner = upgradeLegacyContactText(
        parsed.siteConfigOverrides.announcementBanner,
      );
    }
  }
  if (Array.isArray(parsed.socialChannels)) {
    parsed.socialChannels = parsed.socialChannels.map((ch) => ({
      ...ch,
      handle: isLegacyDefaultContact(ch.handle) ? upgradeLegacyContactText(ch.handle) : ch.handle,
      url: isLegacyDefaultContact(ch.url) ? OFFICIAL_ZALO_URL : ch.url,
    }));
  }
  if (Array.isArray(parsed.socialPosts)) {
    parsed.socialPosts = parsed.socialPosts.map((p) => ({
      ...p,
      sourceUrl: isLegacyDefaultContact(p.sourceUrl) ? OFFICIAL_ZALO_URL : p.sourceUrl,
      excerpt: isLegacyDefaultContact(p.excerpt) ? upgradeLegacyContactText(p.excerpt) : p.excerpt,
    }));
  }
  if (Array.isArray(parsed.courses)) {
    parsed.courses = parsed.courses.map((c) => ({
      ...c,
      highlights: (c.highlights || []).map((h) =>
        isLegacyDefaultContact(h) ? upgradeLegacyContactText(h) : h,
      ),
    }));
  }
  if (Array.isArray(parsed.promoBanners)) {
    parsed.promoBanners = parsed.promoBanners.map((b) => ({
      ...b,
      headline: isLegacyDefaultContact(b.headline) ? upgradeLegacyContactText(b.headline) : b.headline,
      subheadline: isLegacyDefaultContact(b.subheadline)
        ? upgradeLegacyContactText(b.subheadline)
        : b.subheadline,
    }));
  }
  if (Array.isArray(parsed.reusableBlocks)) {
    parsed.reusableBlocks = parsed.reusableBlocks.map((b) => ({
      ...b,
      description: isLegacyDefaultContact(b.description)
        ? upgradeLegacyContactText(b.description)
        : b.description,
      htmlContent: isLegacyDefaultContact(b.htmlContent)
        ? upgradeLegacyContactText(b.htmlContent)
        : b.htmlContent,
    }));
  }
  if (Array.isArray(parsed.editorialArticles)) {
    parsed.editorialArticles = parsed.editorialArticles.map((a) => ({
      ...a,
      contentHtml: isLegacyDefaultContact(a.contentHtml)
        ? upgradeLegacyContactText(a.contentHtml)
        : a.contentHtml,
    }));
  }
  ensureDomainCollections(parsed);
  return parsed;
}

export function loadDb(): DatabaseState {
  if (memoryDb) return memoryDb;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.timetable)) {
        const needsProductionPersist = parsed.productionMode !== true;
        memoryDb = normalizeDbState(parsed);
        if (needsProductionPersist) {
          saveDb(memoryDb);
        }
        return memoryDb;
      }
    } catch {
      // Fallback to fresh seed if file is corrupted
    }
  }
  memoryDb = normalizeDbState(structuredClone(INITIAL_DB));
  saveDb(memoryDb);
  return memoryDb;
}

export function saveDb(state: DatabaseState, expectedVersion?: number): number {
  const currentVersion =
    typeof memoryDb?.stateVersion === 'number' && memoryDb.stateVersion >= 1
      ? memoryDb.stateVersion
      : typeof state.stateVersion === 'number' && state.stateVersion >= 1
        ? state.stateVersion
        : 1;

  if (typeof expectedVersion === 'number' && Number.isFinite(expectedVersion) && expectedVersion > 0) {
    if (expectedVersion !== currentVersion) {
      throw new StateConflictError(currentVersion);
    }
  }

  state.stateVersion = currentVersion + 1;
  memoryDb = state;
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
  return state.stateVersion;
}

function detectImageMagicMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  return null;
}

export function saveLocalMediaImage(dataUrlOrBase64: string, declaredMime?: string): MediaUploadResult {
  const raw = String(dataUrlOrBase64 || '').trim();
  if (!raw) {
    throw new Error('Không có dữ liệu tệp hợp lệ để tải lên.');
  }

  let mimeHint = String(declaredMime || '').trim().toLowerCase();
  let base64Payload = raw;
  const dataUrlMatch = raw.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrlMatch) {
    mimeHint = dataUrlMatch[1].toLowerCase();
    base64Payload = dataUrlMatch[2].replace(/\s+/g, '');
  }

  const allowedMeta = ALLOWED_MEDIA_EXT[mimeHint];
  if (!allowedMeta) {
    throw new Error('Chỉ hỗ trợ định dạng ảnh JPEG, PNG, WebP hoặc tài liệu PDF.');
  }

  const buf = Buffer.from(base64Payload, 'base64');
  if (buf.length === 0) {
    throw new Error('Dữ liệu tệp trống hoặc mã hóa base64 không hợp lệ.');
  }
  if (buf.length > allowedMeta.maxBytes) {
    const mb = Math.round(allowedMeta.maxBytes / (1024 * 1024));
    throw new Error(`Tệp vượt quá giới hạn ${mb} MB. Vui lòng nén nhỏ tệp trước khi tải lên.`);
  }

  const detectedMime = detectImageMagicMime(buf);
  if (!detectedMime || !ALLOWED_MEDIA_EXT[detectedMime]) {
    throw new Error('Nội dung tệp không phải ảnh JPEG/PNG/WebP hoặc PDF hợp lệ.');
  }

  const finalMeta = ALLOWED_MEDIA_EXT[detectedMime];
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const fileId = crypto.randomUUID().replace(/-/g, '');
  const fileName = `${fileId}.${finalMeta.ext}`;

  const targetDir = path.resolve(UPLOADS_DIR, year, month);
  const targetFile = path.resolve(targetDir, fileName);
  if (!targetFile.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Đường dẫn lưu trữ không hợp lệ.');
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetFile, buf);

  return {
    url: `/api/v1/media/${year}/${month}/${fileName}`,
    key: `uploads/${year}/${month}/${fileName}`,
    mimeType: finalMeta.mime,
    sizeBytes: buf.length,
    storage: 'LOCAL',
  };
}

export function readLocalMediaImage(
  year: string,
  month: string,
  fileName: string,
): { buffer: Buffer; mimeType: string; etag: string } | null {
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) return null;
  if (!/^[a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp|pdf)$/.test(fileName)) return null;

  const targetFile = path.resolve(UPLOADS_DIR, year, month, fileName);
  if (!targetFile.startsWith(UPLOADS_DIR + path.sep)) return null;
  if (!fs.existsSync(targetFile)) return null;

  const stat = fs.statSync(targetFile);
  const buffer = fs.readFileSync(targetFile);
  const ext = fileName.split('.').pop()?.toLowerCase();
  const mimeType =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'pdf'
          ? 'application/pdf'
          : 'image/jpeg';
  const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  return { buffer, mimeType, etag };
}

export interface LocalMediaVaultItem {
  key: string;
  url: string;
  fileName: string;
  year: string;
  month: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  storage: 'LOCAL';
}

export function listLocalMediaImages(limit = 120): LocalMediaVaultItem[] {
  if (!fs.existsSync(UPLOADS_DIR)) return [];
  const items: LocalMediaVaultItem[] = [];
  try {
    for (const yearEntry of fs.readdirSync(UPLOADS_DIR, { withFileTypes: true })) {
      if (!yearEntry.isDirectory() || !/^\d{4}$/.test(yearEntry.name)) continue;
      const yearDir = path.resolve(UPLOADS_DIR, yearEntry.name);
      for (const monthEntry of fs.readdirSync(yearDir, { withFileTypes: true })) {
        if (!monthEntry.isDirectory() || !/^\d{2}$/.test(monthEntry.name)) continue;
        const monthDir = path.resolve(yearDir, monthEntry.name);
        for (const fileEntry of fs.readdirSync(monthDir, { withFileTypes: true })) {
          if (!fileEntry.isFile() || !/\.(?:jpg|png|webp|pdf)$/i.test(fileEntry.name)) continue;
          const filePath = path.resolve(monthDir, fileEntry.name);
          const stat = fs.statSync(filePath);
          const ext = fileEntry.name.split('.').pop()?.toLowerCase();
          const mimeType =
            ext === 'png'
              ? 'image/png'
              : ext === 'webp'
                ? 'image/webp'
                : ext === 'pdf'
                  ? 'application/pdf'
                  : 'image/jpeg';
          items.push({
            key: `uploads/${yearEntry.name}/${monthEntry.name}/${fileEntry.name}`,
            url: `/api/v1/media/${yearEntry.name}/${monthEntry.name}/${fileEntry.name}`,
            fileName: fileEntry.name,
            year: yearEntry.name,
            month: monthEntry.name,
            sizeBytes: stat.size,
            mimeType,
            uploadedAt: stat.mtime.toISOString(),
            storage: 'LOCAL',
          });
        }
      }
    }
  } catch {
    return items;
  }
  items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  return items.slice(0, Math.min(250, Math.max(1, limit)));
}

export function deleteLocalMediaImage(year: string, month: string, fileName: string): boolean {
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) return false;
  if (!/^[a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp|pdf)$/.test(fileName)) return false;
  const targetFile = path.resolve(UPLOADS_DIR, year, month, fileName);
  if (!targetFile.startsWith(UPLOADS_DIR + path.sep)) return false;
  if (!fs.existsSync(targetFile)) return false;
  fs.unlinkSync(targetFile);
  return true;
}

export function saveLocalBrandGalleryImage(
  r2Key: string,
  dataUrlOrBase64: string,
  declaredMime?: string,
): MediaUploadResult {
  const keyMatch = String(r2Key || '').trim().match(BRAND_R2_KEY_REGEX);
  if (!keyMatch) {
    throw new Error(
      'Khóa R2 không hợp lệ. Chỉ chấp nhận định dạng public/brand-gallery/{A..F}/{ten-tep}.webp|png|jpg.',
    );
  }
  const setLetter = keyMatch[1] as BrandPillarSet;
  const fileName = keyMatch[2];

  const raw = String(dataUrlOrBase64 || '').trim();
  if (!raw) throw new Error('Không có dữ liệu ảnh hợp lệ để tải lên.');

  let mimeHint = String(declaredMime || '').trim().toLowerCase();
  let base64Payload = raw;
  const dataUrlMatch = raw.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrlMatch) {
    mimeHint = dataUrlMatch[1].toLowerCase();
    base64Payload = dataUrlMatch[2].replace(/\s+/g, '');
  }

  const allowedMeta = ALLOWED_MEDIA_EXT[mimeHint];
  if (!allowedMeta || allowedMeta.ext === 'pdf') {
    throw new Error('Kho ảnh thương hiệu chỉ hỗ trợ định dạng WebP, PNG hoặc JPEG.');
  }

  const buf = Buffer.from(base64Payload, 'base64');
  if (buf.length === 0) throw new Error('Dữ liệu ảnh trống hoặc mã hóa không hợp lệ.');
  if (buf.length > allowedMeta.maxBytes) {
    const mb = Math.round(allowedMeta.maxBytes / (1024 * 1024));
    throw new Error(`Ảnh vượt quá giới hạn ${mb} MB. Vui lòng nén nhỏ trước khi tải lên.`);
  }

  const detectedMime = detectImageMagicMime(buf);
  if (!detectedMime || detectedMime === 'application/pdf') {
    throw new Error('Nội dung tệp không khớp chữ ký ảnh WebP/PNG/JPEG hợp lệ.');
  }

  const targetDir = path.resolve(BRAND_GALLERY_DIR, setLetter);
  const targetFile = path.resolve(targetDir, fileName);
  if (!targetFile.startsWith(BRAND_GALLERY_DIR + path.sep)) {
    throw new Error('Đường dẫn lưu trữ không hợp lệ.');
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetFile, buf);

  return {
    url: `/api/media/brand-gallery/${setLetter}/${fileName}`,
    key: `public/brand-gallery/${setLetter}/${fileName}`,
    mimeType: detectedMime,
    sizeBytes: buf.length,
    storage: 'LOCAL',
  };
}

export function readLocalBrandGalleryImage(
  setLetter: string,
  fileName: string,
): {
  buffer: Buffer;
  mimeType: string;
  etag: string;
  source: 'exact' | 'pillar-master' | 'local-fallback';
  cacheControl: string;
} | null {
  if (!/^[A-F]$/.test(setLetter)) return null;
  if (!/^[a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg)$/.test(fileName)) return null;

  const setKey = setLetter as BrandPillarSet;
  const pillarSpec = BRAND_PILLAR_GALLERY[setKey];

  const readSafeFile = (
    absPath: string,
    baseDir: string,
    source: 'exact' | 'pillar-master' | 'local-fallback',
    cacheControl: string,
  ) => {
    const resolved = path.resolve(absPath);
    if (!resolved.startsWith(baseDir + path.sep)) return null;
    if (!fs.existsSync(resolved)) return null;
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) return null;
    const buffer = fs.readFileSync(resolved);
    const ext = resolved.split('.').pop()?.toLowerCase();
    const mimeType =
      ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
    const etag = `"bg-${source}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    return { buffer, mimeType, etag, source, cacheControl };
  };

  // 1. Exact uploaded file
  const exactPath = path.resolve(BRAND_GALLERY_DIR, setKey, fileName);
  const isMaster = fileName === pillarSpec.masterFileName;
  const exact = readSafeFile(
    exactPath,
    BRAND_GALLERY_DIR,
    'exact',
    isMaster ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
  );
  if (exact) return exact;

  // 2. Pillar Master uploaded file
  if (!isMaster) {
    const masterPath = path.resolve(BRAND_GALLERY_DIR, setKey, pillarSpec.masterFileName);
    const master = readSafeFile(
      masterPath,
      BRAND_GALLERY_DIR,
      'pillar-master',
      'public, max-age=86400',
    );
    if (master) return master;
  }

  // 3. Bundled local static fallback image from /public/assets/...
  const relFallback = pillarSpec.localFallbackUrl.replace(/^\/+/, '');
  const fallbackPath = path.resolve(PUBLIC_ASSETS_DIR, relFallback);
  return readSafeFile(
    fallbackPath,
    PUBLIC_ASSETS_DIR,
    'local-fallback',
    'public, max-age=300',
  );
}

export function listLocalBrandGalleryKeys(): Array<{
  key: string;
  set: BrandPillarSet;
  fileName: string;
  url: string;
  sizeBytes: number;
  uploadedAt: string;
}> {
  if (!fs.existsSync(BRAND_GALLERY_DIR)) return [];
  const results: Array<{
    key: string;
    set: BrandPillarSet;
    fileName: string;
    url: string;
    sizeBytes: number;
    uploadedAt: string;
  }> = [];
  for (const setLetter of ['A', 'B', 'C', 'D', 'E', 'F'] as BrandPillarSet[]) {
    const dir = path.resolve(BRAND_GALLERY_DIR, setLetter);
    if (!dir.startsWith(BRAND_GALLERY_DIR + path.sep) || !fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/^[a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg)$/.test(entry.name)) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(dir + path.sep)) continue;
      const stat = fs.statSync(fullPath);
      results.push({
        key: `public/brand-gallery/${setLetter}/${entry.name}`,
        set: setLetter,
        fileName: entry.name,
        url: `/api/media/brand-gallery/${setLetter}/${entry.name}`,
        sizeBytes: stat.size,
        uploadedAt: stat.mtime.toISOString(),
      });
    }
  }
  return results;
}

export function countLocalMediaImages(): number {
  return listLocalMediaImages(500).length;
}

export { CLOUDFLARE_D1_SCHEMA_SQL } from './schemaSql.ts';
