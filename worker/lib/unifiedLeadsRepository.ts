import type { D1Database } from './types.ts';
import type { EducationLevel, TrialLeadRecord, TrialLeadStatus, UnifiedLeadRecord } from '../../src/types.ts';

let unifiedLeadsTableReady = false;

export async function ensureUnifiedLeadsTable(db: D1Database): Promise<void> {
  if (unifiedLeadsTableReady) return;
  const statements = [
    "CREATE TABLE IF NOT EXISTS unified_leads (id TEXT PRIMARY KEY, tracking_code TEXT UNIQUE NOT NULL, source TEXT NOT NULL DEFAULT 'LANDING_CTA', applicant_role TEXT NOT NULL DEFAULT 'PARENT', parent_name TEXT NOT NULL DEFAULT '', student_name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL, phone_digits TEXT NOT NULL, grade INTEGER NOT NULL DEFAULT 6, level TEXT NOT NULL DEFAULT 'CAP_2', school TEXT NOT NULL DEFAULT '', campus TEXT NOT NULL DEFAULT 'CS1', course_id TEXT NOT NULL DEFAULT '', selected_subjects_json TEXT NOT NULL DEFAULT '[]', has_boarding INTEGER NOT NULL DEFAULT 0, has_shuttle INTEGER NOT NULL DEFAULT 0, annual_prepaid INTEGER NOT NULL DEFAULT 0, sibling_count INTEGER NOT NULL DEFAULT 1, estimated_monthly_fee INTEGER NOT NULL DEFAULT 0, estimated_total_fee INTEGER NOT NULL DEFAULT 0, preferred_test_slot TEXT NOT NULL DEFAULT '', pe_conflict_note TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'NEW', converted_student_id TEXT NOT NULL DEFAULT '', ip_hash TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_status_created ON unified_leads (status, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_phone_digits ON unified_leads (phone_digits, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_tracking ON unified_leads (tracking_code)',
    "CREATE TABLE IF NOT EXISTS lead_attributions (lead_id TEXT PRIMARY KEY, tracking_code TEXT NOT NULL DEFAULT '', referral_code TEXT NOT NULL DEFAULT '', utm_source TEXT NOT NULL DEFAULT '', utm_campaign TEXT NOT NULL DEFAULT '', diagnostic_summary TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_lead_attr_referral ON lead_attributions (referral_code, created_at DESC)',
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Table or index already exists
    }
  }
  unifiedLeadsTableReady = true;
}

export interface UnifiedLeadCreateInput {
  source?: string;
  applicantRole?: string;
  parentName?: string;
  studentName?: string;
  parentOrStudentName?: string;
  phone?: string;
  grade?: number;
  level?: string;
  school?: string;
  campus?: string;
  courseId?: string;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  siblingCount?: number;
  estimatedMonthlyFee?: number;
  estimatedTotalFee?: number;
  preferredTestSlot?: string;
  peConflictNote?: string;
  note?: string;
  referralCode?: string;
  utmSource?: string;
  utmCampaign?: string;
  diagnosticSummary?: string;
  ipHash?: string;
}

export interface UnifiedLeadDetailsPatch {
  school?: string;
  preferredTestSlot?: string;
  peConflictNote?: string;
  note?: string;
  studentName?: string;
}

interface RawUnifiedLeadRow {
  id: string;
  tracking_code: string;
  source: string;
  applicant_role: string;
  parent_name: string;
  student_name: string;
  phone: string;
  phone_digits: string;
  grade: number;
  level: string;
  school: string;
  campus: string;
  course_id: string;
  selected_subjects_json: string;
  has_boarding: number;
  has_shuttle: number;
  annual_prepaid: number;
  sibling_count: number;
  estimated_monthly_fee: number;
  estimated_total_fee: number;
  preferred_test_slot: string;
  pe_conflict_note: string;
  note: string;
  status: string;
  converted_student_id: string;
  ip_hash: string;
  created_at: string;
  updated_at: string;
}

export function normalizeVnPhone10(raw: unknown): { ok: true; digits: string; display: string } | { ok: false; error: string } {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  let digits = cleaned;
  if (digits.startsWith('+84')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('84') && digits.length === 11) {
    digits = '0' + digits.slice(2);
  }
  digits = digits.replace(/\D/g, '');
  if (!/^0\d{9}$/.test(digits)) {
    return {
      ok: false,
      error: 'Số điện thoại / Zalo không hợp lệ. Vui lòng nhập đúng 10 chữ số bắt đầu bằng số 0.',
    };
  }
  const display = `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  return { ok: true, digits, display };
}

export function inferLevelFromGrade(grade: number, explicitLevel?: unknown): EducationLevel {
  const lv = String(explicitLevel || '').trim().toUpperCase();
  if (lv === 'CAP_1' || lv === 'CAP_2' || lv === 'CAP_3') return lv;
  if (grade >= 1 && grade <= 5) return 'CAP_1';
  if (grade >= 10 && grade <= 12) return 'CAP_3';
  return 'CAP_2';
}

export function normalizeUnifiedStatus(raw: unknown): UnifiedLeadRecord['status'] {
  const st = String(raw || '').trim().toUpperCase();
  if (st === 'CONTACTED' || st === 'CALLED_ZALO') return 'CONTACTED';
  if (st === 'TEST_SCHEDULED' || st === 'TEST_BOOKED') return 'TEST_SCHEDULED';
  if (st === 'ENROLLED') return 'ENROLLED';
  if (st === 'ARCHIVED') return 'ARCHIVED';
  return 'NEW';
}

export function toLegacyTrialLeadStatus(status: string): TrialLeadStatus {
  const st = String(status || '').trim().toUpperCase();
  if (st === 'CONTACTED' || st === 'CALLED_ZALO') return 'CALLED_ZALO';
  if (st === 'TEST_SCHEDULED' || st === 'TEST_BOOKED') return 'TEST_BOOKED';
  if (st === 'ENROLLED') return 'ENROLLED';
  if (st === 'ARCHIVED') return 'ARCHIVED';
  return 'NEW';
}

export function generateTrackingCodeDK(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `DK-${suffix}`;
}

export async function hashIpSha256(ipRaw: string): Promise<string> {
  const data = new TextEncoder().encode(`nhantri-lead-ip:${ipRaw || 'unknown'}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function safeParseSubjects(rawJson: string): string[] {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return parsed.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 12);
    }
  } catch {
    // fallback empty array
  }
  return [];
}

function mapRowToUnifiedLead(row: RawUnifiedLeadRow): UnifiedLeadRecord {
  return {
    id: row.id,
    trackingCode: row.tracking_code,
    source: row.source || 'LANDING_CTA',
    applicantRole: row.applicant_role === 'STUDENT' ? 'STUDENT' : 'PARENT',
    parentName: row.parent_name || '',
    studentName: row.student_name || '',
    phone: row.phone,
    phoneDigits: row.phone_digits,
    grade: Number(row.grade || 6),
    level: inferLevelFromGrade(Number(row.grade || 6), row.level),
    school: row.school || '',
    campus: row.campus === 'CS2' ? 'CS2' : 'CS1',
    courseId: row.course_id || '',
    selectedSubjects: safeParseSubjects(row.selected_subjects_json || '[]'),
    hasBoarding: Boolean(row.has_boarding),
    hasShuttle: Boolean(row.has_shuttle),
    annualPrepaid: Boolean(row.annual_prepaid),
    siblingCount: Math.max(1, Number(row.sibling_count || 1)),
    estimatedMonthlyFee: Math.max(0, Number(row.estimated_monthly_fee || 0)),
    estimatedTotalFee: Math.max(0, Number(row.estimated_total_fee || 0)),
    preferredTestSlot: row.preferred_test_slot || '',
    peConflictNote: row.pe_conflict_note || '',
    note: row.note || '',
    status: normalizeUnifiedStatus(row.status),
    convertedStudentId: row.converted_student_id || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function unifiedLeadToTrialLeadRecord(lead: UnifiedLeadRecord): TrialLeadRecord {
  const levelName =
    lead.courseId && lead.courseId.startsWith('stem')
      ? `Công nghệ STEM (${lead.courseId})`
      : lead.level === 'CAP_1'
        ? `Cấp 1 · Lớp ${lead.grade}`
        : lead.level === 'CAP_3'
          ? `Cấp 3 · Lớp ${lead.grade}`
          : `Cấp 2 (THCS) · Lớp ${lead.grade}`;

  const mappedSource: TrialLeadRecord['source'] =
    lead.source === 'ESTIMATOR_30S'
      ? 'ESTIMATOR_30S'
      : lead.source === 'AI_ADVISOR'
        ? 'AI_ADVISOR'
        : lead.source === 'MANUAL'
          ? 'MANUAL'
          : 'HERO_FORM';

  const displayName =
    lead.parentName && lead.studentName && lead.parentName !== lead.studentName
      ? `${lead.parentName} (HS: ${lead.studentName})`
      : lead.parentName || lead.studentName || 'Phụ huynh Nhân Trí';

  return {
    id: lead.id,
    trackingCode: lead.trackingCode,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
    source: mappedSource,
    parentOrStudentName: displayName,
    phone: lead.phone,
    school: lead.school || 'Chưa chọn trường',
    level: lead.level,
    levelLabel: levelName,
    grade: lead.grade,
    subjectCount: lead.selectedSubjects.length || undefined,
    selectedSubjects: lead.selectedSubjects,
    hasBoarding: lead.hasBoarding,
    hasShuttle: lead.hasShuttle,
    annualPrepaid: lead.annualPrepaid,
    siblingCount: lead.siblingCount,
    estimatedMonthlyFee: lead.estimatedMonthlyFee,
    estimatedTotalFee: lead.estimatedTotalFee,
    note: lead.note,
    status: toLegacyTrialLeadStatus(lead.status),
    unifiedStatus: lead.status,
    courseId: lead.courseId,
    campus: lead.campus,
    preferredTestSlot: lead.preferredTestSlot,
    peConflictNote: lead.peConflictNote,
    convertedStudentId: lead.convertedStudentId,
    isUnifiedD1: true,
  };
}

export async function createOrMergeUnifiedLead(
  db: D1Database,
  input: UnifiedLeadCreateInput,
): Promise<
  | { ok: true; lead: UnifiedLeadRecord; deduplicated: boolean }
  | { ok: false; error: string }
> {
  await ensureUnifiedLeadsTable(db);

  const phoneCheck = normalizeVnPhone10(input.phone);
  if (!phoneCheck.ok) {
    return phoneCheck;
  }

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
  const level = inferLevelFromGrade(grade, input.level);
  const applicantRole = String(input.applicantRole || 'PARENT').toUpperCase() === 'STUDENT' ? 'STUDENT' : 'PARENT';
  const parentName = String(input.parentName || (applicantRole === 'PARENT' ? combinedName : '')).trim().slice(0, 120);
  const studentName = String(input.studentName || (applicantRole === 'STUDENT' ? combinedName : '')).trim().slice(0, 120);
  const source = String(input.source || 'LANDING_CTA').trim().slice(0, 48) || 'LANDING_CTA';
  const school = String(input.school || '').trim().slice(0, 140);
  const campus = String(input.campus || 'CS1').toUpperCase() === 'CS2' ? 'CS2' : 'CS1';
  const courseId = String(input.courseId || '').trim().slice(0, 64);
  const selectedSubjects = Array.isArray(input.selectedSubjects)
    ? input.selectedSubjects.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
    : [];
  const hasBoarding = input.hasBoarding ? 1 : 0;
  const hasShuttle = input.hasShuttle ? 1 : 0;
  const annualPrepaid = input.annualPrepaid ? 1 : 0;
  const siblingCount = Math.min(6, Math.max(1, Math.round(Number(input.siblingCount || 1) || 1)));
  const clampFee = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(500_000_000, Math.round(n)) : 0;
  };
  const estimatedMonthlyFee = clampFee(input.estimatedMonthlyFee);
  const estimatedTotalFee = clampFee(input.estimatedTotalFee);
  const preferredTestSlot = String(input.preferredTestSlot || '').trim().slice(0, 80);
  const peConflictNote = String(input.peConflictNote || '').trim().slice(0, 240);
  const note = String(input.note || '').trim().slice(0, 400);
  const ipHash = String(input.ipHash || '').trim().slice(0, 64);
  const nowIso = new Date().toISOString();

  const existing = await db
    .prepare(
      "SELECT * FROM unified_leads WHERE phone_digits = ? AND grade = ? AND datetime(created_at) >= datetime('now', '-10 minutes') ORDER BY created_at DESC LIMIT 1",
    )
    .bind(phoneCheck.digits, grade)
    .first<RawUnifiedLeadRow>();

  if (existing) {
    const mergedParentName = parentName || existing.parent_name;
    const mergedStudentName = studentName || existing.student_name;
    const mergedSchool = school || existing.school;
    const mergedCourseId = courseId || existing.course_id;
    const mergedSubjectsJson =
      selectedSubjects.length > 0 ? JSON.stringify(selectedSubjects) : existing.selected_subjects_json;
    const mergedMonthly = estimatedMonthlyFee > 0 ? estimatedMonthlyFee : existing.estimated_monthly_fee;
    const mergedTotal = estimatedTotalFee > 0 ? estimatedTotalFee : existing.estimated_total_fee;
    const mergedSlot = preferredTestSlot || existing.preferred_test_slot;
    const mergedPe = peConflictNote || existing.pe_conflict_note;
    const mergedNote = note || existing.note;

    await db
      .prepare(
        'UPDATE unified_leads SET source = ?, applicant_role = ?, parent_name = ?, student_name = ?, phone = ?, level = ?, school = ?, campus = ?, course_id = ?, selected_subjects_json = ?, has_boarding = ?, has_shuttle = ?, annual_prepaid = ?, sibling_count = ?, estimated_monthly_fee = ?, estimated_total_fee = ?, preferred_test_slot = ?, pe_conflict_note = ?, note = ?, updated_at = ? WHERE id = ?',
      )
      .bind(
        source,
        applicantRole,
        mergedParentName,
        mergedStudentName,
        phoneCheck.display,
        level,
        mergedSchool,
        campus,
        mergedCourseId,
        mergedSubjectsJson,
        hasBoarding || existing.has_boarding,
        hasShuttle || existing.has_shuttle,
        annualPrepaid || existing.annual_prepaid,
        Math.max(siblingCount, existing.sibling_count || 1),
        mergedMonthly,
        mergedTotal,
        mergedSlot,
        mergedPe,
        mergedNote,
        nowIso,
        existing.id,
      )
      .run();

    const refreshed = await db
      .prepare('SELECT * FROM unified_leads WHERE id = ?')
      .bind(existing.id)
      .first<RawUnifiedLeadRow>();

    await upsertLeadAttribution(db, {
      leadId: existing.id,
      trackingCode: existing.tracking_code,
      referralCode: input.referralCode,
      utmSource: input.utmSource,
      utmCampaign: input.utmCampaign,
      diagnosticSummary: input.diagnosticSummary,
      createdAt: nowIso,
    });

    return {
      ok: true,
      lead: mapRowToUnifiedLead(refreshed || existing),
      deduplicated: true,
    };
  }

  const id = `ul_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  let trackingCode = generateTrackingCodeDK();
  for (let attempt = 0; attempt < 4; attempt++) {
    const clash = await db
      .prepare('SELECT id FROM unified_leads WHERE tracking_code = ?')
      .bind(trackingCode)
      .first<{ id: string }>();
    if (!clash) break;
    trackingCode = generateTrackingCodeDK();
  }

  await db
    .prepare(
      'INSERT INTO unified_leads (id, tracking_code, source, applicant_role, parent_name, student_name, phone, phone_digits, grade, level, school, campus, course_id, selected_subjects_json, has_boarding, has_shuttle, annual_prepaid, sibling_count, estimated_monthly_fee, estimated_total_fee, preferred_test_slot, pe_conflict_note, note, status, converted_student_id, ip_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(
      id,
      trackingCode,
      source,
      applicantRole,
      parentName || combinedName,
      studentName,
      phoneCheck.display,
      phoneCheck.digits,
      grade,
      level,
      school,
      campus,
      courseId,
      JSON.stringify(selectedSubjects),
      hasBoarding,
      hasShuttle,
      annualPrepaid,
      siblingCount,
      estimatedMonthlyFee,
      estimatedTotalFee,
      preferredTestSlot,
      peConflictNote,
      note,
      'NEW',
      '',
      ipHash,
      nowIso,
      nowIso,
    )
    .run();

  const inserted = await db
    .prepare('SELECT * FROM unified_leads WHERE id = ?')
    .bind(id)
    .first<RawUnifiedLeadRow>();

  await upsertLeadAttribution(db, {
    leadId: id,
    trackingCode,
    referralCode: input.referralCode,
    utmSource: input.utmSource,
    utmCampaign: input.utmCampaign,
    diagnosticSummary: input.diagnosticSummary,
    createdAt: nowIso,
  });

  return {
    ok: true,
    lead: inserted
      ? mapRowToUnifiedLead(inserted)
      : {
          id,
          trackingCode,
          source,
          applicantRole,
          parentName: parentName || combinedName,
          studentName,
          phone: phoneCheck.display,
          phoneDigits: phoneCheck.digits,
          grade,
          level,
          school,
          campus,
          courseId,
          selectedSubjects,
          hasBoarding: Boolean(hasBoarding),
          hasShuttle: Boolean(hasShuttle),
          annualPrepaid: Boolean(annualPrepaid),
          siblingCount,
          estimatedMonthlyFee,
          estimatedTotalFee,
          preferredTestSlot,
          peConflictNote,
          note,
          status: 'NEW',
          convertedStudentId: '',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
    deduplicated: false,
  };
}

export async function updateUnifiedLeadDetails(
  db: D1Database,
  trackingCode: string,
  phoneLast4: string,
  patch: UnifiedLeadDetailsPatch,
): Promise<{ ok: true; lead: UnifiedLeadRecord } | { ok: false; error: string; status: number }> {
  await ensureUnifiedLeadsTable(db);
  const cleanCode = String(trackingCode || '').trim().toUpperCase();
  const cleanLast4 = String(phoneLast4 || '').replace(/\D/g, '');
  if (!/^DK-[A-Z0-9]{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Mã hồ sơ không hợp lệ.', status: 400 };
  }
  if (!/^\d{4}$/.test(cleanLast4)) {
    return { ok: false, error: 'Vui lòng cung cấp đúng 4 số cuối SĐT để xác thực.', status: 400 };
  }

  const row = await db
    .prepare('SELECT * FROM unified_leads WHERE tracking_code = ?')
    .bind(cleanCode)
    .first<RawUnifiedLeadRow>();

  if (!row) {
    return { ok: false, error: 'Không tìm thấy hồ sơ đăng ký theo mã này.', status: 404 };
  }

  if (row.phone_digits.slice(-4) !== cleanLast4) {
    return { ok: false, error: '4 số cuối SĐT không khớp với hồ sơ đăng ký.', status: 403 };
  }

  const nextSchool =
    patch.school !== undefined ? String(patch.school || '').trim().slice(0, 140) : row.school;
  const nextSlot =
    patch.preferredTestSlot !== undefined
      ? String(patch.preferredTestSlot || '').trim().slice(0, 80)
      : row.preferred_test_slot;
  const nextPe =
    patch.peConflictNote !== undefined
      ? String(patch.peConflictNote || '').trim().slice(0, 240)
      : row.pe_conflict_note;
  const nextNote =
    patch.note !== undefined ? String(patch.note || '').trim().slice(0, 400) : row.note;
  const nextStudentName =
    patch.studentName !== undefined
      ? String(patch.studentName || '').trim().slice(0, 120)
      : row.student_name;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      'UPDATE unified_leads SET school = ?, preferred_test_slot = ?, pe_conflict_note = ?, note = ?, student_name = ?, updated_at = ? WHERE id = ?',
    )
    .bind(nextSchool, nextSlot, nextPe, nextNote, nextStudentName, nowIso, row.id)
    .run();

  const updated = await db
    .prepare('SELECT * FROM unified_leads WHERE id = ?')
    .bind(row.id)
    .first<RawUnifiedLeadRow>();

  return { ok: true, lead: mapRowToUnifiedLead(updated || row) };
}

export async function listUnifiedLeads(
  db: D1Database,
  statusFilter?: string,
): Promise<UnifiedLeadRecord[]> {
  await ensureUnifiedLeadsTable(db);
  const cleanStatus = String(statusFilter || '').trim().toUpperCase();
  const res =
    cleanStatus && cleanStatus !== 'ALL'
      ? await db
          .prepare('SELECT * FROM unified_leads WHERE status = ? ORDER BY created_at DESC LIMIT 300')
          .bind(normalizeUnifiedStatus(cleanStatus))
          .all<RawUnifiedLeadRow>()
      : await db
          .prepare('SELECT * FROM unified_leads ORDER BY created_at DESC LIMIT 300')
          .all<RawUnifiedLeadRow>();
  return (res.results || []).map(mapRowToUnifiedLead);
}

export async function getUnifiedLeadById(
  db: D1Database,
  idOrTrackingCode: string,
): Promise<UnifiedLeadRecord | null> {
  await ensureUnifiedLeadsTable(db);
  const cleanKey = String(idOrTrackingCode || '').trim();
  if (!cleanKey) return null;
  const row = await db
    .prepare('SELECT * FROM unified_leads WHERE id = ? OR tracking_code = ? LIMIT 1')
    .bind(cleanKey, cleanKey.toUpperCase())
    .first<RawUnifiedLeadRow>();
  return row ? mapRowToUnifiedLead(row) : null;
}

export async function updateUnifiedLeadStatus(
  db: D1Database,
  id: string,
  patch: {
    status?: string;
    note?: string;
    convertedStudentId?: string;
  },
): Promise<UnifiedLeadRecord | null> {
  await ensureUnifiedLeadsTable(db);
  const existing = await db
    .prepare('SELECT * FROM unified_leads WHERE id = ? OR tracking_code = ? LIMIT 1')
    .bind(id, id.toUpperCase())
    .first<RawUnifiedLeadRow>();
  if (!existing) return null;

  const nextStatus = patch.status ? normalizeUnifiedStatus(patch.status) : existing.status;
  const nextNote =
    patch.note !== undefined ? String(patch.note || '').trim().slice(0, 400) : existing.note;
  const nextConvertedId =
    patch.convertedStudentId !== undefined
      ? String(patch.convertedStudentId || '').trim().slice(0, 64)
      : existing.converted_student_id;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      'UPDATE unified_leads SET status = ?, note = ?, converted_student_id = ?, updated_at = ? WHERE id = ?',
    )
    .bind(nextStatus, nextNote, nextConvertedId, nowIso, existing.id)
    .run();

  const refreshed = await db
    .prepare('SELECT * FROM unified_leads WHERE id = ?')
    .bind(existing.id)
    .first<RawUnifiedLeadRow>();
  return refreshed ? mapRowToUnifiedLead(refreshed) : null;
}

async function upsertLeadAttribution(
  db: D1Database,
  params: {
    leadId: string;
    trackingCode: string;
    referralCode?: string;
    utmSource?: string;
    utmCampaign?: string;
    diagnosticSummary?: string;
    createdAt: string;
  },
): Promise<void> {
  const referralCode = String(params.referralCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '')
    .slice(0, 32);
  const utmSource = String(params.utmSource || '').trim().slice(0, 64);
  const utmCampaign = String(params.utmCampaign || '').trim().slice(0, 80);
  const diagnosticSummary = String(params.diagnosticSummary || '').trim().slice(0, 500);
  if (!referralCode && !utmSource && !utmCampaign && !diagnosticSummary) return;

  try {
    await db
      .prepare(
        'INSERT INTO lead_attributions (lead_id, tracking_code, referral_code, utm_source, utm_campaign, diagnostic_summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(lead_id) DO UPDATE SET referral_code = CASE WHEN excluded.referral_code != \'\' THEN excluded.referral_code ELSE lead_attributions.referral_code END, utm_source = CASE WHEN excluded.utm_source != \'\' THEN excluded.utm_source ELSE lead_attributions.utm_source END, utm_campaign = CASE WHEN excluded.utm_campaign != \'\' THEN excluded.utm_campaign ELSE lead_attributions.utm_campaign END, diagnostic_summary = CASE WHEN excluded.diagnostic_summary != \'\' THEN excluded.diagnostic_summary ELSE lead_attributions.diagnostic_summary END',
      )
      .bind(
        params.leadId,
        params.trackingCode,
        referralCode,
        utmSource,
        utmCampaign,
        diagnosticSummary,
        params.createdAt,
      )
      .run();
  } catch {
    // Non-blocking attribution insert
  }
}
