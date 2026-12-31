import { beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseState } from '../src/types.ts';
import type { WorkerEnv } from '../worker/lib/types.ts';
import {
  buildWeakEtag,
  clearL1ResponsesByTags,
  coalesceInFlight,
  getL1BootstrapSnapshot,
  isEtagMatched,
  markRelationalSyncCompleted,
  matchThreeTierCache,
  resetThreeTierCacheForTests,
  setL1BootstrapSnapshot,
  shouldRunThrottledRelationalSync,
  storeThreeTierCache,
} from '../worker/lib/threeTierCache.ts';
import {
  buildCoursesGeoGraph,
  buildGeoRobotsTxt,
  buildLlmsFullTxt,
} from '../worker/lib/geoSeoBuilder.ts';
import {
  buildAllSocialShareLinks,
  buildSocialShareUrl,
  normalizeShareUrl,
} from '../src/lib/socialShareEngine.ts';

function makeMinimalState(studentCount = 1): DatabaseState {
  return {
    teachers: [],
    students: Array.from({ length: studentCount }, (_, i) => ({
      id: `st-${i + 1}`,
      name: `Học sinh ${i + 1}`,
      grade: 9,
      school: 'THCS Lý Thường Kiệt',
    })) as unknown as DatabaseState['students'],
    timetable: [],
    scores: [],
    attendance: [],
    tuition: [],
    tickets: [],
  } as unknown as DatabaseState;
}

describe('3-Tier Cache Coordinator & D1 Read/Write Guards', () => {
  beforeEach(() => {
    resetThreeTierCacheForTests();
  });

  it('serves L1 memory cache hits and 304 Not Modified on matching ETag', async () => {
    const env = {} as WorkerEnv;
    const req = new Request('https://daythemnhantri.com/api/v1/courses');
    const opts = {
      cacheKey: 'api:courses',
      tags: ['courses', 'bootstrap'],
      tagVersion: 'v2-test',
      browserMaxAgeSec: 60,
      edgeMaxAgeSec: 300,
      contentType: 'application/json; charset=utf-8',
    };

    const stored = await storeThreeTierCache(req, env, opts, JSON.stringify({ ok: true, count: 4 }));
    expect(stored.status).toBe(200);
    expect(stored.headers.get('X-Cache-Tier')).toBe('MISS');
    const etag = stored.headers.get('ETag') || '';
    expect(etag.startsWith('W/"v2-')).toBe(true);

    const l1Hit = await matchThreeTierCache(req, env, opts);
    expect(l1Hit).not.toBeNull();
    expect(l1Hit?.status).toBe(200);
    expect(l1Hit?.headers.get('X-Cache-Tier')).toBe('L1-MEMORY');

    const conditionalReq = new Request('https://daythemnhantri.com/api/v1/courses', {
      headers: { 'If-None-Match': etag },
    });
    const notModified = await matchThreeTierCache(conditionalReq, env, opts);
    expect(notModified?.status).toBe(304);
    expect(notModified?.headers.get('X-Cache-Tier')).toBe('L1-MEMORY');
  });

  it('invalidates tagged L1 entries and shared L1 bootstrap snapshot cleanly', async () => {
    const env = {} as WorkerEnv;
    const req = new Request('https://daythemnhantri.com/api/v1/courses');
    const opts = {
      cacheKey: 'api:courses',
      tags: ['courses', 'bootstrap'],
      tagVersion: 'v2-1',
      browserMaxAgeSec: 60,
      edgeMaxAgeSec: 300,
      contentType: 'application/json; charset=utf-8',
    };

    await storeThreeTierCache(req, env, opts, '{"ok":true}');
    setL1BootstrapSnapshot(7, '{"stateVersion":7}');
    expect(getL1BootstrapSnapshot()?.version).toBe(7);

    clearL1ResponsesByTags(['courses']);
    expect(getL1BootstrapSnapshot()).toBeNull();
    expect(await matchThreeTierCache(req, env, opts)).toBeNull();
  });

  it('coalesces concurrent single-flight callers into a single D1/KV load', async () => {
    let invocations = 0;
    const loader = async () => {
      invocations += 1;
      await new Promise((r) => setTimeout(r, 10));
      return { loaded: true };
    };

    const results = await Promise.all([
      coalesceInFlight('public-bootstrap-v2', loader),
      coalesceInFlight('public-bootstrap-v2', loader),
      coalesceInFlight('public-bootstrap-v2', loader),
      coalesceInFlight('public-bootstrap-v2', loader),
    ]);

    expect(invocations).toBe(1);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.loaded)).toBe(true);
  });

  it('throttles relational D1 sync when unchanged or inside cooldown window', () => {
    const stateA = makeMinimalState(2);
    const first = shouldRunThrottledRelationalSync(stateA, 180_000);
    expect(first.shouldRun).toBe(true);
    expect(first.reason).toBe('CHANGED_READY');
    markRelationalSyncCompleted(first.signature);

    const sameAgain = shouldRunThrottledRelationalSync(stateA, 180_000);
    expect(sameAgain.shouldRun).toBe(false);
    expect(sameAgain.reason).toBe('UNCHANGED');

    const stateB = makeMinimalState(3);
    const insideCooldown = shouldRunThrottledRelationalSync(stateB, 180_000);
    expect(insideCooldown.shouldRun).toBe(false);
    expect(insideCooldown.reason).toBe('COOLDOWN');
  });

  it('matches strong and weak ETag headers accurately', () => {
    const etag = buildWeakEtag('hello-world');
    const reqWeak = new Request('https://daythemnhantri.com/', {
      headers: { 'If-None-Match': etag },
    });
    const reqStrong = new Request('https://daythemnhantri.com/', {
      headers: { 'If-None-Match': etag.replace(/^W\//, '') },
    });
    expect(isEtagMatched(reqWeak, etag)).toBe(true);
    expect(isEtagMatched(reqStrong, etag)).toBe(true);
  });
});

describe('Site-Wide SEO & GEO Builders', () => {
  it('allows major search and generative AI crawlers in robots.txt while blocking private routes', () => {
    const robots = buildGeoRobotsTxt();
    expect(robots).toContain('User-agent: GPTBot');
    expect(robots).toContain('User-agent: PerplexityBot');
    expect(robots).toContain('User-agent: ClaudeBot');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap: https://daythemnhantri.com/sitemap.xml');
    expect(robots).toContain('Allow: /llms-full.txt');
  });

  it('builds a structured llms-full.txt dossier with courses, 6-pillar articles, and quality exams', () => {
    const txt = buildLlmsFullTxt({
      courses: [
        { id: 'c-thcs', title: 'Toán – Lý – Hóa THCS Trọn gói', grades: 'Lớp 6–9', priceLabel: '1.200.000đ/tháng' },
      ],
      articles: [
        { slug: 'thong-tu-29-va-nhom-nho', title: 'Thông tư 29 và mô hình nhóm nhỏ', summary: 'Giải pháp học thêm chuẩn quy định.', pillar: 1 },
        { slug: 'arduino-robotics-long-xuyen', title: 'Khóa Arduino Robotics Long Xuyên', summary: 'Lập trình phần cứng thực chiến.', pillar: 6 },
      ],
      exams: [
        {
          id: 'de-toan-9-lx',
          title: 'Đề kiểm tra Giữa học kỳ 1 Toán 9 Trường THCS Lý Thường Kiệt',
          subject: 'toan',
          grade: 9,
          duration_minutes: 90,
          total_questions: 22,
        },
      ],
    });
    expect(txt).toContain('Trụ cột A');
    expect(txt).toContain('Trụ cột F');
    expect(txt).toContain('https://daythemnhantri.com/bai-viet/thong-tu-29-va-nhom-nho');
    expect(txt).toContain('https://daythemnhantri.com/kho-de/de-toan-9-lx');
  });

  it('builds valid Course Schema.org JSON-LD graph for /khoa-hoc', () => {
    const graph = buildCoursesGeoGraph([
      { id: 'c-stem-1', title: 'Lập trình Phần mềm STEM', grades: 'Lớp 6–12', monthlyPrice: 850000 },
    ]);
    const json = JSON.stringify(graph);
    expect(json).toContain('"@type":"Course"');
    expect(json).toContain('"priceCurrency":"VND"');
    expect(json).toContain('"@type":"BreadcrumbList"');
  });
});

describe('1-Tap Social Sharing Engine', () => {
  it('blocks unsafe protocols and falls back to canonical origin', () => {
    expect(normalizeShareUrl('javascript:alert(1)')).toBe('https://daythemnhantri.com/');
    expect(normalizeShareUrl('data:text/html,<script>alert(1)</script>')).toBe(
      'https://daythemnhantri.com/',
    );
    expect(normalizeShareUrl('/bai-viet/thong-tu-29')).toBe(
      'https://daythemnhantri.com/bai-viet/thong-tu-29',
    );
  });

  it('generates encoded 1-tap share links for all 7 supported social platforms', () => {
    const payload = {
      title: 'Cẩm nang Thông tư 29 cho phụ huynh Long Xuyên',
      text: 'Hướng dẫn chọn lớp nhóm nhỏ 6–7 em.',
      url: 'https://daythemnhantri.com/bai-viet/thong-tu-29',
      hashtags: ['NhanTriLongXuyen', 'GDPT2018'],
    };

    const all = buildAllSocialShareLinks(payload);
    expect(all.map((x) => x.id)).toEqual([
      'zalo',
      'facebook',
      'messenger',
      'threads',
      'x',
      'telegram',
      'linkedin',
    ]);

    expect(buildSocialShareUrl('facebook', payload)).toContain('https://www.facebook.com/sharer/sharer.php?u=');
    expect(buildSocialShareUrl('facebook', payload)).toContain('utm_source%3Dfacebook');
    expect(buildSocialShareUrl('threads', payload)).toContain('https://www.threads.net/intent/post?text=');
    expect(buildSocialShareUrl('x', payload)).toContain('https://twitter.com/intent/tweet?text=');
    expect(buildSocialShareUrl('telegram', payload)).toContain('https://t.me/share/url?url=');
    expect(buildSocialShareUrl('linkedin', payload)).toContain('https://www.linkedin.com/sharing/share-offsite/?url=');
    expect(buildSocialShareUrl('zalo', payload)).toBe('https://chat.zalo.me/');
  });
});
