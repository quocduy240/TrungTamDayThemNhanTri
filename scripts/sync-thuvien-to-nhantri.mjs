#!/usr/bin/env node
/**
 * Sync & Normalize Exam Bank from thuvientks into nhantri.exams.v1 format.
 * Zero external dependencies — runs on Node 18+ ESM.
 *
 * Usage:
 *   node scripts/sync-thuvien-to-nhantri.mjs
 *   node scripts/sync-thuvien-to-nhantri.mjs --base-url https://thuvientks.quocduy240.workers.dev --out ./data/synced-tks/nhantri-exams-normalized.json
 *   node scripts/sync-thuvien-to-nhantri.mjs --input ./sample-export.json --out ./data/synced-tks/nhantri-exams-normalized.json
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_BASE_URL = 'https://thuvientks.quocduy240.workers.dev';
const DEFAULT_OUT_PATH = './data/synced-tks/nhantri-exams-normalized.json';

function parseArgs(argv) {
  const args = {
    baseUrl: process.env.TKS_BASE_URL || DEFAULT_BASE_URL,
    outPath: DEFAULT_OUT_PATH,
    inputPath: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--base-url' && argv[i + 1]) {
      args.baseUrl = argv[++i];
    } else if (token === '--out' && argv[i + 1]) {
      args.outPath = argv[++i];
    } else if (token === '--input' && argv[i + 1]) {
      args.inputPath = argv[++i];
    }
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

function normalizeMediaUrlsInText(raw, baseUrl) {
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
      return { key: fallbackKey, text: normalizeMediaUrlsInText(opt, baseUrl) };
    }
    const obj = opt && typeof opt === 'object' ? opt : {};
    return {
      key: String(obj.key || obj.label || obj.id || fallbackKey),
      text: normalizeMediaUrlsInText(String(obj.text || obj.content || obj.value || ''), baseUrl),
      ...(obj.isCorrect != null || obj.correct != null ? { isCorrect: Boolean(obj.isCorrect ?? obj.correct) } : {}),
    };
  });

  const mediaUrls = [];
  const rawMedia = q.media ?? q.images ?? q.attachments;
  if (Array.isArray(rawMedia)) {
    for (const m of rawMedia) {
      const candidate = typeof m === 'string' ? m : m && typeof m === 'object' ? String(m.url || m.src || '') : '';
      const safe = normalizeMediaUrl(candidate, baseUrl);
      if (safe && !mediaUrls.includes(safe)) mediaUrls.push(safe);
    }
  }
  const singleImg = normalizeMediaUrl(String(q.imageUrl || q.image || ''), baseUrl);
  if (singleImg && !mediaUrls.includes(singleImg)) {
    mediaUrls.push(singleImg);
  }

  return {
    id: String(q.id || q.questionId || `q_${idx + 1}`),
    index: Number(q.index ?? q.order ?? idx + 1) || idx + 1,
    type: String(q.type || q.questionType || 'mcq').toLowerCase(),
    stem: normalizeMediaUrlsInText(String(q.stem || q.prompt || q.content || q.question || ''), baseUrl),
    options,
    ...(q.correctAnswer != null || q.answer != null
      ? { correctAnswer: String(q.correctAnswer ?? q.answer) }
      : {}),
    ...(q.explanation ? { explanation: normalizeMediaUrlsInText(String(q.explanation), baseUrl) } : {}),
    ...(q.difficulty ? { difficulty: String(q.difficulty) } : {}),
    ...(q.topic ? { topic: String(q.topic) } : {}),
    mediaUrls,
  };
}

function classifyIntoBgdSections(questions) {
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

function normalizeExamRecord(raw, baseUrl, syncedAt) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const sourceExamId = String(obj.sourceExamId || obj.id || obj.examId || '').trim();
  const accessCode = String(obj.accessCode || obj.code || obj.slug || sourceExamId).trim();
  const title = String(obj.title || obj.name || `Đề thi ${accessCode || sourceExamId}`).trim();
  const subject = String(obj.subject || obj.subjectCode || 'tong_hop').trim().toLowerCase();
  const gradeNum = Number(obj.grade ?? obj.gradeLevel ?? 12);
  const grade = Number.isFinite(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? Math.round(gradeNum) : 12;
  const durationMinutes = Math.max(5, Number(obj.durationMinutes ?? obj.duration ?? 45) || 45);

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
    const rawQuestions = Array.isArray(obj.questions)
      ? obj.questions
      : Array.isArray(obj.items)
        ? obj.items
        : [];
    const normalized = rawQuestions.map((q, i) => normalizeQuestion(q, i, baseUrl));
    sections = classifyIntoBgdSections(normalized);
  }

  const counted =
    sections.part1_mcq.length +
    sections.part2_true_false.length +
    sections.part3_short_answer.length +
    sections.other.length;
  const totalQuestions = Math.max(
    counted,
    Number(obj.totalQuestions ?? obj.questionCount ?? obj.questionsCount ?? 0) || 0,
  );
  const contentHash = String(
    obj.contentHash || fnv1aHash(`${sourceExamId}|${accessCode}|${title}|${grade}|${totalQuestions}`),
  );

  return {
    source: 'thuvientks',
    sourceExamId,
    accessCode,
    contentHash,
    title,
    subject,
    grade,
    durationMinutes,
    totalQuestions,
    embedRoomUrl: `${baseUrl}/?exam=${encodeURIComponent(accessCode || sourceExamId)}`,
    sections,
    syncedAt,
  };
}

async function loadRawPayload({ baseUrl, inputPath }) {
  if (inputPath) {
    const rawText = await readFile(path.resolve(inputPath), 'utf8');
    return JSON.parse(rawText);
  }
  const exportUrl = `${baseUrl}/api/cf/library/export`;
  const res = await fetch(exportUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Không thể tải ${exportUrl} (HTTP ${res.status} ${res.statusText})`);
  }
  return res.json();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const payload = await loadRawPayload(args);
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? payload.exams || payload.items || payload.data || []
      : [];

  if (!Array.isArray(rawList)) {
    throw new Error('Dữ liệu export từ thuvientks không chứa mảng đề thi hợp lệ.');
  }

  const syncedAt = new Date().toISOString();
  const seen = new Set();
  const normalizedExams = [];
  let duplicatesSkipped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const norm = normalizeExamRecord(item, args.baseUrl, syncedAt);
    const dedupKey = norm.contentHash || norm.sourceExamId;
    if (dedupKey && seen.has(dedupKey)) {
      duplicatesSkipped++;
      continue;
    }
    if (dedupKey) seen.add(dedupKey);
    normalizedExams.push(norm);
  }

  const output = {
    schema: 'nhantri.exams.v1',
    source: 'thuvientks',
    baseUrl: args.baseUrl,
    syncedAt,
    totalExams: normalizedExams.length,
    duplicatesSkipped,
    exams: normalizedExams,
  };

  const resolvedOut = path.resolve(args.outPath);
  await mkdir(path.dirname(resolvedOut), { recursive: true });
  await writeFile(resolvedOut, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  console.log(
    `[sync-thuvien-to-nhantri] Đã đồng bộ ${normalizedExams.length} đề thi (bỏ trùng: ${duplicatesSkipped}) -> ${args.outPath}`,
  );
}

main().catch((err) => {
  console.error('[sync-thuvien-to-nhantri] Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
