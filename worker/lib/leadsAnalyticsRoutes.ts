import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import { ensureUnifiedLeadsTable } from './unifiedLeadsRepository.ts';
import type { WorkerEnv } from './types.ts';

export interface AnalyticsLeadRow {
  id: string;
  trackingCode: string;
  source: string;
  status: string;
  estimatedMonthlyFee: number;
  estimatedTotalFee: number;
  createdAt: string;
}

export interface AnalyticsAttributionRow {
  leadId: string;
  trackingCode: string;
  referralCode: string;
  utmSource: string;
  utmCampaign: string;
  createdAt: string;
}

export interface CroFunnelStageStat {
  key: 'NEW' | 'CONTACTED' | 'TEST_SCHEDULED' | 'ENROLLED' | 'ARCHIVED';
  label: string;
  count: number;
  rateFromTotalPct: number;
}

export interface CroSourcePerformanceRow {
  source: string;
  label: string;
  total: number;
  contacted: number;
  testScheduled: number;
  enrolled: number;
  enrollRatePct: number;
  estimatedMonthlyVnd: number;
}

export interface CroReferralLeaderRow {
  referralCode: string;
  totalReferred: number;
  testScheduledCount: number;
  enrolledCount: number;
  latestAt: string;
}

export interface CroFunnelAnalyticsPayload {
  ok: true;
  source: 'D1_SQL' | 'LOCAL_JSON' | 'STATE_FALLBACK';
  daysWindow: number;
  generatedAt: string;
  totals: {
    totalLeads: number;
    enrolledLeads: number;
    overallEnrollRatePct: number;
    totalReferredLeads: number;
    estimatedPipelineMonthlyVnd: number;
  };
  funnelStages: CroFunnelStageStat[];
  sourceBreakdown: CroSourcePerformanceRow[];
  topReferrals: CroReferralLeaderRow[];
}

export interface LeadsAnalyticsRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

const SOURCE_LABELS: Record<string, string> = {
  LANDING_CTA: 'CTA Trang chủ / Học thử',
  TUITION_ESTIMATOR: 'Dự toán học phí 30s',
  LIBRARY_EXAM_GATE: 'Kho đề thi trường Long Xuyên',
  DIAGNOSTIC_QUIZ: 'Khám lỗ hổng 5 phút (Quiz)',
  SCHEDULE_MATCHER: 'Xếp lịch chống trùng Thể dục',
  ARTICLE_CTA: 'Bài viết chuyên đề / Blog SEO',
  CLASSROOM_GATE: 'Cổng Lớp học',
};

const CANONICAL_SOURCES = [
  'LANDING_CTA',
  'TUITION_ESTIMATOR',
  'LIBRARY_EXAM_GATE',
  'DIAGNOSTIC_QUIZ',
  'SCHEDULE_MATCHER',
  'ARTICLE_CTA',
] as const;

function normalizeStageKey(raw: string): CroFunnelStageStat['key'] {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'ENROLLED') return 'ENROLLED';
  if (s === 'TEST_SCHEDULED' || s === 'TEST_BOOKED') return 'TEST_SCHEDULED';
  if (s === 'CONTACTED' || s === 'CALLED_ZALO') return 'CONTACTED';
  if (s === 'ARCHIVED') return 'ARCHIVED';
  return 'NEW';
}

function normalizeSourceKey(raw: string): string {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'LANDING_CTA';
  if (s.includes('EXAM') || s.includes('LIBRARY')) return 'LIBRARY_EXAM_GATE';
  if (s.includes('QUIZ') || s.includes('DIAGNOSTIC')) return 'DIAGNOSTIC_QUIZ';
  if (s.includes('SCHEDULE') || s.includes('MATCHER')) return 'SCHEDULE_MATCHER';
  if (s.includes('ESTIMAT')) return 'TUITION_ESTIMATOR';
  if (s.includes('ARTICLE') || s.includes('BLOG')) return 'ARTICLE_CTA';
  return s;
}

export function computeCroFunnelAnalytics(params: {
  leads: AnalyticsLeadRow[];
  attributions: AnalyticsAttributionRow[];
  daysWindow: number;
  source: CroFunnelAnalyticsPayload['source'];
}): CroFunnelAnalyticsPayload {
  const { leads, attributions, daysWindow, source } = params;
  const cutoffMs = daysWindow > 0 ? Date.now() - daysWindow * 24 * 60 * 60 * 1000 : 0;

  const filteredLeads = leads.filter((l) => {
    if (cutoffMs <= 0) return true;
    const ts = new Date(l.createdAt || 0).getTime();
    return !Number.isFinite(ts) || ts >= cutoffMs;
  });

  const leadMap = new Map<string, AnalyticsLeadRow>();
  for (const l of filteredLeads) {
    leadMap.set(l.id, l);
    if (l.trackingCode) leadMap.set(l.trackingCode, l);
  }

  const stageCounts: Record<CroFunnelStageStat['key'], number> = {
    NEW: 0,
    CONTACTED: 0,
    TEST_SCHEDULED: 0,
    ENROLLED: 0,
    ARCHIVED: 0,
  };

  const sourceMap = new Map<string, CroSourcePerformanceRow>();
  for (const key of CANONICAL_SOURCES) {
    sourceMap.set(key, {
      source: key,
      label: SOURCE_LABELS[key] || key,
      total: 0,
      contacted: 0,
      testScheduled: 0,
      enrolled: 0,
      enrollRatePct: 0,
      estimatedMonthlyVnd: 0,
    });
  }

  let estimatedPipelineMonthlyVnd = 0;

  for (const lead of filteredLeads) {
    const stage = normalizeStageKey(lead.status);
    stageCounts[stage] += 1;

    if (stage !== 'ARCHIVED') {
      estimatedPipelineMonthlyVnd += Number(lead.estimatedMonthlyFee || 0);
    }

    const srcKey = normalizeSourceKey(lead.source);
    if (!sourceMap.has(srcKey)) {
      sourceMap.set(srcKey, {
        source: srcKey,
        label: SOURCE_LABELS[srcKey] || srcKey,
        total: 0,
        contacted: 0,
        testScheduled: 0,
        enrolled: 0,
        enrollRatePct: 0,
        estimatedMonthlyVnd: 0,
      });
    }
    const row = sourceMap.get(srcKey)!;
    row.total += 1;
    row.estimatedMonthlyVnd += Number(lead.estimatedMonthlyFee || 0);
    if (stage === 'CONTACTED' || stage === 'TEST_SCHEDULED' || stage === 'ENROLLED') {
      row.contacted += 1;
    }
    if (stage === 'TEST_SCHEDULED' || stage === 'ENROLLED') {
      row.testScheduled += 1;
    }
    if (stage === 'ENROLLED') {
      row.enrolled += 1;
    }
  }

  const totalLeads = filteredLeads.length;
  const enrolledLeads = stageCounts.ENROLLED;

  const funnelStages: CroFunnelStageStat[] = [
    {
      key: 'NEW',
      label: 'Lead mới',
      count: stageCounts.NEW,
      rateFromTotalPct: totalLeads > 0 ? Math.round((stageCounts.NEW / totalLeads) * 1000) / 10 : 0,
    },
    {
      key: 'CONTACTED',
      label: 'Đã gọi / Zalo',
      count: stageCounts.CONTACTED,
      rateFromTotalPct:
        totalLeads > 0 ? Math.round((stageCounts.CONTACTED / totalLeads) * 1000) / 10 : 0,
    },
    {
      key: 'TEST_SCHEDULED',
      label: 'Đã hẹn test đầu vào',
      count: stageCounts.TEST_SCHEDULED,
      rateFromTotalPct:
        totalLeads > 0 ? Math.round((stageCounts.TEST_SCHEDULED / totalLeads) * 1000) / 10 : 0,
    },
    {
      key: 'ENROLLED',
      label: 'Đã nhập học',
      count: stageCounts.ENROLLED,
      rateFromTotalPct:
        totalLeads > 0 ? Math.round((stageCounts.ENROLLED / totalLeads) * 1000) / 10 : 0,
    },
    {
      key: 'ARCHIVED',
      label: 'Lưu trữ / Chưa phù hợp',
      count: stageCounts.ARCHIVED,
      rateFromTotalPct:
        totalLeads > 0 ? Math.round((stageCounts.ARCHIVED / totalLeads) * 1000) / 10 : 0,
    },
  ];

  const sourceBreakdown = Array.from(sourceMap.values())
    .map((r) => ({
      ...r,
      enrollRatePct: r.total > 0 ? Math.round((r.enrolled / r.total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.enrolled - a.enrolled || b.total - a.total);

  const referralMap = new Map<string, CroReferralLeaderRow>();
  let totalReferredLeads = 0;

  for (const attr of attributions) {
    const code = String(attr.referralCode || '').trim().toUpperCase();
    if (!code) continue;
    const matchedLead = leadMap.get(attr.leadId) || leadMap.get(attr.trackingCode);
    if (cutoffMs > 0) {
      const ts = new Date(matchedLead?.createdAt || attr.createdAt || 0).getTime();
      if (Number.isFinite(ts) && ts < cutoffMs) continue;
    }

    totalReferredLeads += 1;
    const existing = referralMap.get(code) || {
      referralCode: code,
      totalReferred: 0,
      testScheduledCount: 0,
      enrolledCount: 0,
      latestAt: attr.createdAt || '',
    };
    existing.totalReferred += 1;
    const st = normalizeStageKey(matchedLead?.status || '');
    if (st === 'TEST_SCHEDULED' || st === 'ENROLLED') existing.testScheduledCount += 1;
    if (st === 'ENROLLED') existing.enrolledCount += 1;
    if ((attr.createdAt || '') > existing.latestAt) {
      existing.latestAt = attr.createdAt || existing.latestAt;
    }
    referralMap.set(code, existing);
  }

  const topReferrals = Array.from(referralMap.values())
    .sort((a, b) => b.enrolledCount - a.enrolledCount || b.totalReferred - a.totalReferred)
    .slice(0, 20);

  return {
    ok: true,
    source,
    daysWindow,
    generatedAt: new Date().toISOString(),
    totals: {
      totalLeads,
      enrolledLeads,
      overallEnrollRatePct:
        totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 1000) / 10 : 0,
      totalReferredLeads,
      estimatedPipelineMonthlyVnd,
    },
    funnelStages,
    sourceBreakdown,
    topReferrals,
  };
}

interface RawUnifiedLeadAnalyticRow {
  id: string;
  tracking_code: string;
  source: string;
  status: string;
  estimated_monthly_fee: number;
  estimated_total_fee: number;
  created_at: string;
}

interface RawLeadAttrRow {
  lead_id: string;
  tracking_code: string;
  referral_code: string;
  utm_source: string;
  utm_campaign: string;
  created_at: string;
}

export async function handleLeadsAnalyticsRoutes(
  params: LeadsAnalyticsRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, requireRole, json, loadState } = params;

  if (method !== 'GET' || pathname !== '/api/v1/leads/analytics') return null;

  const denied = requireRole(['MANAGER']);
  if (denied) return denied;

  const rawDays = Number(url.searchParams.get('days') ?? 90);
  const daysWindow = Number.isFinite(rawDays) && rawDays >= 0 ? Math.min(365, Math.round(rawDays)) : 90;

  if (env.DB) {
    try {
      await ensureUnifiedLeadsTable(env.DB);
      const [leadRes, attrRes] = await Promise.all([
        env.DB.prepare(
          'SELECT id, tracking_code, source, status, estimated_monthly_fee, estimated_total_fee, created_at FROM unified_leads ORDER BY created_at DESC LIMIT 2000',
        ).all<RawUnifiedLeadAnalyticRow>(),
        env.DB.prepare(
          'SELECT lead_id, tracking_code, referral_code, utm_source, utm_campaign, created_at FROM lead_attributions ORDER BY created_at DESC LIMIT 2000',
        ).all<RawLeadAttrRow>(),
      ]);

      const d1Leads: AnalyticsLeadRow[] = (leadRes.results || []).map((r) => ({
        id: r.id,
        trackingCode: r.tracking_code || '',
        source: r.source || 'LANDING_CTA',
        status: r.status || 'NEW',
        estimatedMonthlyFee: Number(r.estimated_monthly_fee || 0),
        estimatedTotalFee: Number(r.estimated_total_fee || 0),
        createdAt: r.created_at || '',
      }));

      const d1Attrs: AnalyticsAttributionRow[] = (attrRes.results || []).map((r) => ({
        leadId: r.lead_id,
        trackingCode: r.tracking_code || '',
        referralCode: r.referral_code || '',
        utmSource: r.utm_source || '',
        utmCampaign: r.utm_campaign || '',
        createdAt: r.created_at || '',
      }));

      if (d1Leads.length > 0 || d1Attrs.length > 0) {
        return json(
          computeCroFunnelAnalytics({
            leads: d1Leads,
            attributions: d1Attrs,
            daysWindow,
            source: 'D1_SQL',
          }),
        );
      }
    } catch {
      // Fallback to state below
    }
  }

  const db = await loadState(env);
  const fallbackLeads: AnalyticsLeadRow[] = (db.trialLeads || []).map((l) => ({
    id: l.id,
    trackingCode: l.trackingCode || '',
    source: l.source || 'LANDING_CTA',
    status: l.status || 'NEW',
    estimatedMonthlyFee: Number(l.estimatedMonthlyFee || 0),
    estimatedTotalFee: Number(l.estimatedTotalFee || 0),
    createdAt: l.createdAt || '',
  }));

  return json(
    computeCroFunnelAnalytics({
      leads: fallbackLeads,
      attributions: [],
      daysWindow,
      source: 'STATE_FALLBACK',
    }),
  );
}
