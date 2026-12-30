import type { EditorialArticle } from '../types.ts';
import { getArticlePhotoSet } from './articlePhotoSets.ts';

export type BrandPillarSet = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface BrandPillarGallerySpec {
  pillar: 1 | 2 | 3 | 4 | 5 | 6;
  set: BrandPillarSet;
  shortName: string;
  articleRange: string;
  masterFileName: string;
  masterR2Key: string;
  publicMasterUrl: string;
  localFallbackUrl: string;
  defaultCaption: string;
  croRole: string;
}

export const BRAND_PILLAR_GALLERY: Record<BrandPillarSet, BrandPillarGallerySpec> = {
  A: {
    pillar: 1,
    set: 'A',
    shortName: '1. Triết lý & Cai màn hình',
    articleRange: 'Bài 01–10',
    masterFileName: 'pillar-a-tap-trung-khong-man-hinh.webp',
    masterR2Key: 'public/brand-gallery/A/pillar-a-tap-trung-khong-man-hinh.webp',
    publicMasterUrl: '/api/media/brand-gallery/A/pillar-a-tap-trung-khong-man-hinh.webp',
    localFallbackUrl: '/assets/activities/classroom_review.jpg',
    defaultCaption:
      'Không gian học sâu không smartphone tại Trung Tâm Nhân Trí — nhóm nhỏ 6–7 học sinh có giáo viên kèm sát từng dòng vở, xóa nỗi lo xao nhãng.',
    croRole: 'Xóa nỗi lo con mất tập trung vì điện thoại, khẳng định mô hình sĩ số vàng',
  },
  B: {
    pillar: 2,
    set: 'B',
    shortName: '2. Nền tảng Tiểu học & Bán trú',
    articleRange: 'Bài 11–20',
    masterFileName: 'pillar-b-tieu-hoc-ren-nep-tu-hoc.webp',
    masterR2Key: 'public/brand-gallery/B/pillar-b-tieu-hoc-ren-nep-tu-hoc.webp',
    publicMasterUrl: '/api/media/brand-gallery/B/pillar-b-tieu-hoc-ren-nep-tu-hoc.webp',
    localFallbackUrl: '/assets/activities/primary_tutoring.jpg',
    defaultCaption:
      'Lớp Tiểu học rèn chữ, nếp tự học & kỹ năng sống chuẩn Thông tư 29/2024 kết hợp chăm sóc bán trú ân cần tại Long Xuyên.',
    croRole: 'Tạo cảm giác an toàn, ấm áp, đúng chuẩn pháp lý cho phụ huynh có con Lớp 1–5',
  },
  C: {
    pillar: 3,
    set: 'C',
    shortName: '3. Bộ môn & Luyện thi',
    articleRange: 'Bài 21–30',
    masterFileName: 'pillar-c-chuyen-de-hinh-hoc-luyen-thi.webp',
    masterR2Key: 'public/brand-gallery/C/pillar-c-chuyen-de-hinh-hoc-luyen-thi.webp',
    publicMasterUrl: '/api/media/brand-gallery/C/pillar-c-chuyen-de-hinh-hoc-luyen-thi.webp',
    localFallbackUrl: '/assets/activities/math_geometry.jpg',
    defaultCaption:
      'Giờ học chuyên đề Toán Hình học, KHTN & luyện thi Lớp 10 công lập / Chuyên Thoại Ngọc Hầu / ĐGNL cùng đội ngũ giáo viên bộ môn chuyên sâu.',
    croRole: 'Khẳng định năng lực chuyên môn sâu của đội ngũ giáo viên bộ môn',
  },
  D: {
    pillar: 4,
    set: 'D',
    shortName: '4. Chuyển đổi số Minh bạch',
    articleRange: 'D-01 – D-10',
    masterFileName: 'pillar-d-chuyen-doi-so-minh-bach.webp',
    masterR2Key: 'public/brand-gallery/D/pillar-d-chuyen-doi-so-minh-bach.webp',
    publicMasterUrl: '/api/media/brand-gallery/D/pillar-d-chuyen-doi-so-minh-bach.webp',
    localFallbackUrl: '/api/v1/media/articles/D-01-ai-trong-giao-duc-tro-ly-cua-thay-co-khong-phai-cong-cu-lam-bai-ho.svg',
    defaultCaption:
      'Sổ điểm Thông tư 22, SRS vá lỗ hổng, Hồ sơ năng lực QR & VietQR — phụ huynh nắm bắt tiến bộ của con trong 10 giây.',
    croRole: 'Chứng minh chuyển đổi số minh bạch Zero-LLM, theo sát từng lỗ hổng kiến thức',
  },
  E: {
    pillar: 5,
    set: 'E',
    shortName: '5. Văn hóa & Gia đình',
    articleRange: 'Bài 41–50',
    masterFileName: 'pillar-e-gia-dinh-dong-hanh-tien-bo.webp',
    masterR2Key: 'public/brand-gallery/E/pillar-e-gia-dinh-dong-hanh-tien-bo.webp',
    publicMasterUrl: '/api/media/brand-gallery/E/pillar-e-gia-dinh-dong-hanh-tien-bo.webp',
    localFallbackUrl: '/assets/activities/parent_connection.jpg',
    defaultCaption:
      'Thầy cô – Phụ huynh – Học sinh cùng đồng hành theo sát biểu đồ tiến bộ mỗi tháng trong văn hóa lớp học ấm áp tại Trung Tâm Nhân Trí.',
    croRole: 'Chạm cảm xúc tự hào của gia đình, thúc đẩy đăng ký học thử & giữ chỗ',
  },
  F: {
    pillar: 6,
    set: 'F',
    shortName: '6. Học liệu & Công nghệ Độc bản',
    articleRange: 'Bài 51–60',
    masterFileName: 'pillar-f-stem-arduino-robotics.webp',
    masterR2Key: 'public/brand-gallery/F/pillar-f-stem-arduino-robotics.webp',
    publicMasterUrl: '/api/media/brand-gallery/F/pillar-f-stem-arduino-robotics.webp',
    localFallbackUrl: '/assets/stem/arduino_robotics.jpg',
    defaultCaption:
      'Phòng Lab STEM Arduino – Robotics, Lập trình Phần mềm & Sáng tạo Video — điểm khác biệt độc bản trong Lộ trình Kép tại Long Xuyên.',
    croRole: 'Tạo điểm khác biệt độc bản tại Long Xuyên so với lớp dạy thêm truyền thống',
  },
};

export const BRAND_PILLAR_LIST: BrandPillarGallerySpec[] = [
  BRAND_PILLAR_GALLERY.A,
  BRAND_PILLAR_GALLERY.B,
  BRAND_PILLAR_GALLERY.C,
  BRAND_PILLAR_GALLERY.D,
  BRAND_PILLAR_GALLERY.E,
  BRAND_PILLAR_GALLERY.F,
];

export const BRAND_R2_KEY_REGEX =
  /^public\/brand-gallery\/(?:(articles)\/)?([A-F])\/([a-zA-Z0-9_-]{2,150}\.(?:webp|png|jpg|jpeg))$/;

export const BRAND_PUBLIC_PATH_REGEX =
  /^brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,150}\.(?:webp|png|jpg|jpeg))$/;

export function pillarIdToSet(pillar?: number): BrandPillarSet {
  switch (pillar) {
    case 1:
      return 'A';
    case 2:
      return 'B';
    case 3:
      return 'C';
    case 4:
      return 'D';
    case 5:
      return 'E';
    case 6:
      return 'F';
    default:
      return 'A';
  }
}

export function getBrandPillarSpec(pillarOrSet?: number | BrandPillarSet): BrandPillarGallerySpec {
  if (typeof pillarOrSet === 'string' && pillarOrSet in BRAND_PILLAR_GALLERY) {
    return BRAND_PILLAR_GALLERY[pillarOrSet as BrandPillarSet];
  }
  return BRAND_PILLAR_GALLERY[pillarIdToSet(typeof pillarOrSet === 'number' ? pillarOrSet : 1)];
}

/**
 * Converts a canonical R2 key (`public/brand-gallery/articles/A/A-01-slug.webp` or legacy
 * `public/brand-gallery/A/A-01.webp`) into its public Worker URL.
 */
export function r2KeyToPublicBrandUrl(r2Key?: string | null, pillar?: number): string {
  const trimmed = String(r2Key || '').trim();
  const match = trimmed.match(BRAND_R2_KEY_REGEX);
  if (match) {
    const isArticleSlot = match[1] === 'articles';
    const setLetter = match[2];
    const fileName = match[3];
    if (isArticleSlot) {
      return `/api/v1/media/articles/${fileName}`;
    }
    return `/api/media/brand-gallery/${setLetter}/${fileName}`;
  }
  return getBrandPillarSpec(pillar).publicMasterUrl;
}

/**
 * Resolves the best cover URL for an article using the 2-layer Zero-Duplication strategy:
 * - Layer 1: Exact 1-1 article R2 WebP URL (`/api/v1/media/articles/{code}-{slug}.webp`)
 * - Layer 2: Unique editorial magazine SVG fallback (`/api/v1/media/articles/{code}-{slug}.svg`)
 */
export function resolveArticleCoverDisplayUrl(article: {
  coverImageUrl?: string;
  coverR2Key?: string;
  coverCode?: string;
  slug?: string;
  pillar?: 1 | 2 | 3 | 4 | 5 | 6;
}): {
  primaryUrl: string;
  secondaryFallbackUrl?: string;
  fallbackUrl: string;
  pillarSpec: BrandPillarGallerySpec;
} {
  const pillarSpec = getBrandPillarSpec(article.pillar);
  const rawCover = String(article.coverImageUrl || '').trim();
  const r2Key = String(article.coverR2Key || '').trim();
  const isExplicitAdminUpload = rawCover.includes('?v=');

  const curatedPhotoSet = !isExplicitAdminUpload
    ? getArticlePhotoSet({
        articleCode: article.coverCode,
        slug: article.slug,
        coverImageUrl: rawCover,
        coverR2Key: r2Key,
      })
    : null;

  if (rawCover.startsWith('/api/v1/media/articles/')) {
    const svgFallback = rawCover.replace(/\.webp(?:\?.*)?$/i, '.svg');
    const resolvedSvg = svgFallback.endsWith('.svg') ? svgFallback : pillarSpec.localFallbackUrl;
    if (curatedPhotoSet) {
      return {
        primaryUrl: curatedPhotoSet.cover.url,
        secondaryFallbackUrl: curatedPhotoSet.cover.fallbackUrl,
        fallbackUrl: resolvedSvg,
        pillarSpec,
      };
    }
    return {
      primaryUrl: rawCover,
      fallbackUrl: resolvedSvg,
      pillarSpec,
    };
  }

  if (
    rawCover.startsWith('/api/media/') ||
    rawCover.startsWith('/media/') ||
    rawCover.startsWith('/api/v1/media/') ||
    rawCover.startsWith('https://') ||
    rawCover.startsWith('http://') ||
    rawCover.startsWith('data:image/')
  ) {
    return {
      primaryUrl: rawCover,
      secondaryFallbackUrl: curatedPhotoSet?.cover.fallbackUrl,
      fallbackUrl: pillarSpec.localFallbackUrl,
      pillarSpec,
    };
  }

  if (r2Key && BRAND_R2_KEY_REGEX.test(r2Key)) {
    const primary = r2KeyToPublicBrandUrl(r2Key, article.pillar);
    const svgFallback = primary.startsWith('/api/v1/media/articles/')
      ? primary.replace(/\.webp$/i, '.svg')
      : rawCover.startsWith('/assets/')
        ? rawCover
        : pillarSpec.localFallbackUrl;
    if (curatedPhotoSet) {
      return {
        primaryUrl: curatedPhotoSet.cover.url,
        secondaryFallbackUrl: curatedPhotoSet.cover.fallbackUrl,
        fallbackUrl: svgFallback,
        pillarSpec,
      };
    }
    return {
      primaryUrl: primary,
      fallbackUrl: svgFallback,
      pillarSpec,
    };
  }

  if (curatedPhotoSet) {
    return {
      primaryUrl: curatedPhotoSet.cover.url,
      secondaryFallbackUrl: curatedPhotoSet.cover.fallbackUrl,
      fallbackUrl: pillarSpec.localFallbackUrl,
      pillarSpec,
    };
  }

  return {
    primaryUrl: rawCover || pillarSpec.publicMasterUrl,
    fallbackUrl: pillarSpec.localFallbackUrl,
    pillarSpec,
  };
}

export interface CrossInsertImageSpec {
  set: BrandPillarSet;
  pillar: 1 | 2 | 3 | 4 | 5 | 6;
  imageUrl: string;
  fallbackUrl: string;
  label: string;
  caption: string;
  ctaLabel: string;
}

/**
 * Section 2 Conversion Cross-Insert Strategy (Layer 2 — injected between Section 2 and Section 3):
 * - Pillar 1 (01–10): A (deep focus) + cross E (family bond) or F (article 10 — mastering tech)
 * - Pillar 2 (11–20): B (primary TT29) + cross A (articles 16–20 — Grade 5->6 transition)
 * - Pillar 3 (21–30): C (math/exam prep) + cross D (articles 25, 28, 30 — AI gradebook gap tracking)
 * - Pillar 4 (31–40): D (AI gradebook) + cross E (articles 33, 39 — family reporting & pedagogy)
 * - Pillar 5 (41–50): E (family partnership) + cross A (art 41) / C (art 45)
 * - Pillar 6 (51–60): F (STEM/Robotics lab) + cross D (articles 51, 52, 57 — closed loop exam + AI + review)
 */
export function getCrossInsertConfigForArticle(
  article: Pick<EditorialArticle, 'pillar' | 'orderNum' | 'title' | 'brandCoverCode'>,
): CrossInsertImageSpec {
  const pillar = (article.pillar || 1) as 1 | 2 | 3 | 4 | 5 | 6;
  const num = Number(article.orderNum || 0);

  let targetSet: BrandPillarSet = pillarIdToSet(pillar);
  let caption = getBrandPillarSpec(pillar).defaultCaption;
  let ctaLabel = 'Dự toán 30s & Học thử miễn phí';

  if (pillar === 1) {
    if (num === 10) {
      targetSet = 'F';
      caption =
        'Chuyển hóa thời gian màn hình thành năng lực làm chủ công nghệ thực thụ tại phòng Lab STEM Nhân Trí — học sinh tự viết code và lắp ráp sản phẩm thật.';
      ctaLabel = 'Khám phá Lộ trình Công nghệ STEM';
    } else if (num % 2 === 0) {
      targetSet = 'E';
      caption =
        'Khi con có môi trường học sâu không smartphone ở nhóm 6–7 bạn, buổi tối của cả gia đình nhẹ nhàng hơn và phụ huynh theo sát tiến bộ minh bạch mỗi tuần.';
    } else {
      targetSet = 'A';
      caption =
        'Mô hình sĩ số vàng tối đa 6–7 học sinh/nhóm giúp giáo viên phát hiện ngay ánh mắt lúng túng của từng em để gỡ gốc kiến thức kịp thời.';
    }
  } else if (pillar === 2) {
    if (num >= 16 && num <= 20) {
      targetSet = 'A';
      caption =
        'Bước đệm chuyển cấp từ Lớp 5 lên Lớp 6 vững vàng nhờ thói quen tự soạn bài, tự kiểm tra vở và tập trung sâu không lệ thuộc điện thoại.';
    } else {
      targetSet = 'B';
      caption =
        'Rèn nếp tự học, chữ viết sạch đẹp và kỹ năng sống Tiểu học chuẩn Thông tư 29/2024 cùng dịch vụ bán trú, đưa rước an toàn tại Long Xuyên.';
    }
  } else if (pillar === 3) {
    if (num === 25 || num === 28 || num === 30) {
      targetSet = 'D';
      caption =
        'Mỗi bài kiểm tra luyện thi đều được cập nhật lên Học bạ Online để thầy cô khoanh vùng chính xác từng dạng bài hay mất điểm trước kỳ thi thật.';
      ctaLabel = 'Xem Học bạ Online & Dự toán lộ trình';
    } else {
      targetSet = 'C';
      caption =
        'Đội ngũ giáo viên bộ môn chuyên sâu đồng hành từ Toán Hình học, KHTN đến mục tiêu Tuyển sinh Lớp 10 công lập, Chuyên Thoại Ngọc Hầu & ĐGNL.';
    }
  } else if (pillar === 4) {
    if (num === 33 || num === 39) {
      targetSet = 'E';
      caption =
        'Báo cáo tiến bộ rõ ràng kết nối chặt chẽ giữa thầy cô và gia đình — công nghệ phục vụ sự minh bạch, giữ trọn chuẩn mực sư phạm tận tâm.';
    } else {
      targetSet = 'D';
      caption =
        'Học bạ Online & hệ thống theo dõi tiến độ đóng vai trò trợ lý cho thầy cô: phát hiện sớm môn chững điểm để tổ Trả kiểm bài kèm bù ngay trong tuần.';
    }
  } else if (pillar === 5) {
    if (num === 41) {
      targetSet = 'A';
      caption =
        'Ca Trả kiểm bài hằng ngày tại Trung Tâm Nhân Trí giúp học sinh hiểu chắc từng bài trước khi về nhà — không còn cảnh tối muộn phụ huynh phải ngồi kèm áp lực.';
    } else if (num === 45) {
      targetSet = 'C';
      caption =
        'Ôn thi khoa học theo lộ trình chia nhỏ từng tuần giúp học sinh giữ tâm lý vững vàng, nắm chắc kiến thức trọng tâm trước các kỳ kiểm tra quan trọng.';
    } else {
      targetSet = 'E';
      caption =
        'Sự tiến bộ bền vững bắt đầu từ sự đồng lòng giữa thầy cô, phụ huynh và niềm vui đến lớp mỗi ngày của học sinh tại 2 cơ sở Long Xuyên.';
    }
  } else {
    // Pillar 6
    if (num === 51 || num === 52 || num === 57) {
      targetSet = 'D';
      caption =
        'Vòng lặp học tập khép kín tại Nhân Trí: Kho Đề thi chuẩn & Bài soạn riêng → Học bạ Online chỉ rõ lỗi sai → Ca Trả bài kèm bù trực tiếp ngay buổi kế tiếp.';
      ctaLabel = 'Mở Kho Học liệu & Dự toán 30s';
    } else {
      targetSet = 'F';
      caption =
        'Lộ trình Kép độc bản tại Long Xuyên: vững điểm văn hóa trường chính đồng thời làm chủ Lập trình, Arduino – Robotics, Video số và Tin học nâng cao.';
      ctaLabel = 'Tính học phí Lộ trình Kép 30s';
    }
  }

  const spec = BRAND_PILLAR_GALLERY[targetSet];
  return {
    set: targetSet,
    pillar: spec.pillar,
    imageUrl: spec.publicMasterUrl,
    fallbackUrl: spec.localFallbackUrl,
    label: `${spec.shortName} · Bộ ${spec.set}`,
    caption,
    ctaLabel,
  };
}

/**
 * Deterministically splits sanitized article HTML right between Section 2 and Section 3
 * (before the 3rd `<h2>` heading, or mid-article if fewer than 3 `<h2>` headings exist)
 * so `<BrandedArticleImage variant="inline" />` renders natively as a React block in the exact CRO slot.
 */
export function splitArticleHtmlForInlineImage(sanitizedHtml: string): {
  beforeHtml: string;
  afterHtml: string;
} {
  const html = String(sanitizedHtml || '');
  if (!html.trim()) return { beforeHtml: '', afterHtml: '' };

  // Find all <h2 ...> opening tags
  const h2Matches: number[] = [];
  const h2Regex = /<h2\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = h2Regex.exec(html)) !== null) {
    h2Matches.push(m.index);
  }

  // Primary rule from guide: right between Section 2 and Section 3 (just before the 3rd <h2>)
  if (h2Matches.length >= 3) {
    const splitIdx = h2Matches[2];
    return {
      beforeHtml: html.slice(0, splitIdx),
      afterHtml: html.slice(splitIdx),
    };
  }

  // Fallback for shorter custom CMS articles with 2 headings: before the 2nd <h2>
  if (h2Matches.length === 2) {
    const splitIdx = h2Matches[1];
    return {
      beforeHtml: html.slice(0, splitIdx),
      afterHtml: html.slice(splitIdx),
    };
  }

  // Fallback for paragraph-only custom articles: after the 2nd closing </p> or </ul>
  const blockEndRegex = /<\/(?:p|ul|ol|blockquote)>/gi;
  const ends: number[] = [];
  while ((m = blockEndRegex.exec(html)) !== null) {
    ends.push(m.index + m[0].length);
  }
  if (ends.length >= 3) {
    const splitIdx = ends[Math.floor(ends.length / 2) - 1] || ends[1];
    return {
      beforeHtml: html.slice(0, splitIdx),
      afterHtml: html.slice(splitIdx),
    };
  }

  return { beforeHtml: html, afterHtml: '' };
}
