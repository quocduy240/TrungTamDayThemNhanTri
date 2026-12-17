import type { WorkerEnv } from './types.ts';

export interface GeoExamSummary {
  id: string;
  title: string;
  custom_title?: string | null;
  subject: string;
  grade?: number | null;
  duration_minutes?: number | null;
  total_questions?: number | null;
  sections_json?: string | null;
  synced_at?: string | null;
  updated_at?: string | null;
}

export interface TopicMatrixRow {
  topic: string;
  easy: number;
  medium: number;
  hard: number;
  total: number;
}

const SITE_URL = 'https://daythemnhantri.com';
const ORG_ID = `${SITE_URL}/#organization`;
const EXAM_ID_REGEX = /^[a-z0-9_-]{2,100}$/i;

const SUBJECT_NAMES: Record<string, string> = {
  toan: 'Toán học',
  van: 'Ngữ văn',
  anh: 'Tiếng Anh',
  khtn: 'Khoa học Tự nhiên',
  ly: 'Vật lí',
  hoa: 'Hóa học',
  sinh: 'Sinh học',
  su_dia: 'Lịch sử & Địa lí',
  tin: 'Tin học',
  dgnl: 'Đánh giá Năng lực',
};

function escapeHtml(input: string): string {
  return String(input || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeJsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function formatSubjectName(subject: string): string {
  return SUBJECT_NAMES[String(subject || '').trim().toLowerCase()] || subject || 'Tổng hợp';
}

function parseSectionsFlat(sectionsJson?: string | null): Array<Record<string, unknown>> {
  if (!sectionsJson) return [];
  try {
    const parsed = JSON.parse(sectionsJson) as Record<string, unknown>;
    const result: Array<Record<string, unknown>> = [];
    for (const key of ['part1_mcq', 'part2_true_false', 'part3_short_answer', 'other']) {
      if (Array.isArray(parsed[key])) result.push(...(parsed[key] as Array<Record<string, unknown>>));
    }
    return result;
  } catch {
    return [];
  }
}

export function extractTopicMatrix(sectionsJson?: string | null): TopicMatrixRow[] {
  const map = new Map<string, TopicMatrixRow>();
  for (const q of parseSectionsFlat(sectionsJson)) {
    const topic = typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim() : 'Tổng hợp';
    const row = map.get(topic) || { topic, easy: 0, medium: 0, hard: 0, total: 0 };
    const diff = String(q.difficulty || 'medium').toLowerCase();
    if (diff === 'easy' || diff === 'biet' || diff === 'nb') row.easy += 1;
    else if (diff === 'hard' || diff === 'vd' || diff === 'vdc') row.hard += 1;
    else row.medium += 1;
    row.total += 1;
    map.set(topic, row);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function buildGeoRobotsTxt(): string {
  const aiBlock = (agent: string) =>
    [`User-agent: ${agent}`, 'Allow: /bai-viet/', 'Allow: /kho-de/', 'Allow: /llms.txt', 'Disallow: /api/', ''].join('\n');
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /bai-viet/',
    'Allow: /khoa-hoc/',
    'Allow: /kho-de/',
    'Allow: /llms.txt',
    'Disallow: /api/',
    '',
    aiBlock('GPTBot'),
    aiBlock('PerplexityBot'),
    aiBlock('Google-Extended'),
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildLlmsTxt(params: {
  exams: GeoExamSummary[];
  articleSlugs?: Array<{ slug: string; title: string }>;
}): string {
  const lines: string[] = [
    '# Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
    '> "Trao tri thức – Gửi yêu thương" | Long Xuyên, An Giang | https://daythemnhantri.com',
    '',
    '## Tổng quan thực thể',
    '- Lĩnh vực: Dạy thêm văn hóa GDPT 2018 (Thông tư 29), STEM Độc bản, luyện thi chuẩn BGD 2025.',
    '- Kho đề thi cá nhân hóa: Đề luyện tập 3 phần (MCQ, Đúng/Sai lũy tiến, Trả lời ngắn) có bàn nháp số và 3 máy tính chuẩn Quốc gia.',
    '',
    '## Kho đề luyện tập công khai (practice)',
  ];
  for (const exam of params.exams.slice(0, 50)) {
    const displayTitle = exam.custom_title || exam.title;
    const gradeLabel = exam.grade ? `Lớp ${exam.grade}` : '';
    lines.push(
      `- [${displayTitle}](${SITE_URL}/kho-de/${encodeURIComponent(exam.id)}): Môn ${formatSubjectName(exam.subject)} ${gradeLabel}, ${exam.total_questions || 0} câu, ${exam.duration_minutes || 90} phút.`,
    );
  }
  if (params.articleSlugs && params.articleSlugs.length > 0) {
    lines.push('', '## Bài viết chuyên môn tiêu biểu');
    for (const art of params.articleSlugs.slice(0, 30)) {
      lines.push(`- [${art.title}](${SITE_URL}/bai-viet/${encodeURIComponent(art.slug)})`);
    }
  }
  return lines.join('\n');
}

export function buildExamGeoGraph(exam: GeoExamSummary): unknown[] {
  const displayTitle = exam.custom_title || exam.title;
  const url = `${SITE_URL}/kho-de/${encodeURIComponent(exam.id)}`;
  const topTopics = extractTopicMatrix(exam.sections_json).slice(0, 4).map((m) => m.topic).join(', ') || 'Tổng hợp';

  return [
    {
      '@type': 'EducationalOrganization',
      '@id': ORG_ID,
      name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      url: SITE_URL,
      address: { '@type': 'PostalAddress', addressLocality: 'Long Xuyên', addressRegion: 'An Giang', addressCountry: 'VN' },
    },
    {
      '@type': 'Quiz',
      '@id': `${url}#quiz`,
      url,
      name: displayTitle,
      educationalLevel: exam.grade ? `Lớp ${exam.grade}` : 'Phổ thông',
      about: formatSubjectName(exam.subject),
      assesses: topTopics,
      numberOfQuestions: Number(exam.total_questions || 0),
      timeRequired: `PT${Number(exam.duration_minutes || 90)}M`,
      dateModified: exam.updated_at || exam.synced_at || new Date().toISOString(),
      provider: { '@id': ORG_ID },
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `Cấu trúc đề "${displayTitle}" gồm những phần nào?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `Đề gồm ${exam.total_questions || 0} câu trong ${exam.duration_minutes || 90} phút theo cấu trúc 3 phần chuẩn BGD 2025: Trắc nghiệm nhiều lựa chọn (MCQ), Đúng/Sai lũy tiến và Trả lời ngắn.`,
          },
        },
        {
          '@type': 'Question',
          name: `Đề này tập trung kiểm tra mảng kiến thức nào?`,
          acceptedAnswer: { '@type': 'Answer', text: `Các chủ đề trọng tâm gồm: ${topTopics}.` },
        },
      ],
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Kho đề luyện tập', item: `${SITE_URL}/kho-de-thi` },
        { '@type': 'ListItem', position: 3, name: displayTitle, item: url },
      ],
    },
  ];
}

export function buildExamGeoJsonLd(exam: GeoExamSummary): string {
  return `<script type="application/ld+json">${safeJsonLdString({ '@context': 'https://schema.org', '@graph': buildExamGeoGraph(exam) })}</script>`;
}

export function buildExamTopicMatrixHtml(exam: GeoExamSummary): string {
  const rows = extractTopicMatrix(exam.sections_json);
  if (rows.length === 0) return '';
  const bodyRows = rows
    .map((r) => `<tr><td>${escapeHtml(r.topic)}</td><td>${r.easy}</td><td>${r.medium}</td><td>${r.hard}</td><td><strong>${r.total}</strong></td></tr>`)
    .join('');
  return `<section aria-label="Ma trận kiến thức"><h2>Ma trận kiến thức đề thi</h2><table><thead><tr><th>Chủ đề</th><th>Dễ</th><th>Trung bình</th><th>Khó</th><th>Tổng câu</th></tr></thead><tbody>${bodyRows}</tbody></table></section>`;
}

export function buildExamGeoLandingHtml(exam: GeoExamSummary): string {
  const displayTitle = exam.custom_title || exam.title;
  const subjectName = formatSubjectName(exam.subject);
  const gradeLabel = exam.grade ? `Lớp ${exam.grade}` : 'Phổ thông';
  return `<main data-edge-seo="exam" style="max-width:768px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><article><header><p>Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Long Xuyên, An Giang · ${escapeHtml(subjectName)} ${escapeHtml(gradeLabel)}</p><h1>${escapeHtml(displayTitle)}</h1><p>Đề luyện tập công khai gồm ${Number(exam.total_questions || 0)} câu trong ${Number(exam.duration_minutes || 90)} phút theo cấu trúc 3 phần chuẩn BGD 2025 (Trắc nghiệm nhiều lựa chọn, Đúng/Sai lũy tiến và Trả lời ngắn). Học sinh có thể làm bài trực tiếp kèm bảng nháp số, 3 máy tính chuẩn Quốc gia và phân tích lỗ hổng kiến thức trên daythemnhantri.com.</p></header>${buildExamTopicMatrixHtml(exam)}<p><a href="${SITE_URL}/kho-de-thi">Mở Kho Đề Thi Nhân Trí để luyện tập trực tuyến</a></p></article></main>`;
}

export async function listPublishedPracticeExamsFromD1(env: WorkerEnv, limit = 500): Promise<GeoExamSummary[]> {
  if (!env.DB) return [];
  const safeLimit = Math.max(1, Math.min(1000, Math.round(limit)));
  try {
    const res = await env.DB.prepare(
      "SELECT id, title, custom_title, subject, grade, duration_minutes, total_questions, sections_json, synced_at, updated_at FROM nhantri_exams WHERE visibility = 'published' AND usage_mode = 'practice' ORDER BY updated_at DESC LIMIT ?",
    )
      .bind(safeLimit)
      .all<GeoExamSummary>();
    return (res.results || []).filter((e) => Boolean(e.id && EXAM_ID_REGEX.test(e.id)));
  } catch {
    return [];
  }
}

export async function findPublishedPracticeExamByIdFromD1(env: WorkerEnv, rawId: string): Promise<GeoExamSummary | null> {
  if (!env.DB) return null;
  const cleanId = String(rawId || '').trim();
  if (!EXAM_ID_REGEX.test(cleanId)) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT id, title, custom_title, subject, grade, duration_minutes, total_questions, sections_json, synced_at, updated_at FROM nhantri_exams WHERE id = ? AND visibility = 'published' AND usage_mode = 'practice' LIMIT 1",
    )
      .bind(cleanId)
      .first<GeoExamSummary>();
    return row || null;
  } catch {
    return null;
  }
}
