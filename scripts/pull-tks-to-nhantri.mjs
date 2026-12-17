#!/usr/bin/env node
/**
 * ETL Pull & Normalize Exam Bank from thuvientks -> TrungTamDayThemNhanTri D1 import files.
 * Zero external dependencies — Node 18+ ESM.
 *
 * Outputs in ./data/nhantri-import/:
 *   1. nhantri_exams_ready.json
 *   2. seed_nhantri_exams.sql (clean D1 SQL: 0 "--" comments, 0 WITH CTEs)
 *
 * Usage:
 *   node scripts/pull-tks-to-nhantri.mjs
 *   node scripts/pull-tks-to-nhantri.mjs --input ./sample.json --out-dir ./data/nhantri-import
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_BASE_URL = 'https://thuvientks.quocduy240.workers.dev';
const DEFAULT_OUT_DIR = './data/nhantri-import';

function parseArgs(argv) {
  const args = {
    baseUrl: process.env.TKS_BASE_URL || DEFAULT_BASE_URL,
    outDir: DEFAULT_OUT_DIR,
    inputPath: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--base-url' && argv[i + 1]) args.baseUrl = argv[++i];
    else if (token === '--out-dir' && argv[i + 1]) args.outDir = argv[++i];
    else if (token === '--input' && argv[i + 1]) args.inputPath = argv[++i];
  }
  args.baseUrl = String(args.baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  return args;
}

function fnv1aHash(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function normalizeMediaUrl(rawUrl, baseUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /^(javascript|vbscript|data):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/api/cf/media/')) {
    return `${baseUrl}${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${baseUrl}${trimmed}`;
  return '';
}

function normalizeMediaText(raw, baseUrl) {
  const text = String(raw || '');
  if (!text) return '';
  return text
    .replace(/(["'(\s])(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `$1${baseUrl}$2`)
    .replace(/^(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `${baseUrl}$1`);
}

function normalizeQuestion(raw, idx, baseUrl) {
  const q = raw && typeof raw === 'object' ? raw : {};
  const rawOptions = Array.isArray(q.options) ? q.options : Array.isArray(q.choices) ? q.choices : [];
  const options = rawOptions.map((opt, optIdx) => {
    const fallbackKey = String.fromCharCode(65 + optIdx);
    if (typeof opt === 'string') {
      return { key: fallbackKey, text: normalizeMediaText(opt, baseUrl) };
    }
    const obj = opt && typeof opt === 'object' ? opt : {};
    return {
      key: String(obj.key || obj.label || obj.id || fallbackKey),
      text: normalizeMediaText(String(obj.text || obj.content || obj.value || ''), baseUrl),
      ...(obj.isCorrect != null || obj.correct != null ? { isCorrect: Boolean(obj.isCorrect ?? obj.correct) } : {}),
    };
  });

  const mediaUrls = [];
  const rawMedia = q.mediaUrls ?? q.media ?? q.images ?? q.attachments;
  if (Array.isArray(rawMedia)) {
    for (const m of rawMedia) {
      const candidate = typeof m === 'string' ? m : m && typeof m === 'object' ? String(m.url || m.src || '') : '';
      const safe = normalizeMediaUrl(candidate, baseUrl);
      if (safe && !mediaUrls.includes(safe)) mediaUrls.push(safe);
    }
  }
  const singleImg = normalizeMediaUrl(String(q.media_url || q.imageUrl || q.image || ''), baseUrl);
  if (singleImg && !mediaUrls.includes(singleImg)) mediaUrls.push(singleImg);

  return {
    id: String(q.id || q.questionId || `q_${idx + 1}`),
    index: Number(q.index ?? q.order ?? idx + 1) || idx + 1,
    type: String(q.type || q.questionType || 'mcq').toLowerCase(),
    stem: normalizeMediaText(String(q.stem || q.prompt || q.content || q.question || ''), baseUrl),
    options,
    ...(q.correctAnswer != null || q.answer != null ? { correctAnswer: String(q.correctAnswer ?? q.answer) } : {}),
    ...(q.explanation ? { explanation: normalizeMediaText(String(q.explanation), baseUrl) } : {}),
    mediaUrls,
  };
}

function classifyBgdSections(questions) {
  const sections = {
    part1_mcq: [],
    part2_true_false: [],
    part3_short_answer: [],
    other: [],
  };
  for (const q of questions) {
    const t = String(q.type || '').toLowerCase();
    if (t === 'mcq' || t === 'single_choice') sections.part1_mcq.push(q);
    else if (t === 'true_false' || t === 'tf') sections.part2_true_false.push(q);
    else if (t === 'short_answer' || t === 'numeric') sections.part3_short_answer.push(q);
    else sections.other.push(q);
  }
  return sections;
}

function parseGradeValue(rawGrade, title = '') {
  if (typeof rawGrade === 'number' && Number.isFinite(rawGrade) && rawGrade >= 1 && rawGrade <= 12) {
    return Math.round(rawGrade);
  }
  const m = String(rawGrade ?? '').match(/\b(1[0-2]|[1-9])\b/);
  if (m) return Number(m[1]);
  const tm = String(title || '').match(/(?:lớp|lop|toán|toan|văn|van|anh|lý|ly|hóa|hoa|sinh|khtn)\s*(1[0-2]|[1-9])\b/i);
  return tm ? Number(tm[1]) : 12;
}

function detectSubject(rawSubject, title = '') {
  const explicit = String(rawSubject || '').trim().toLowerCase();
  if (explicit && explicit !== 'all') return explicit;
  const hay = String(title || '').toLowerCase();
  if (/(tiếng anh|tieng anh|english)/i.test(hay)) return 'anh';
  if (/(ngữ văn|ngu van|văn học)/i.test(hay)) return 'van';
  if (/(vật lí|vật lý|vat ly|vat li)/i.test(hay)) return 'ly';
  if (/(hóa học|hoa hoc)/i.test(hay)) return 'hoa';
  if (/(sinh học|sinh hoc)/i.test(hay)) return 'sinh';
  if (/(khoa học tự nhiên|khtn)/i.test(hay)) return 'khtn';
  if (/(lịch sử|địa lí|địa lý|su dia)/i.test(hay)) return 'su_dia';
  if (/(tin học|tin hoc)/i.test(hay)) return 'tin';
  if (/(đánh giá năng lực|dgnl)/i.test(hay)) return 'dgnl';
  return 'toan';
}

function extractPdfUrl(obj) {
  if (obj.pdf_url && /^https?:\/\//i.test(String(obj.pdf_url))) return String(obj.pdf_url).trim();
  const raw = obj.pdf_urls_json ?? obj.pdfUrls;
  let list = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  for (const item of list) {
    const s = String(item || '').trim();
    if (/^https?:\/\//i.test(s)) return s;
  }
  const src = String(obj.source_url || obj.sourceUrl || '').trim();
  return /^https?:\/\//i.test(src) ? src : '';
}

function transformExam(raw, baseUrl, syncedAt, defaultVisibility = 'published') {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const sourceExamId = String(obj.sourceExamId || obj.source_exam_id || obj.id || obj.examId || '').trim();
  const accessCode = String(obj.accessCode || obj.access_code || obj.code || obj.slug || sourceExamId).trim().slice(0, 64);
  const title = String(obj.title || obj.name || `Đề thi ${accessCode || sourceExamId}`).trim();
  const subject = detectSubject(obj.subject || obj.subjectCode, title);
  const grade = parseGradeValue(obj.grade ?? obj.gradeLevel, title);
  const durationMinutes = Math.max(5, Number(obj.durationMinutes ?? obj.duration_minutes ?? obj.duration ?? 90) || 90);

  let sections;
  if (obj.sections && typeof obj.sections === 'object') {
    sections = {
      part1_mcq: Array.isArray(obj.sections.part1_mcq)
        ? obj.sections.part1_mcq.map((q, i) => normalizeQuestion(q, i, baseUrl))
        : [],
      part2_true_false: Array.isArray(obj.sections.part2_true_false)
        ? obj.sections.part2_true_false.map((q, i) => normalizeQuestion(q, i, baseUrl))
        : [],
      part3_short_answer: Array.isArray(obj.sections.part3_short_answer)
        ? obj.sections.part3_short_answer.map((q, i) => normalizeQuestion(q, i, baseUrl))
        : [],
      other: Array.isArray(obj.sections.other)
        ? obj.sections.other.map((q, i) => normalizeQuestion(q, i, baseUrl))
        : [],
    };
  } else {
    const rawQ = Array.isArray(obj.questions) ? obj.questions : Array.isArray(obj.items) ? obj.items : [];
    sections = classifyBgdSections(rawQ.map((q, i) => normalizeQuestion(q, i, baseUrl)));
  }

  const counted =
    sections.part1_mcq.length +
    sections.part2_true_false.length +
    sections.part3_short_answer.length +
    sections.other.length;
  const totalQuestions = Math.max(
    counted,
    Number(obj.totalQuestions ?? obj.total_questions ?? obj.questionCount ?? obj.parsed_question_count ?? 0) || 0,
  );
  const contentHash = String(
    obj.contentHash || obj.content_hash || fnv1aHash(`${sourceExamId}|${accessCode}|${title}|${grade}|${totalQuestions}`),
  );
  const id = `nt_tks_${sourceExamId || contentHash}`;
  const pdfUrl = extractPdfUrl(obj);
  const noteParts = [
    obj.exam_period ? `Kỳ thi: ${String(obj.exam_period)}` : '',
    Number(obj.has_cv7991_structure) === 1 ? 'Chuẩn cấu trúc CV 7991 (BGD 2025)' : '',
    Number(obj.has_answer_key) === 1 ? 'Có đáp án' : '',
  ].filter(Boolean);

  return {
    id,
    source_system: 'thuvientks_migrated',
    source_exam_id: sourceExamId || id,
    content_hash: contentHash,
    access_code: accessCode || sourceExamId || id,
    title,
    custom_title: null,
    subject,
    grade,
    duration_minutes: durationMinutes,
    total_questions: totalQuestions,
    usage_mode: 'practice',
    visibility: defaultVisibility,
    assigned_classes_json: '[]',
    teacher_note: noteParts.join(' · ') || null,
    show_ai_solution: 1,
    sections,
    embed_room_url: pdfUrl || `${baseUrl}/?exam=${encodeURIComponent(accessCode || sourceExamId || id)}`,
    synced_at: syncedAt,
    updated_at: syncedAt,
  };
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildInsertStatement(rec) {
  const cols = [
    'id',
    'source_system',
    'source_exam_id',
    'content_hash',
    'access_code',
    'title',
    'custom_title',
    'subject',
    'grade',
    'duration_minutes',
    'total_questions',
    'usage_mode',
    'visibility',
    'assigned_classes_json',
    'teacher_note',
    'show_ai_solution',
    'sections_json',
    'embed_room_url',
    'synced_at',
    'updated_at',
  ];
  const values = [
    rec.id,
    rec.source_system,
    rec.source_exam_id,
    rec.content_hash,
    rec.access_code,
    rec.title,
    rec.custom_title,
    rec.subject,
    rec.grade,
    rec.duration_minutes,
    rec.total_questions,
    rec.usage_mode,
    rec.visibility,
    rec.assigned_classes_json,
    rec.teacher_note,
    rec.show_ai_solution,
    JSON.stringify(rec.sections),
    rec.embed_room_url,
    rec.synced_at,
    rec.updated_at,
  ].map(sqlLiteral);
  return `INSERT OR IGNORE INTO nhantri_exams (${cols.join(', ')}) VALUES (${values.join(', ')});`;
}

async function loadRawPayload({ baseUrl, inputPath }) {
  if (inputPath) {
    const text = await readFile(path.resolve(inputPath), 'utf8');
    return JSON.parse(text);
  }
  const exportUrl = `${baseUrl}/api/cf/library/export`;
  try {
    const res = await fetch(exportUrl, { method: 'GET', headers: { Accept: 'application/json' } });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // fallback to paginated /api/exams below
  }

  const allItems = [];
  const pageSize = 50;
  for (let page = 1; page <= 30; page++) {
    const pageUrl = `${baseUrl}/api/exams?limit=${pageSize}&page=${page}`;
    const res = await fetch(pageUrl, { method: 'GET', headers: { Accept: 'application/json' } });
    if (!res.ok) {
      if (allItems.length > 0) break;
      throw new Error(`Không thể tải ${pageUrl} (HTTP ${res.status} ${res.statusText})`);
    }
    const json = await res.json();
    const items = Array.isArray(json?.data?.items)
      ? json.data.items
      : Array.isArray(json?.items)
        ? json.items
        : [];
    if (items.length === 0) break;
    allItems.push(...items);
    const total = Number(json?.meta?.total || 0);
    if (total > 0 && allItems.length >= total) break;
    if (total === 0 && items.length < pageSize) break;
  }
  return { exams: allItems };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const payload = await loadRawPayload(args);
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? payload.exams || payload.items || payload.data?.items || payload.data || []
      : [];

  if (!Array.isArray(rawList)) {
    throw new Error('Payload không chứa danh sách đề thi hợp lệ.');
  }

  const syncedAt = new Date().toISOString();
  const seenHashes = new Set();
  const records = [];
  let duplicatesSkipped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = transformExam(item, args.baseUrl, syncedAt);
    if (seenHashes.has(rec.content_hash)) {
      duplicatesSkipped++;
      continue;
    }
    seenHashes.add(rec.content_hash);
    records.push(rec);
  }

  const outDir = path.resolve(args.outDir);
  await mkdir(outDir, { recursive: true });

  const jsonPath = path.join(outDir, 'nhantri_exams_ready.json');
  const sqlPath = path.join(outDir, 'seed_nhantri_exams.sql');

  const jsonPayload = {
    schema: 'nhantri.exams.curated.v1',
    source: 'thuvientks',
    baseUrl: args.baseUrl,
    syncedAt,
    totalExams: records.length,
    duplicatesSkipped,
    exams: records,
  };

  await writeFile(jsonPath, `${JSON.stringify(jsonPayload, null, 2)}\n`, 'utf8');
  const sqlLines = records.map(buildInsertStatement).join('\n');
  await writeFile(sqlPath, sqlLines ? `${sqlLines}\n` : '', 'utf8');

  console.log(
    `[pull-tks-to-nhantri] Đã chuẩn hóa ${records.length} đề (bỏ trùng: ${duplicatesSkipped}) -> ${args.outDir}/nhantri_exams_ready.json & seed_nhantri_exams.sql`,
  );
}

main().catch((err) => {
  console.error('[pull-tks-to-nhantri] Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
