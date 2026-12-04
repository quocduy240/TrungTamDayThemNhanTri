#!/usr/bin/env node
/**
 * Official Cloudflare D1 + KV + R2 Data Hydration Script
 * Usage:
 *   node scripts/push-to-cloudflare.mjs --dry-run    (generates data/cloudflare-d1-seed.sql + snapshot JSON locally)
 *   node scripts/push-to-cloudflare.mjs              (pushes schema + live data to Cloudflare D1, KV, and R2 remote)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DB_JSON_PATH = path.resolve(ROOT, 'data/nhantri-db.json');
const UPLOADS_DIR = path.resolve(ROOT, 'data/uploads');
const OUT_SQL_PATH = path.resolve(ROOT, 'data/cloudflare-d1-seed.sql');
const OUT_SNAPSHOT_PATH = path.resolve(ROOT, 'data/cloudflare-official-snapshot.json');

const D1_DB_NAME = 'nhantri-db';
const KV_NAMESPACE_ID = '15512e8c44d7495d8b6fa4e71637288b';
const R2_BUCKET_NAME = 'nhantri-media';

const isDryRun = process.argv.includes('--dry-run');

function sqlStr(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : String(fallback);
}

function main() {
  if (!fs.existsSync(DB_JSON_PATH)) {
    console.error(`[ERROR] Không tìm thấy tệp dữ liệu nguồn: ${DB_JSON_PATH}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(DB_JSON_PATH, 'utf8');
  const db = JSON.parse(rawText);

  // Enforce official production invariants (no mock/demo preview)
  db.productionMode = true;
  db.productionActivatedAt = db.productionActivatedAt || new Date().toISOString();
  db.authPolicy = {
    ...(db.authPolicy || {}),
    allowDemoPreview: false,
  };
  db.stateVersion = Math.max(1, Number(db.stateVersion || 1));

  const canonicalStateJson = JSON.stringify(db);
  const sha256 = crypto.createHash('sha256').update(canonicalStateJson).digest('hex');

  const snapshotPackage = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    exportedBy: 'scripts/push-to-cloudflare.mjs',
    checksumSha256: sha256,
    productionMode: true,
    data: db,
  };
  fs.writeFileSync(OUT_SNAPSHOT_PATH, JSON.stringify(snapshotPackage, null, 2), 'utf8');

  // Build deterministic SQL file to seed Cloudflare D1 (nhantri_state + relational tables)
  const sqlLines = [
    '-- Generated Official Cloudflare D1 Hydration SQL',
    `-- GeneratedAt: ${new Date().toISOString()}`,
    `-- SHA256: ${sha256}`,
    '',
    'CREATE TABLE IF NOT EXISTS nhantri_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);',
    `INSERT INTO nhantri_state (key, value, version) VALUES ('main', ${sqlStr(canonicalStateJson)}, ${sqlNum(db.stateVersion, 1)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value, version = excluded.version;`,
    '',
  ];

  for (const t of db.teachers || []) {
    sqlLines.push(
      `INSERT OR REPLACE INTO teachers (id, name, short_name, subjects_json, degree, experience_years, phone, room_default, status) VALUES (${sqlStr(t.id)}, ${sqlStr(t.name)}, ${sqlStr(t.shortName || t.name)}, ${sqlStr(JSON.stringify(t.subjects || []))}, ${sqlStr(t.degree || '')}, ${sqlNum(t.experienceYears, 5)}, ${sqlStr(t.phone || '')}, ${sqlStr(t.roomDefault || '')}, ${sqlStr(t.status || 'ACTIVE')});`,
    );
  }

  for (const cc of db.centerClasses || []) {
    sqlLines.push(
      `INSERT OR REPLACE INTO center_classes (id, name, grade, level, campus, default_room, homeroom_teacher, capacity, active, note, created_at, updated_at) VALUES (${sqlStr(cc.id)}, ${sqlStr(cc.name)}, ${sqlNum(cc.grade, 6)}, ${sqlStr(cc.level || 'CAP_2')}, ${sqlStr(cc.campus || '')}, ${sqlStr(cc.defaultRoom || '')}, ${sqlStr(cc.homeroomTeacher || '')}, ${sqlNum(cc.capacity, 18)}, ${cc.active === false ? 0 : 1}, ${sqlStr(cc.note || null)}, ${sqlStr(cc.createdAt || new Date().toISOString())}, ${sqlStr(cc.updatedAt || new Date().toISOString())});`,
    );
  }

  for (const st of db.students || []) {
    sqlLines.push(
      `INSERT OR REPLACE INTO students (id, code, student_code, full_name, grade, level, center_class, school_class, school, homeroom_teacher, room, parent_name, parent_phone, parent_zalo, package_type, has_boarding, has_shuttle, annual_prepaid, pe_conflict_day, pe_conflict_shift, evening_makeup_slot, enrolled_subjects_json, status) VALUES (${sqlStr(st.id)}, ${sqlStr(st.code)}, ${sqlStr(st.code)}, ${sqlStr(st.fullName)}, ${sqlNum(st.grade, 6)}, ${sqlStr(st.level || 'CAP_2')}, ${sqlStr(st.centerClass || '')}, ${sqlStr(st.schoolClass || '')}, ${sqlStr(st.school || '')}, ${sqlStr(st.homeroomTeacher || '')}, ${sqlStr(st.room || '')}, ${sqlStr(st.parentName || '')}, ${sqlStr(st.parentPhone || '')}, ${sqlStr(st.parentZalo || '')}, ${sqlStr(st.packageType || 'ALL_IN_ONE')}, ${st.hasBoarding ? 1 : 0}, ${st.hasShuttle ? 1 : 0}, ${st.annualPrepaid ? 1 : 0}, ${sqlStr(st.peConflictDay || null)}, ${sqlStr(st.peConflictShift || null)}, ${sqlStr(st.eveningMakeupSlot || null)}, ${sqlStr(JSON.stringify(st.enrolledSubjects || []))}, ${sqlStr(st.status || 'ACTIVE')});`,
    );
  }

  for (const sl of db.timetable || []) {
    sqlLines.push(
      `INSERT OR REPLACE INTO timetable_slots (id, week_label, period, shift, time_range, day, center_class, subject, teacher_id, teacher_name, room, slot_type, status, note) VALUES (${sqlStr(sl.id)}, ${sqlStr(sl.weekLabel || 'Tuần hiện tại')}, ${sqlStr(sl.period || 'CHIEU')}, ${sqlStr(sl.shift || 'CA_1')}, ${sqlStr(sl.timeRange || '')}, ${sqlStr(sl.day || 'T2')}, ${sqlStr(sl.centerClass || '')}, ${sqlStr(sl.subject || '')}, ${sqlStr(sl.teacherId || null)}, ${sqlStr(sl.teacherName || '')}, ${sqlStr(sl.room || '')}, ${sqlStr(sl.slotType || 'MAIN')}, ${sqlStr(sl.status || 'SCHEDULED')}, ${sqlStr(sl.note || null)});`,
    );
  }

  fs.writeFileSync(OUT_SQL_PATH, sqlLines.join('\n'), 'utf8');

  console.log('[OK] Đã đóng gói dữ liệu chính thức Cloudflare (D1 + KV + R2):');
  console.log({
    stateVersion: db.stateVersion,
    sha256Prefix: sha256.slice(0, 16),
    sqlFile: OUT_SQL_PATH,
    snapshotFile: OUT_SNAPSHOT_PATH,
    counts: {
      courses: (db.courses || []).length,
      rooms: (db.rooms || []).length,
      centerClasses: (db.centerClasses || []).length,
      teachers: (db.teachers || []).length,
      students: (db.students || []).length,
      timetable: (db.timetable || []).length,
      exams: (db.exams || []).length,
      socialChannels: (db.socialChannels || []).length,
      socialPosts: (db.socialPosts || []).length,
      editorialArticles: (db.editorialArticles || []).length,
      promoBanners: (db.promoBanners || []).length,
    },
  });

  if (isDryRun) {
    console.log('[DRY-RUN] Bỏ qua lệnh đẩy remote wrangler. Chạy `npm run cf:push-data` trên máy đã đăng nhập Cloudflare để đẩy chính thức lên D1 + KV + R2.');
    return;
  }

  console.log('1/4 Áp dụng schema.sql lên Cloudflare D1 remote...');
  execFileSync('npx', ['wrangler', 'd1', 'execute', D1_DB_NAME, '--remote', '--file=./schema.sql'], {
    stdio: 'inherit',
  });

  console.log('2/4 Nạp toàn bộ dữ liệu chính thức lên Cloudflare D1 remote...');
  execFileSync('npx', ['wrangler', 'd1', 'execute', D1_DB_NAME, '--remote', `--file=${OUT_SQL_PATH}`], {
    stdio: 'inherit',
  });

  console.log('3/4 Đồng bộ trạng thái chính thức sang Cloudflare KV (NHANTRI_KV)...');
  execFileSync(
    'npx',
    [
      'wrangler',
      'kv',
      'key',
      'put',
      `--namespace-id=${KV_NAMESPACE_ID}`,
      'nhantri:state',
      `--path=${DB_JSON_PATH}`,
      '--remote',
    ],
    { stdio: 'inherit' },
  );

  console.log('4/4 Lưu snapshot SHA-256 & ảnh tải lên sang Cloudflare R2 (nhantri-media)...');
  const backupKey = `backups/official-push-${new Date().toISOString().slice(0, 10)}.json`;
  execFileSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', `${R2_BUCKET_NAME}/${backupKey}`, `--file=${OUT_SNAPSHOT_PATH}`, '--remote'],
    { stdio: 'inherit' },
  );

  if (fs.existsSync(UPLOADS_DIR)) {
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(UPLOADS_DIR, full).replace(/\\/g, '/');
          execFileSync(
            'npx',
            ['wrangler', 'r2', 'object', 'put', `${R2_BUCKET_NAME}/uploads/${rel}`, `--file=${full}`, '--remote'],
            { stdio: 'inherit' },
          );
        }
      }
    };
    walk(UPLOADS_DIR);
  }

  console.log('[HOÀN TẤT] Đã nạp toàn bộ dữ liệu chính thức lên Cloudflare D1 + KV + R2!');
}

main();
