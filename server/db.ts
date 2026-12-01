import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DatabaseState, MediaUploadResult } from '../src/types.ts';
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
import { INITIAL_DB } from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'nhantri-db.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MEDIA_EXT: Record<string, { ext: 'jpg' | 'png' | 'webp'; mime: string }> = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/jpg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/png': { ext: 'png', mime: 'image/png' },
  'image/webp': { ext: 'webp', mime: 'image/webp' },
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
  if (!Array.isArray(parsed.rooms) || parsed.rooms.length === 0) {
    parsed.rooms = structuredClone(INITIAL_DB.rooms);
  }
  if (!Array.isArray(parsed.teacherLeaves)) {
    parsed.teacherLeaves = structuredClone(INITIAL_DB.teacherLeaves);
  }
  if (!Array.isArray(parsed.families)) {
    parsed.families = structuredClone(INITIAL_DB.families);
  }
  if (!Array.isArray(parsed.socialChannels) || parsed.socialChannels.length === 0) {
    parsed.socialChannels = structuredClone(INITIAL_DB.socialChannels);
  }
  if (!Array.isArray(parsed.socialPosts) || parsed.socialPosts.length === 0) {
    parsed.socialPosts = structuredClone(INITIAL_DB.socialPosts);
  }
  if (!parsed.notificationConfig) {
    parsed.notificationConfig = structuredClone(INITIAL_DB.notificationConfig);
  }
  if (!Array.isArray(parsed.notificationPrefs)) {
    parsed.notificationPrefs = structuredClone(INITIAL_DB.notificationPrefs);
  }
  if (!Array.isArray(parsed.classCheckins)) {
    parsed.classCheckins = [];
  }
  if (!Array.isArray(parsed.reminderDispatchLogs)) {
    parsed.reminderDispatchLogs = structuredClone(INITIAL_DB.reminderDispatchLogs);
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
  if (!Array.isArray(parsed.editorialArticles) || parsed.editorialArticles.length === 0) {
    parsed.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
  }
  parsed.reusableBlocks = ensureDefaultReusableBlocks(parsed.reusableBlocks);
  if (!Array.isArray(parsed.promoBanners) || parsed.promoBanners.length === 0) {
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
  // Ensure Grade 1-2 starter exams are present if missing from legacy snapshot
  if (Array.isArray(parsed.exams)) {
    const existingExamIds = new Set(parsed.exams.map((e) => e.id));
    const starterPrimaryExams = INITIAL_DB.exams.filter(
      (e) => e.level === 'CAP_1' && !existingExamIds.has(e.id),
    );
    if (starterPrimaryExams.length > 0) {
      parsed.exams = [...starterPrimaryExams, ...parsed.exams];
    }
  }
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
        memoryDb = normalizeDbState(parsed);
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

function detectImageMagicMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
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
  return null;
}

export function saveLocalMediaImage(dataUrlOrBase64: string, declaredMime?: string): MediaUploadResult {
  const raw = String(dataUrlOrBase64 || '').trim();
  if (!raw) {
    throw new Error('Không có dữ liệu ảnh hợp lệ để tải lên.');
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
    throw new Error('Chỉ hỗ trợ định dạng ảnh JPEG, PNG hoặc WebP.');
  }

  const buf = Buffer.from(base64Payload, 'base64');
  if (buf.length === 0) {
    throw new Error('Dữ liệu ảnh trống hoặc mã hóa base64 không hợp lệ.');
  }
  if (buf.length > MAX_MEDIA_UPLOAD_BYTES) {
    throw new Error('Ảnh vượt quá giới hạn 5 MB. Vui lòng nén nhỏ ảnh trước khi tải lên.');
  }

  const detectedMime = detectImageMagicMime(buf);
  if (!detectedMime || !ALLOWED_MEDIA_EXT[detectedMime]) {
    throw new Error('Nội dung tệp không phải ảnh JPEG/PNG/WebP hợp lệ.');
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
): { buffer: Buffer; mimeType: string } | null {
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) return null;
  if (!/^[a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp)$/.test(fileName)) return null;

  const targetFile = path.resolve(UPLOADS_DIR, year, month, fileName);
  if (!targetFile.startsWith(UPLOADS_DIR + path.sep)) return null;
  if (!fs.existsSync(targetFile)) return null;

  const buffer = fs.readFileSync(targetFile);
  const ext = fileName.split('.').pop()?.toLowerCase();
  const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return { buffer, mimeType };
}

export function countLocalMediaImages(): number {
  if (!fs.existsSync(UPLOADS_DIR)) return 0;
  let total = 0;
  try {
    for (const yearEntry of fs.readdirSync(UPLOADS_DIR, { withFileTypes: true })) {
      if (!yearEntry.isDirectory() || !/^\d{4}$/.test(yearEntry.name)) continue;
      const yearDir = path.resolve(UPLOADS_DIR, yearEntry.name);
      for (const monthEntry of fs.readdirSync(yearDir, { withFileTypes: true })) {
        if (!monthEntry.isDirectory() || !/^\d{2}$/.test(monthEntry.name)) continue;
        const monthDir = path.resolve(yearDir, monthEntry.name);
        for (const fileEntry of fs.readdirSync(monthDir, { withFileTypes: true })) {
          if (fileEntry.isFile() && /\.(?:jpg|png|webp)$/i.test(fileEntry.name)) {
            total += 1;
          }
        }
      }
    }
  } catch {
    return total;
  }
  return total;
}

export { CLOUDFLARE_D1_SCHEMA_SQL } from './schemaSql.ts';
