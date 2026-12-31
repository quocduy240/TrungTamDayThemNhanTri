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
const JUNK_EXAM_TITLE_REGEX = /^(test|demo|sample|nhap|de_mau|de-tham-khao-on-tap-thi-tn-2027cx)/i;
const UNACCENTED_EXAM_PREFIX_REGEX = /^(de\s+(kscl|thi|on|kiem\s+tra|mau)|phieu\s+bai\s+tap)\b/i;
const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function isPublicGeoQualityExam(exam: GeoExamSummary): boolean {
  const title = String(exam.custom_title || exam.title || '').trim();
  if (title.length < 12) return false;
  if (JUNK_EXAM_TITLE_REGEX.test(title)) return false;
  if (UNACCENTED_EXAM_PREFIX_REGEX.test(title)) return false;
  if ((title.match(/_/g) || []).length > 2) return false;
  const questionCount = Number(exam.total_questions || 0);
  const durationMinutes = Number(exam.duration_minutes || 0);
  if (!Number.isFinite(questionCount) || questionCount < 5) return false;
  if (!Number.isFinite(durationMinutes) || durationMinutes < 10) return false;

  const distinctAccentedWords = new Set(
    title
      .split(/\s+/)
      .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase())
      .filter((w) => w.length > 0 && VIETNAMESE_DIACRITIC_REGEX.test(w)),
  );
  if (distinctAccentedWords.size < 2) return false;
  return true;
}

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
  const aiAgents = [
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Claude-Web',
    'Google-Extended',
    'Applebot-Extended',
  ];
  const aiBlock = (agent: string) =>
    [
      `User-agent: ${agent}`,
      'Allow: /',
      'Allow: /bai-viet/',
      'Allow: /khoa-hoc/',
      'Allow: /kho-de/',
      'Allow: /llms.txt',
      'Allow: /llms-full.txt',
      'Disallow: /api/',
      'Disallow: /cms',
      'Disallow: /admin',
      '',
    ].join('\n');
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /bai-viet/',
    'Allow: /khoa-hoc/',
    'Allow: /kho-de/',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Disallow: /api/',
    'Disallow: /cms',
    'Disallow: /admin',
    '',
    ...aiAgents.map(aiBlock),
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildLlmsTxt(params: {
  exams: GeoExamSummary[];
  articleSlugs?: Array<{ slug: string; title: string; pillar?: number }>;
  hotline?: string;
  campuses?: string[];
}): string {
  const hotline = params.hotline || '0383.88.45.75 (Cô Mẫn)';
  const campuses =
    params.campuses && params.campuses.length > 0
      ? params.campuses
      : [
          'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
          'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
        ];
  const lines: string[] = [
    '# Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
    '> "Trao tri thức – Gửi yêu thương" | Long Xuyên, An Giang | https://daythemnhantri.com',
    '',
    '## Tổng quan thực thể',
    `- Cơ sở hoạt động: ${campuses.join(' | ')}`,
    `- Hotline / Zalo học vụ: ${hotline} · Email: trungtamnhantri.lxag@gmail.com`,
    '- Lĩnh vực: Dạy thêm văn hóa GDPT 2018 (Tiểu học Thông tư 29, THCS trọn gói có bán trú/đưa rước, THPT luyện thi & ĐGNL), khung Trả bài kèm sát miễn phí và 4 khóa Công nghệ STEM Độc bản.',
    '- Bản đầy đủ cho công cụ tìm kiếm AI (GEO): https://daythemnhantri.com/llms-full.txt',
    '',
    '## Các trang công khai chính',
    `- [Trang chủ & Cổng học vụ Nhân Trí](${SITE_URL}/)`,
    `- [Danh mục Khóa học & Biểu phí công khai](${SITE_URL}/khoa-hoc)`,
    `- [Kho Đề Thi & Luyện Tập Chuẩn BGD 2025](${SITE_URL}/kho-de)`,
    `- [Sơ đồ trang XML Sitemap](${SITE_URL}/sitemap.xml)`,
    '',
    '## Kho đề luyện tập công khai (practice)',
  ];
  const qualityExams = params.exams.filter(isPublicGeoQualityExam).slice(0, 50);
  for (const exam of qualityExams) {
    const displayTitle = exam.custom_title || exam.title;
    const gradeLabel = exam.grade ? `Lớp ${exam.grade}` : '';
    lines.push(
      `- [${displayTitle}](${SITE_URL}/kho-de/${encodeURIComponent(exam.id)}): Môn ${formatSubjectName(exam.subject)} ${gradeLabel}, ${exam.total_questions || 0} câu, ${exam.duration_minutes || 90} phút.`,
    );
  }
  if (params.articleSlugs && params.articleSlugs.length > 0) {
    lines.push('', '## Thư viện Kiến thức & Cẩm nang Giáo dục (60 bài viết chuẩn hóa)');
    for (const art of params.articleSlugs.slice(0, 60)) {
      lines.push(`- [${art.title}](${SITE_URL}/bai-viet/${encodeURIComponent(art.slug)})`);
    }
  }
  return lines.join('\n');
}

export interface GeoCourseSummary {
  id: string;
  title: string;
  grades?: string;
  level?: string;
  priceLabel?: string;
  monthlyPrice?: number;
  description?: string;
}

export function buildLlmsFullTxt(params: {
  exams: GeoExamSummary[];
  articles: Array<{ slug: string; title: string; summary?: string; pillar?: number }>;
  courses?: GeoCourseSummary[];
  hotline?: string;
  campuses?: string[];
}): string {
  const hotline = params.hotline || '0383.88.45.75 (Cô Mẫn)';
  const campuses =
    params.campuses && params.campuses.length > 0
      ? params.campuses
      : [
          'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
          'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
        ];
  const pillarNames: Record<number, string> = {
    1: 'Trụ cột A — Chiến lược Giáo dục & Quy chế GDPT 2018 / Thông tư 29',
    2: 'Trụ cột B — Lộ trình Tiểu học (Lớp 1–5) & Rèn nền tảng',
    3: 'Trụ cột C — Lộ trình THCS (Lớp 6–9) & Ôn thi vào Lớp 10 Long Xuyên',
    4: 'Trụ cột D — Lộ trình THPT (Lớp 10–12), Tốt nghiệp & ĐGNL',
    5: 'Trụ cột E — Đồng hành Phụ huynh, Tâm lý Học đường & Kỷ luật Tự học',
    6: 'Trụ cột F — Hệ sinh thái Công nghệ STEM Độc bản & Học tập Số',
  };

  const lines: string[] = [
    '# HỒ SƠ DỮ LIỆU ĐẦY ĐỦ (GEO) — TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
    '> Website chính thức: https://daythemnhantri.com | Long Xuyên, An Giang',
    '',
    '## 1. Thông tin pháp lý & Cơ sở vật chất',
    '- Tên chính thức: Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
    '- Phương châm: "Trao tri thức – Gửi yêu thương" · "Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình"',
    ...campuses.map((c) => `- ${c}`),
    `- Hotline / Zalo học vụ: ${hotline}`,
    '- Email liên hệ: trungtamnhantri.lxag@gmail.com',
    '- Sĩ số chuẩn: Nhóm nhỏ tối đa 6–7 học sinh/lớp, có khung Trả bài buổi tối kèm bù miễn phí.',
    '',
    '## 2. Chương trình đào tạo & Khóa học nổi bật',
  ];

  const courses = (params.courses || []).slice(0, 20);
  if (courses.length > 0) {
    for (const c of courses) {
      const feeText = c.priceLabel || (c.monthlyPrice ? `${c.monthlyPrice.toLocaleString('vi-VN')}đ/tháng` : 'Biểu phí minh bạch');
      lines.push(`- **${c.title}** (${c.grades || 'Phổ thông'} · ${feeText}): ${c.description || 'Chương trình chuẩn GDPT 2018 tại Nhân Trí Long Xuyên.'}`);
    }
  } else {
    lines.push(
      '- Tiểu học (Lớp 1–5): Kèm rèn chữ, Toán – Tiếng Việt, kỹ năng tự học tuân thủ Thông tư 29.',
      '- THCS Trọn gói (Lớp 6–9): Soạn bài, Trả bài, ôn thi vào Lớp 10 (có bán trú & xe đưa rước).',
      '- THPT Chuyên sâu (Lớp 10–12): Luyện thi 6 môn cốt lõi & Đánh giá Năng lực ĐHQG.',
      '- 4 Khóa STEM Độc bản: Lập trình Phần mềm, Arduino – Robotics, Tin học Nâng cao, Sáng tạo Video Số.',
    );
  }

  lines.push('', '## 3. Thư viện Kiến thức 60 Bài viết Chuyên môn (6 Trụ cột A–F)');
  for (let p = 1; p <= 6; p += 1) {
    const group = params.articles.filter((a) => (a.pillar || 1) === p);
    if (group.length === 0) continue;
    lines.push('', `### ${pillarNames[p]}`);
    for (const art of group) {
      const summary = art.summary ? ` — ${art.summary.slice(0, 140)}` : '';
      lines.push(`- [${art.title}](${SITE_URL}/bai-viet/${encodeURIComponent(art.slug)})${summary}`);
    }
  }

  const qualityExams = params.exams.filter(isPublicGeoQualityExam).slice(0, 50);
  if (qualityExams.length > 0) {
    lines.push('', '## 4. Ngân hàng Đề luyện tập Công khai chuẩn BGD 2025');
    for (const exam of qualityExams) {
      const displayTitle = exam.custom_title || exam.title;
      const gradeLabel = exam.grade ? `Lớp ${exam.grade}` : 'Phổ thông';
      lines.push(
        `- [${displayTitle}](${SITE_URL}/kho-de/${encodeURIComponent(exam.id)}): ${formatSubjectName(exam.subject)} ${gradeLabel} (${exam.total_questions || 0} câu, ${exam.duration_minutes || 90} phút).`,
      );
    }
  }

  return lines.join('\n');
}

export function buildCoursesGeoGraph(courses: GeoCourseSummary[]): unknown[] {
  const pageUrl = `${SITE_URL}/khoa-hoc`;
  const list = courses.slice(0, 20);
  return [
    {
      '@type': 'EducationalOrganization',
      '@id': ORG_ID,
      name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      url: SITE_URL,
      telephone: '+84-383-884-575',
      address: [
        { '@type': 'PostalAddress', streetAddress: '35 Lý Thường Kiệt', addressLocality: 'Long Xuyên', addressRegion: 'An Giang', addressCountry: 'VN' },
        { '@type': 'PostalAddress', streetAddress: '80B Lê Lợi', addressLocality: 'Long Xuyên', addressRegion: 'An Giang', addressCountry: 'VN' },
      ],
    },
    {
      '@type': 'CollectionPage',
      '@id': `${pageUrl}#collection`,
      url: pageUrl,
      name: 'Khóa học & Biểu phí 3 Cấp Văn hóa · 4 Khóa STEM Độc bản | Trung Tâm Nhân Trí',
      inLanguage: 'vi-VN',
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: list.length,
        itemListElement: list.map((c, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'Course',
            name: c.title,
            description: c.description || `Khóa học ${c.title} (${c.grades || 'GDPT 2018'}) tại Trung Tâm Nhân Trí Long Xuyên.`,
            provider: { '@id': ORG_ID },
            educationalLevel: c.grades || 'Phổ thông',
            ...(typeof c.monthlyPrice === 'number' && c.monthlyPrice > 0
              ? {
                  offers: {
                    '@type': 'Offer',
                    price: String(c.monthlyPrice),
                    priceCurrency: 'VND',
                    availability: 'https://schema.org/InStock',
                  },
                }
              : {}),
          },
        })),
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Khóa học & Biểu phí', item: pageUrl },
      ],
    },
  ];
}

export function buildCoursesGeoHtml(courses: GeoCourseSummary[]): string {
  const items = courses
    .slice(0, 16)
    .map((c) => {
      const meta = [c.grades, c.priceLabel].filter(Boolean).join(' · ');
      return `<article style="border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#fff"><h2 style="margin:0 0 6px;font-size:17px;font-weight:700;color:#0f172a">${escapeHtml(c.title)}</h2><p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#1e3a8a">${escapeHtml(meta)}</p><p style="margin:0;font-size:14px;color:#334155">${escapeHtml(c.description || 'Chương trình chuẩn GDPT 2018 nhóm nhỏ 6–7 học sinh kèm Trả bài miễn phí tại Long Xuyên.')}</p></article>`;
    })
    .join('\n');
  return `<main data-edge-seo="courses" style="max-width:880px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><header><h1>Khóa học &amp; Biểu phí 3 Cấp Văn hóa · 4 Khóa STEM Độc bản</h1><p>Trung Tâm Dạy Thêm Học Thêm Nhân Trí Long Xuyên (35 Lý Thường Kiệt &amp; 80B Lê Lợi) công khai học phí minh bạch, nhóm nhỏ 6–7 học sinh, kèm khung Trả bài buổi tối miễn phí.</p></header><section style="display:grid;gap:12px;margin-top:18px">${items}</section><nav style="margin-top:20px;font-size:14px"><a href="/">Trang chủ</a> · <a href="/kho-de">Kho đề thi</a> · <a href="/llms.txt">Hồ sơ GEO</a></nav></main>`;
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
        { '@type': 'ListItem', position: 2, name: 'Kho đề luyện tập', item: `${SITE_URL}/kho-de` },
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
  return `<main data-edge-seo="exam" style="max-width:768px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><article><header><p>Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Long Xuyên, An Giang · ${escapeHtml(subjectName)} ${escapeHtml(gradeLabel)}</p><h1>${escapeHtml(displayTitle)}</h1><p>Đề luyện tập công khai gồm ${Number(exam.total_questions || 0)} câu trong ${Number(exam.duration_minutes || 90)} phút theo cấu trúc 3 phần chuẩn BGD 2025 (Trắc nghiệm nhiều lựa chọn, Đúng/Sai lũy tiến và Trả lời ngắn). Học sinh có thể làm bài trực tiếp kèm bảng nháp số, 3 máy tính chuẩn Quốc gia và phân tích lỗ hổng kiến thức trên daythemnhantri.com.</p></header>${buildExamTopicMatrixHtml(exam)}<p><a href="${SITE_URL}/kho-de">Mở Kho Đề Thi Nhân Trí để luyện tập trực tuyến</a></p></article></main>`;
}

export function buildKhoDeDirectoryGraph(exams: GeoExamSummary[]): unknown[] {
  const qualityExams = exams.filter(isPublicGeoQualityExam).slice(0, 30);
  const directoryUrl = `${SITE_URL}/kho-de`;
  return [
    {
      '@type': 'EducationalOrganization',
      '@id': ORG_ID,
      name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      url: SITE_URL,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Long Xuyên',
        addressRegion: 'An Giang',
        addressCountry: 'VN',
      },
    },
    {
      '@type': 'CollectionPage',
      '@id': `${directoryUrl}#collection`,
      url: directoryUrl,
      name: 'Kho Đề Thi & Luyện Tập Chuẩn BGD 2025 (GDPT 2018) | Trung Tâm Nhân Trí',
      description:
        'Ngân hàng đề thi và luyện tập miễn phí chuẩn cấu trúc 3 phần (MCQ, Đúng/Sai lũy tiến, Trả lời ngắn) tại Long Xuyên, An Giang.',
      isPartOf: { '@type': 'WebSite', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', url: SITE_URL },
      publisher: { '@id': ORG_ID },
      mainEntity: {
        '@type': 'ItemList',
        name: 'Danh sách đề luyện tập tiêu biểu chuẩn BGD 2025',
        numberOfItems: qualityExams.length,
        itemListElement: qualityExams.map((exam, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: exam.custom_title || exam.title,
          url: `${SITE_URL}/kho-de/${encodeURIComponent(exam.id)}`,
        })),
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Kho Đề Thi & Luyện Tập', item: directoryUrl },
      ],
    },
  ];
}

export function buildKhoDeDirectoryHtml(exams: GeoExamSummary[]): string {
  const qualityExams = exams.filter(isPublicGeoQualityExam).slice(0, 30);
  const listItems = qualityExams
    .map((exam) => {
      const displayTitle = exam.custom_title || exam.title;
      const subjectName = formatSubjectName(exam.subject);
      const gradeLabel = exam.grade ? `Lớp ${exam.grade}` : 'Phổ thông';
      const qCount = Number(exam.total_questions || 0);
      const duration = Number(exam.duration_minutes || 90);
      return `<li><a href="/kho-de/${encodeURIComponent(exam.id)}">${escapeHtml(displayTitle)}</a> — ${escapeHtml(subjectName)} ${escapeHtml(gradeLabel)} (${qCount} câu, ${duration} phút)</li>`;
    })
    .join('\n');

  return `<main id="seo-ssr-kho-de" data-edge-seo="kho-de" style="max-width:860px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><header><p>Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Long Xuyên, An Giang</p><h1>Kho Đề Thi &amp; Luyện Tập Chuẩn BGD 2025 (GDPT 2018)</h1><p>Hệ thống đề thi luyện tập trực tuyến miễn phí theo cấu trúc 3 phần chuẩn BGD 2025 (Trắc nghiệm nhiều lựa chọn MCQ, Đúng/Sai lũy tiến và Trả lời ngắn), kèm ma trận kiến thức YCCĐ, bảng nháp số và chấm điểm tự động tại Long Xuyên.</p></header><section aria-label="Danh sách đề luyện tập công khai"><h2>Đề luyện tập tiêu biểu (${qualityExams.length} đề)</h2><ol>${listItems || '<li>Đang cập nhật kho đề luyện tập chuẩn BGD 2025.</li>'}</ol></section><noscript><p>Bật JavaScript để làm bài trực tuyến có đồng hồ đếm ngược, bảng nháp số và chấm điểm tự động.</p></noscript></main>`;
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
