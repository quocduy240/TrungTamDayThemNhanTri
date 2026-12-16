import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { EducationLevel, TrialLeadRecord, UnifiedLeadRecord } from '../src/types.ts';
import {
  inferLevelFromGrade,
  normalizeUnifiedStatus,
  normalizeVnPhone10,
  unifiedLeadToTrialLeadRecord,
  type UnifiedLeadCreateInput,
  type UnifiedLeadDetailsPatch,
} from '../worker/lib/unifiedLeadsRepository.ts';

const LEADS_FILE_PATH = path.resolve(process.cwd(), 'data', 'unified-leads.json');
const ATTRIBUTIONS_FILE_PATH = path.resolve(process.cwd(), 'data', 'lead-attributions.json');

interface LocalLeadAttribution {
  leadId: string;
  trackingCode: string;
  referralCode: string;
  utmSource: string;
  utmCampaign: string;
  diagnosticSummary: string;
  createdAt: string;
}

function saveLocalAttribution(entry: LocalLeadAttribution): void {
  if (!entry.referralCode && !entry.utmSource && !entry.utmCampaign && !entry.diagnosticSummary) {
    return;
  }
  try {
    const dir = path.dirname(ATTRIBUTIONS_FILE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    let list: LocalLeadAttribution[] = [];
    if (fs.existsSync(ATTRIBUTIONS_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(ATTRIBUTIONS_FILE_PATH, 'utf8'));
      if (Array.isArray(parsed)) list = parsed as LocalLeadAttribution[];
    }
    const idx = list.findIndex((a) => a.leadId === entry.leadId);
    if (idx >= 0) {
      const cur = list[idx];
      list[idx] = {
        ...cur,
        referralCode: entry.referralCode || cur.referralCode,
        utmSource: entry.utmSource || cur.utmSource,
        utmCampaign: entry.utmCampaign || cur.utmCampaign,
        diagnosticSummary: entry.diagnosticSummary || cur.diagnosticSummary,
      };
    } else {
      list.unshift(entry);
    }
    const tmpPath = `${ATTRIBUTIONS_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(list.slice(0, 500), null, 2), 'utf8');
    fs.renameSync(tmpPath, ATTRIBUTIONS_FILE_PATH);
  } catch {
    // Non-blocking local attribution write
  }
}

function readLocalLeads(): UnifiedLeadRecord[] {
  try {
    if (!fs.existsSync(LEADS_FILE_PATH)) return [];
    const raw = fs.readFileSync(LEADS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnifiedLeadRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalLeads(leads: UnifiedLeadRecord[]): void {
  const dir = path.dirname(LEADS_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${LEADS_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(leads.slice(0, 500), null, 2), 'utf8');
  fs.renameSync(tmpPath, LEADS_FILE_PATH);
}

function generateLocalTrackingCode(existing: UnifiedLeadRecord[]): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const taken = new Set(existing.map((l) => l.trackingCode));
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    const candidate = `DK-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `DK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function createOrMergeLocalUnifiedLead(
  input: UnifiedLeadCreateInput,
): { ok: true; lead: UnifiedLeadRecord; deduplicated: boolean } | { ok: false; error: string } {
  const phoneCheck = normalizeVnPhone10(input.phone);
  if (!phoneCheck.ok) return phoneCheck;

  const combinedName = String(
    input.parentName || input.parentOrStudentName || input.studentName || '',
  )
    .trim()
    .slice(0, 120);
  if (combinedName.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập Họ tên Phụ huynh hoặc Học sinh (tối thiểu 2 ký tự).',
    };
  }

  const rawGrade = Number(input.grade);
  const grade = Number.isFinite(rawGrade) ? Math.min(12, Math.max(1, Math.round(rawGrade))) : 6;
  const level: EducationLevel = inferLevelFromGrade(grade, input.level);
  const applicantRole =
    String(input.applicantRole || 'PARENT').toUpperCase() === 'STUDENT' ? 'STUDENT' : 'PARENT';
  const parentName = String(
    input.parentName || (applicantRole === 'PARENT' ? combinedName : ''),
  )
    .trim()
    .slice(0, 120);
  const studentName = String(
    input.studentName || (applicantRole === 'STUDENT' ? combinedName : ''),
  )
    .trim()
    .slice(0, 120);
  const clampFee = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(500_000_000, Math.round(n)) : 0;
  };
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const leads = readLocalLeads();

  const dedupIdx = leads.findIndex(
    (l) =>
      l.phoneDigits === phoneCheck.digits &&
      l.grade === grade &&
      now - new Date(l.createdAt).getTime() <= 10 * 60_000,
  );

  if (dedupIdx >= 0) {
    const cur = leads[dedupIdx];
    const updated: UnifiedLeadRecord = {
      ...cur,
      source: String(input.source || cur.source || 'LANDING_CTA').slice(0, 48),
      applicantRole,
      parentName: parentName || cur.parentName,
      studentName: studentName || cur.studentName,
      phone: phoneCheck.display,
      level,
      school: String(input.school || cur.school || '').trim().slice(0, 140),
      campus: String(input.campus || cur.campus || 'CS1').toUpperCase() === 'CS2' ? 'CS2' : 'CS1',
      courseId: String(input.courseId || cur.courseId || '').trim().slice(0, 64),
      selectedSubjects:
        Array.isArray(input.selectedSubjects) && input.selectedSubjects.length > 0
          ? input.selectedSubjects.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
          : cur.selectedSubjects,
      hasBoarding: Boolean(input.hasBoarding) || cur.hasBoarding,
      hasShuttle: Boolean(input.hasShuttle) || cur.hasShuttle,
      annualPrepaid: Boolean(input.annualPrepaid) || cur.annualPrepaid,
      siblingCount: Math.max(
        cur.siblingCount || 1,
        Math.min(6, Math.max(1, Math.round(Number(input.siblingCount || 1) || 1))),
      ),
      estimatedMonthlyFee:
        clampFee(input.estimatedMonthlyFee) > 0
          ? clampFee(input.estimatedMonthlyFee)
          : cur.estimatedMonthlyFee,
      estimatedTotalFee:
        clampFee(input.estimatedTotalFee) > 0
          ? clampFee(input.estimatedTotalFee)
          : cur.estimatedTotalFee,
      preferredTestSlot: String(input.preferredTestSlot || cur.preferredTestSlot || '')
        .trim()
        .slice(0, 80),
      peConflictNote: String(input.peConflictNote || cur.peConflictNote || '')
        .trim()
        .slice(0, 240),
      note: String(input.note || cur.note || '').trim().slice(0, 400),
      updatedAt: nowIso,
    };
    leads[dedupIdx] = updated;
    writeLocalLeads(leads);
    saveLocalAttribution({
      leadId: updated.id,
      trackingCode: updated.trackingCode,
      referralCode: String(input.referralCode || '').trim().toUpperCase().slice(0, 32),
      utmSource: String(input.utmSource || '').trim().slice(0, 64),
      utmCampaign: String(input.utmCampaign || '').trim().slice(0, 80),
      diagnosticSummary: String(input.diagnosticSummary || '').trim().slice(0, 500),
      createdAt: nowIso,
    });
    return { ok: true, lead: updated, deduplicated: true };
  }

  const created: UnifiedLeadRecord = {
    id: `ul_${crypto.randomBytes(7).toString('hex')}`,
    trackingCode: generateLocalTrackingCode(leads),
    source: String(input.source || 'LANDING_CTA').trim().slice(0, 48) || 'LANDING_CTA',
    applicantRole,
    parentName: parentName || combinedName,
    studentName,
    phone: phoneCheck.display,
    phoneDigits: phoneCheck.digits,
    grade,
    level,
    school: String(input.school || '').trim().slice(0, 140),
    campus: String(input.campus || 'CS1').toUpperCase() === 'CS2' ? 'CS2' : 'CS1',
    courseId: String(input.courseId || '').trim().slice(0, 64),
    selectedSubjects: Array.isArray(input.selectedSubjects)
      ? input.selectedSubjects.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
      : [],
    hasBoarding: Boolean(input.hasBoarding),
    hasShuttle: Boolean(input.hasShuttle),
    annualPrepaid: Boolean(input.annualPrepaid),
    siblingCount: Math.min(6, Math.max(1, Math.round(Number(input.siblingCount || 1) || 1))),
    estimatedMonthlyFee: clampFee(input.estimatedMonthlyFee),
    estimatedTotalFee: clampFee(input.estimatedTotalFee),
    preferredTestSlot: String(input.preferredTestSlot || '').trim().slice(0, 80),
    peConflictNote: String(input.peConflictNote || '').trim().slice(0, 240),
    note: String(input.note || '').trim().slice(0, 400),
    status: 'NEW',
    convertedStudentId: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  leads.unshift(created);
  writeLocalLeads(leads);
  saveLocalAttribution({
    leadId: created.id,
    trackingCode: created.trackingCode,
    referralCode: String(input.referralCode || '').trim().toUpperCase().slice(0, 32),
    utmSource: String(input.utmSource || '').trim().slice(0, 64),
    utmCampaign: String(input.utmCampaign || '').trim().slice(0, 80),
    diagnosticSummary: String(input.diagnosticSummary || '').trim().slice(0, 500),
    createdAt: nowIso,
  });
  return { ok: true, lead: created, deduplicated: false };
}

export function updateLocalUnifiedLeadDetails(
  trackingCode: string,
  phoneLast4: string,
  patch: UnifiedLeadDetailsPatch,
): { ok: true; lead: UnifiedLeadRecord } | { ok: false; error: string; status: number } {
  const cleanCode = String(trackingCode || '').trim().toUpperCase();
  const cleanLast4 = String(phoneLast4 || '').replace(/\D/g, '');
  if (!/^DK-[A-Z0-9]{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Mã hồ sơ không hợp lệ.', status: 400 };
  }
  if (!/^\d{4}$/.test(cleanLast4)) {
    return { ok: false, error: 'Vui lòng cung cấp đúng 4 số cuối SĐT để xác thực.', status: 400 };
  }

  const leads = readLocalLeads();
  const idx = leads.findIndex((l) => l.trackingCode.toUpperCase() === cleanCode);
  if (idx < 0) {
    return { ok: false, error: 'Không tìm thấy hồ sơ đăng ký theo mã này.', status: 404 };
  }
  if (leads[idx].phoneDigits.slice(-4) !== cleanLast4) {
    return { ok: false, error: '4 số cuối SĐT không khớp với hồ sơ đăng ký.', status: 403 };
  }

  const cur = leads[idx];
  const updated: UnifiedLeadRecord = {
    ...cur,
    school:
      patch.school !== undefined ? String(patch.school || '').trim().slice(0, 140) : cur.school,
    preferredTestSlot:
      patch.preferredTestSlot !== undefined
        ? String(patch.preferredTestSlot || '').trim().slice(0, 80)
        : cur.preferredTestSlot,
    peConflictNote:
      patch.peConflictNote !== undefined
        ? String(patch.peConflictNote || '').trim().slice(0, 240)
        : cur.peConflictNote,
    note: patch.note !== undefined ? String(patch.note || '').trim().slice(0, 400) : cur.note,
    studentName:
      patch.studentName !== undefined
        ? String(patch.studentName || '').trim().slice(0, 120)
        : cur.studentName,
    updatedAt: new Date().toISOString(),
  };
  leads[idx] = updated;
  writeLocalLeads(leads);
  return { ok: true, lead: updated };
}

export function listLocalUnifiedLeads(statusFilter?: string): UnifiedLeadRecord[] {
  const leads = readLocalLeads();
  const clean = String(statusFilter || '').trim().toUpperCase();
  if (!clean || clean === 'ALL') return leads;
  const target = normalizeUnifiedStatus(clean);
  return leads.filter((l) => l.status === target);
}

export function getLocalUnifiedLeadById(idOrCode: string): UnifiedLeadRecord | null {
  const key = String(idOrCode || '').trim();
  if (!key) return null;
  const leads = readLocalLeads();
  return leads.find((l) => l.id === key || l.trackingCode.toUpperCase() === key.toUpperCase()) || null;
}

export function updateLocalUnifiedLeadStatus(
  id: string,
  patch: { status?: string; note?: string; convertedStudentId?: string },
): UnifiedLeadRecord | null {
  const leads = readLocalLeads();
  const idx = leads.findIndex(
    (l) => l.id === id || l.trackingCode.toUpperCase() === id.toUpperCase(),
  );
  if (idx < 0) return null;
  const cur = leads[idx];
  const updated: UnifiedLeadRecord = {
    ...cur,
    status: patch.status ? normalizeUnifiedStatus(patch.status) : cur.status,
    note: patch.note !== undefined ? String(patch.note || '').trim().slice(0, 400) : cur.note,
    convertedStudentId:
      patch.convertedStudentId !== undefined
        ? String(patch.convertedStudentId || '').trim().slice(0, 64)
        : cur.convertedStudentId,
    updatedAt: new Date().toISOString(),
  };
  leads[idx] = updated;
  writeLocalLeads(leads);
  return updated;
}

export function mergeLocalWorkspaceLeads(legacyLeads: TrialLeadRecord[]): TrialLeadRecord[] {
  const local = readLocalLeads().map(unifiedLeadToTrialLeadRecord);
  const seen = new Set(local.map((l) => l.trackingCode.toUpperCase()));
  const merged = [...local];
  for (const legacy of legacyLeads || []) {
    if (seen.has(String(legacy.trackingCode || '').toUpperCase())) continue;
    merged.push(legacy);
  }
  return merged.sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );
}
