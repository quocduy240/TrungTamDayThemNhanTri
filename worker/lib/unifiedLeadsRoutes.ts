import type { AuthUser, DatabaseState, Student, TrialLeadRecord, UserRole } from '../../src/types.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';
import { isWorkerRateLimited } from './security.ts';
import { verifyTurnstileToken } from './turnstile.ts';
import { publishRealtimeEvent } from './realtimeHub.ts';
import {
  createOrMergeUnifiedLead,
  getUnifiedLeadById,
  hashIpSha256,
  listUnifiedLeads,
  unifiedLeadToTrialLeadRecord,
  updateUnifiedLeadDetails,
  updateUnifiedLeadStatus,
} from './unifiedLeadsRepository.ts';
import { updateTrialLeadInState } from '../../src/lib/upgradeWorkflowEngine.ts';
import { buildDeterministicQrToken, generateSmartStudentCode } from '../../src/lib/smartCodeAndQr.ts';

export interface UnifiedLeadsRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  ctx?: WorkerExecutionContext;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
  saveState: (env: WorkerEnv, state: DatabaseState) => Promise<unknown>;
}

export async function mergeWorkspaceLeadsWithD1(
  env: WorkerEnv,
  legacyLeads: TrialLeadRecord[],
): Promise<TrialLeadRecord[]> {
  if (!env.DB) return legacyLeads || [];
  try {
    const d1Rows = await listUnifiedLeads(env.DB);
    const mappedD1 = d1Rows.map(unifiedLeadToTrialLeadRecord);
    const seen = new Set<string>(mappedD1.map((l) => l.trackingCode.toUpperCase()));
    const merged: TrialLeadRecord[] = [...mappedD1];
    for (const legacy of legacyLeads || []) {
      const code = String(legacy.trackingCode || '').toUpperCase();
      if (code && seen.has(code)) continue;
      merged.push(legacy);
    }
    return merged.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    );
  } catch {
    return legacyLeads || [];
  }
}

function createStudentFromUnifiedLead(
  db: DatabaseState,
  lead: {
    trackingCode: string;
    parentName: string;
    studentName: string;
    phone: string;
    grade: number;
    level: 'CAP_1' | 'CAP_2' | 'CAP_3';
    school: string;
    campus: 'CS1' | 'CS2';
    selectedSubjects: string[];
    hasBoarding: boolean;
    hasShuttle: boolean;
    annualPrepaid: boolean;
    peConflictNote: string;
  },
): Student {
  const fullName = (lead.studentName || lead.parentName || `Học sinh ${lead.trackingCode}`).trim();
  const centerClass = `Lớp ${lead.grade}A`;
  const code = generateSmartStudentCode(
    centerClass,
    (db.students || []).map((s) => s.code),
    { fallbackGrade: lead.grade },
  );
  const id = `st_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const packageType: Student['packageType'] =
    lead.level === 'CAP_3' ? 'PER_SUBJECT' : 'ALL_IN_ONE';
  const peMatch = String(lead.peConflictNote || '').match(/T([2-7])|th[ứu]\s*([2-7])/i);
  const peConflictDay = peMatch
    ? (`T${peMatch[1] || peMatch[2]}` as 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7')
    : undefined;

  const student: Student = {
    id,
    code,
    fullName,
    grade: lead.grade,
    level: lead.level,
    centerClass,
    school: lead.school || 'Đang cập nhật',
    schoolClass: `${lead.grade}A`,
    homeroomTeacher: '',
    room: lead.campus === 'CS2' ? 'Cơ sở 2' : 'Phòng 1',
    parentName: lead.parentName || fullName,
    parentPhone: lead.phone,
    parentZalo: lead.phone,
    packageType,
    hasBoarding: lead.hasBoarding,
    hasShuttle: lead.hasShuttle,
    annualPrepaid: lead.annualPrepaid,
    peConflictDay,
    enrolledSubjects:
      lead.selectedSubjects.length > 0 ? lead.selectedSubjects : ['Toán', 'Ngữ văn', 'Tiếng Anh'],
    status: 'ACTIVE',
    qrToken: buildDeterministicQrToken(id, code),
  };

  db.students = [student, ...(db.students || [])];
  return student;
}

export async function handleUnifiedLeadRoutes(
  params: UnifiedLeadsRouteContext,
): Promise<Response | null> {
  const {
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
    loadState,
    saveState,
  } = params;

  // 1. PUBLIC STEP 1: Create or merge lead directly in D1 `unified_leads` (zero nhantri_state overwrite)
  if (
    method === 'POST' &&
    (pathname === '/api/v1/public/register-unified' || pathname === '/api/v1/unified-leads')
  ) {
    if (isWorkerRateLimited(request, 'unified-lead', 8, 60_000)) {
      return json(
        {
          error:
            'Bạn gửi yêu cầu hơi nhanh. Vui lòng thử lại sau 1 phút hoặc nhắn Zalo 0383.884.575.',
        },
        429,
      );
    }

    const body = await readJson<Record<string, unknown>>();
    const turnstile = await verifyTurnstileToken(
      request,
      env,
      typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    );
    if (!turnstile.ok) {
      return json({ error: turnstile.message || 'Xác thực chống spam thất bại.' }, 403);
    }

    if (!env.DB) {
      return json({ error: 'Cơ sở dữ liệu D1 chưa được gắn kết.' }, 503);
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || 'edge';
    const ipHash = await hashIpSha256(clientIp);
    const result = await createOrMergeUnifiedLead(env.DB, {
      source: typeof body.source === 'string' ? body.source : 'LANDING_CTA',
      applicantRole: typeof body.applicantRole === 'string' ? body.applicantRole : 'PARENT',
      parentName: typeof body.parentName === 'string' ? body.parentName : undefined,
      studentName: typeof body.studentName === 'string' ? body.studentName : undefined,
      parentOrStudentName:
        typeof body.parentOrStudentName === 'string' ? body.parentOrStudentName : undefined,
      phone: typeof body.phone === 'string' ? body.phone : '',
      grade: Number(body.grade),
      level: typeof body.level === 'string' ? body.level : undefined,
      school: typeof body.school === 'string' ? body.school : undefined,
      campus: typeof body.campus === 'string' ? body.campus : undefined,
      courseId: typeof body.courseId === 'string' ? body.courseId : undefined,
      selectedSubjects: Array.isArray(body.selectedSubjects)
        ? (body.selectedSubjects as string[])
        : undefined,
      hasBoarding: Boolean(body.hasBoarding),
      hasShuttle: Boolean(body.hasShuttle),
      annualPrepaid: Boolean(body.annualPrepaid),
      siblingCount: Number(body.siblingCount || 1),
      estimatedMonthlyFee: Number(body.estimatedMonthlyFee || 0),
      estimatedTotalFee: Number(body.estimatedTotalFee || 0),
      preferredTestSlot:
        typeof body.preferredTestSlot === 'string' ? body.preferredTestSlot : undefined,
      peConflictNote: typeof body.peConflictNote === 'string' ? body.peConflictNote : undefined,
      note: typeof body.note === 'string' ? body.note : undefined,
      referralCode: typeof body.referralCode === 'string' ? body.referralCode : undefined,
      utmSource: typeof body.utmSource === 'string' ? body.utmSource : undefined,
      utmCampaign: typeof body.utmCampaign === 'string' ? body.utmCampaign : undefined,
      diagnosticSummary:
        typeof body.diagnosticSummary === 'string' ? body.diagnosticSummary : undefined,
      ipHash,
    });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    publishRealtimeEvent(
      env,
      {
        channel: 'notifications',
        type: 'NEW_LEAD',
        title: `Đăng ký mới ${result.lead.trackingCode} · Lớp ${result.lead.grade}`,
        detail: `${result.lead.parentName || result.lead.studentName} · ${result.lead.phone} (${result.lead.source})`,
        actor: result.lead.parentName || result.lead.studentName || 'Khách hàng',
      },
      ctx,
    );

    return json(
      {
        ok: true,
        lead: result.lead,
        trackingCode: result.lead.trackingCode,
        deduplicated: result.deduplicated,
      },
      result.deduplicated ? 200 : 201,
    );
  }

  // 2. PUBLIC STEP 2: Optional enrichment verified by 4 last digits of phone
  const patchStep2Match = pathname.match(/^\/api\/v1\/public\/register-unified\/([^/]+)$/);
  if (method === 'PATCH' && patchStep2Match) {
    if (isWorkerRateLimited(request, 'unified-lead-patch', 12, 60_000)) {
      return json({ error: 'Thao tác quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    if (!env.DB) {
      return json({ error: 'Cơ sở dữ liệu D1 chưa được gắn kết.' }, 503);
    }
    const trackingCode = decodeURIComponent(patchStep2Match[1]);
    const body = await readJson<Record<string, unknown>>();
    const result = await updateUnifiedLeadDetails(
      env.DB,
      trackingCode,
      String(body.phoneLast4 || ''),
      {
        school: typeof body.school === 'string' ? body.school : undefined,
        preferredTestSlot:
          typeof body.preferredTestSlot === 'string' ? body.preferredTestSlot : undefined,
        peConflictNote: typeof body.peConflictNote === 'string' ? body.peConflictNote : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
        studentName: typeof body.studentName === 'string' ? body.studentName : undefined,
      },
    );

    if (!result.ok) {
      return json({ error: result.error }, result.status);
    }

    return json({ ok: true, lead: result.lead });
  }

  // 3. CMS LIST LEADS (MANAGER+): Direct D1 read merged with legacy trialLeads
  if (method === 'GET' && pathname === '/api/v1/leads') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const statusFilter = url.searchParams.get('status') || undefined;
    const db = await loadState(env);
    const d1Leads = env.DB ? await listUnifiedLeads(env.DB, statusFilter) : [];
    const mappedD1 = d1Leads.map(unifiedLeadToTrialLeadRecord);
    const seen = new Set(mappedD1.map((l) => l.trackingCode.toUpperCase()));
    const legacyFiltered = (db.trialLeads || []).filter((l) => {
      if (seen.has(String(l.trackingCode || '').toUpperCase())) return false;
      if (statusFilter && statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      return true;
    });
    const merged = [...mappedD1, ...legacyFiltered].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    );
    return json({ leads: merged, unifiedLeads: d1Leads });
  }

  // 4. CMS UPDATE LEAD STATUS / CONVERT TO STUDENT (MANAGER+)
  const leadPatchMatch = pathname.match(/^\/api\/v1\/leads\/([^/]+)$/);
  if (method === 'PATCH' && leadPatchMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const leadId = decodeURIComponent(leadPatchMatch[1]);
    const body = await readJson<Record<string, unknown>>();

    if (env.DB) {
      const existingD1 = await getUnifiedLeadById(env.DB, leadId);
      if (existingD1) {
        if (body.convertToStudent === true && !existingD1.convertedStudentId) {
          const db = await loadState(env);
          const student = createStudentFromUnifiedLead(db, existingD1);
          await saveState(env, db);
          const updated = await updateUnifiedLeadStatus(env.DB, existingD1.id, {
            status: 'ENROLLED',
            note:
              typeof body.staffNote === 'string'
                ? body.staffNote
                : typeof body.note === 'string'
                  ? body.note
                  : existingD1.note,
            convertedStudentId: student.id,
          });
          return json({
            lead: unifiedLeadToTrialLeadRecord(updated || existingD1),
            unifiedLead: updated || existingD1,
            student,
          });
        }

        const updated = await updateUnifiedLeadStatus(env.DB, existingD1.id, {
          status: typeof body.status === 'string' ? body.status : undefined,
          note:
            typeof body.staffNote === 'string'
              ? body.staffNote
              : typeof body.note === 'string'
                ? body.note
                : undefined,
          convertedStudentId:
            typeof body.convertedStudentId === 'string' ? body.convertedStudentId : undefined,
        });
        if (updated) {
          return json({
            lead: unifiedLeadToTrialLeadRecord(updated),
            unifiedLead: updated,
          });
        }
      }
    }

    const db = await loadState(env);
    const result = updateTrialLeadInState(db, leadId, body || {}, user!.name);
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ lead: result.lead });
  }

  return null;
}
