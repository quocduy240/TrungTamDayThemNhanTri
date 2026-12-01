import type { FamilyProfile, Student } from '../types.ts';

export interface RawGmailProvisionRow {
  rowIndex: number;
  studentCode?: string;
  fullName: string;
  centerClass?: string;
  grade?: number;
  studentPhone?: string;
  studentEmail?: string;
  parentName?: string;
  parentPhone?: string;
  parentZalo?: string;
  parentEmails: string[];
}

export interface GmailFieldDiff {
  field:
    | 'centerClass'
    | 'studentPhone'
    | 'studentEmail'
    | 'parentName'
    | 'parentPhone'
    | 'parentZalo'
    | 'parentEmails';
  label: string;
  existingValue: string;
  incomingValue: string;
  /**
   * Non-destructive rule:
   * - If existingValue is empty and incomingValue has data -> recommended = true (additive).
   * - If existingValue ALREADY exists and differs -> recommended = false (prioritize preserving old DB record unless Admin explicitly checks!).
   */
  isAdditive: boolean;
  apply: boolean;
}

export interface GmailMergeCandidate {
  id: string;
  rowIndex: number;
  matchStatus: 'MATCHED_EXISTING' | 'NEW_STUDENT';
  matchedStudentId?: string;
  matchedStudentCode?: string;
  matchedStudentName?: string;
  matchedClass?: string;
  /** Auto-detected relationship badge (e.g., Linked via parent phone / sibling family / email) */
  autoParentLinkNote?: string;
  detectedFamilyId?: string;
  detectedSiblingNames?: string[];
  incoming: RawGmailProvisionRow;
  diffs: GmailFieldDiff[];
  /** Whether Admin approves creating this new student if not matched */
  approveCreateNew: boolean;
}

export interface GmailMergePlanSummary {
  totalRows: number;
  matchedCount: number;
  newStudentCount: number;
  withNewFieldsCount: number;
  withConflictCount: number;
  autoLinkedParentsCount: number;
  candidates: GmailMergeCandidate[];
}

function normalizeName(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function normalizePhone(input?: string): string {
  return String(input || '').replace(/[^\d]/g, '').slice(-10);
}

function normalizeEmail(input?: string): string {
  const s = String(input || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
}

function extractEmails(input?: string): string[] {
  return Array.from(
    new Set(
      String(input || '')
        .split(/[\s,;|]+/)
        .map((x) => normalizeEmail(x))
        .filter(Boolean),
    ),
  );
}

function inferGradeFromClass(centerClass?: string, explicitGrade?: number): number {
  if (explicitGrade && explicitGrade >= 1 && explicitGrade <= 12) return explicitGrade;
  const m = String(centerClass || '').match(/(\d{1,2})/);
  const g = m ? Number(m[1]) : 7;
  return Number.isFinite(g) && g >= 1 && g <= 12 ? g : 7;
}

/**
 * Parses pasted TSV/CSV text or tabular object rows into normalized RawGmailProvisionRow[].
 */
export function parseGmailProvisionInput(
  input: string | Record<string, unknown>[],
): RawGmailProvisionRow[] {
  if (Array.isArray(input)) {
    return input
      .map((obj, idx): RawGmailProvisionRow | null => {
        const pick = (patterns: RegExp[]): string => {
          for (const [k, v] of Object.entries(obj)) {
            const normK = normalizeName(k);
            if (patterns.some((p) => p.test(normK))) {
              const val = String(v ?? '').trim();
              if (val) return val;
            }
          }
          return '';
        };

        const fullName = pick([/ho.*ten.*hs/, /hoc.*sinh/, /^ho.*ten$/, /^ten$/, /fullname/, /student.*name/]);
        if (!fullName || fullName.length < 2) return null;

        const studentCode = pick([/ma.*hs/, /code/, /id/]).toUpperCase();
        const centerClass = pick([/lop/, /class/]);
        const gradeRaw = Number(pick([/khoi/, /grade/]));
        const studentEmail = normalizeEmail(pick([/mail.*hs/, /gmail.*hs/, /email.*hoc.*sinh/, /student.*mail/]));
        const studentPhone = pick([/sdt.*hs/, /dien.*thoai.*hs/, /student.*phone/]);
        const parentName = pick([/ten.*ph/, /phu.*huynh/, /parent.*name/]);
        const parentPhone = pick([/sdt.*ph/, /dien.*thoai.*ph/, /so.*phu.*huynh/, /parent.*phone/, /^sdt$/, /^phone$/]);
        const parentZalo = pick([/zalo/]) || parentPhone;
        const parentEmails = extractEmails(
          pick([/mail.*ph/, /gmail.*ph/, /email.*phu.*huynh/, /parent.*mail/, /^gmail$/, /^email$/]),
        );

        return {
          rowIndex: idx + 1,
          studentCode: studentCode || undefined,
          fullName,
          centerClass: centerClass || undefined,
          grade: inferGradeFromClass(centerClass, Number.isFinite(gradeRaw) ? gradeRaw : undefined),
          studentPhone: studentPhone || undefined,
          studentEmail: studentEmail || undefined,
          parentName: parentName || undefined,
          parentPhone: parentPhone || undefined,
          parentZalo: parentZalo || undefined,
          parentEmails,
        };
      })
      .filter((x): x is RawGmailProvisionRow => Boolean(x));
  }

  // Raw text (TSV/CSV lines)
  const lines = String(input || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const firstCols = lines[0].split(delimiter).map((c) => normalizeName(c.replace(/^"|"$/g, '')));
  const looksLikeHeader = firstCols.some((c) =>
    /ho ten|hoc sinh|lop|gmail|email|phu huynh|sdt|ma hs/.test(c),
  );

  if (looksLikeHeader && lines.length >= 2) {
    const headers = lines[0].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    const objects = lines.slice(1).map((line) => {
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] || '';
      });
      return row;
    });
    return parseGmailProvisionInput(objects);
  }

  // Headerless quick paste format:
  // FullName, Class, StudentGmail, ParentGmail, ParentPhone, ParentName
  const rows: RawGmailProvisionRow[] = [];
  lines.forEach((line, idx) => {
    const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length === 0) return;

    const emailsInLine = cols.flatMap((c) => extractEmails(c));
    const phonesInLine = cols.filter((c) => /^0\d{8,10}$/.test(normalizePhone(c)));
    const classCol = cols.find((c) => /^(lop\s*)?\d{1,2}[a-z0-9]*$/i.test(c));
    const nameCol = cols.find(
      (c) => c.length >= 2 && !c.includes('@') && !/^0\d{8,10}$/.test(normalizePhone(c)) && c !== classCol,
    );
    if (!nameCol) return;

    const studentEmail = emailsInLine.length >= 2 ? emailsInLine[0] : (cols[2] && normalizeEmail(cols[2])) || undefined;
    const parentEmails =
      emailsInLine.length >= 2
        ? emailsInLine.slice(1)
        : emailsInLine.filter((em) => em !== studentEmail);

    rows.push({
      rowIndex: idx + 1,
      fullName: nameCol,
      centerClass: classCol || undefined,
      grade: inferGradeFromClass(classCol),
      studentEmail,
      parentPhone: phonesInLine[0] || undefined,
      parentZalo: phonesInLine[0] || undefined,
      parentEmails,
    });
  });

  return rows;
}

/**
 * Builds a non-destructive diff-review merge plan:
 * - Auto-detects Student <-> Parent relationships (by code, name+class, parent phone, parent Gmail, or existing family siblings).
 * - Prioritizes keeping existing DB data whenever a field already has a value (`apply: false` on overwrite conflicts, `apply: true` only on additive new fields).
 */
export function buildGmailMergePlan(
  importedRows: RawGmailProvisionRow[],
  existingStudents: Student[],
  existingFamilies: FamilyProfile[],
): GmailMergePlanSummary {
  const byCode = new Map<string, Student>();
  const byNameClass = new Map<string, Student>();
  const byNameOnly = new Map<string, Student[]>();
  const byParentPhone = new Map<string, Student[]>();
  const byParentEmail = new Map<string, Student[]>();

  for (const st of existingStudents) {
    if (st.code) byCode.set(st.code.trim().toUpperCase(), st);
    const nName = normalizeName(st.fullName);
    const nClass = normalizeName(st.centerClass);
    byNameClass.set(`${nName}|${nClass}`, st);
    byNameOnly.set(nName, [...(byNameOnly.get(nName) || []), st]);

    const pPhone = normalizePhone(st.parentPhone);
    if (pPhone.length >= 9) {
      byParentPhone.set(pPhone, [...(byParentPhone.get(pPhone) || []), st]);
    }
    for (const em of st.parentEmails || []) {
      const normEm = normalizeEmail(em);
      if (normEm) {
        byParentEmail.set(normEm, [...(byParentEmail.get(normEm) || []), st]);
      }
    }
  }

  // Also index imported rows by parentPhone/parentEmail to infer missing parent details among siblings in the same batch!
  const batchParentByPhone = new Map<string, { parentName?: string; parentEmails: string[]; parentZalo?: string }>();
  const batchParentByEmail = new Map<string, { parentName?: string; parentPhone?: string; parentZalo?: string }>();
  for (const r of importedRows) {
    const pPhone = normalizePhone(r.parentPhone);
    if (pPhone.length >= 9) {
      const prev = batchParentByPhone.get(pPhone) || { parentEmails: [] };
      batchParentByPhone.set(pPhone, {
        parentName: prev.parentName || r.parentName,
        parentZalo: prev.parentZalo || r.parentZalo || r.parentPhone,
        parentEmails: Array.from(new Set([...prev.parentEmails, ...r.parentEmails])),
      });
    }
    for (const em of r.parentEmails) {
      const prev = batchParentByEmail.get(em) || {};
      batchParentByEmail.set(em, {
        parentName: prev.parentName || r.parentName,
        parentPhone: prev.parentPhone || r.parentPhone,
        parentZalo: prev.parentZalo || r.parentZalo,
      });
    }
  }

  const candidates: GmailMergeCandidate[] = importedRows.map((raw, idx) => {
    // Enrich missing parent info automatically from existing DB / family / batch siblings
    const incoming: RawGmailProvisionRow = {
      ...raw,
      parentEmails: [...raw.parentEmails],
    };

    const pPhoneNorm = normalizePhone(incoming.parentPhone);
    let autoParentLinkNote: string | undefined;
    let detectedFamilyId: string | undefined;
    let detectedSiblingNames: string[] | undefined;

    // 1. Match existing student
    let matched: Student | undefined;
    if (incoming.studentCode) {
      matched = byCode.get(incoming.studentCode.trim().toUpperCase());
    }
    if (!matched && incoming.centerClass) {
      matched = byNameClass.get(`${normalizeName(incoming.fullName)}|${normalizeName(incoming.centerClass)}`);
    }
    if (!matched) {
      const sameNameList = byNameOnly.get(normalizeName(incoming.fullName)) || [];
      if (sameNameList.length === 1) {
        matched = sameNameList[0];
      } else if (sameNameList.length > 1 && pPhoneNorm) {
        matched = sameNameList.find((s) => normalizePhone(s.parentPhone) === pPhoneNorm);
      }
    }

    // 2. Auto-detect Parent <-> Student relationship from existing Families & Siblings
    const matchedFamily = existingFamilies.find((f) => {
      if (matched?.familyId && f.id === matched.familyId) return true;
      if (pPhoneNorm && normalizePhone(f.parentPhone) === pPhoneNorm) return true;
      if (
        incoming.parentEmails.length > 0 &&
        (f.parentEmails || []).some((em) => incoming.parentEmails.includes(normalizeEmail(em)))
      ) {
        return true;
      }
      return false;
    });

    if (matchedFamily) {
      detectedFamilyId = matchedFamily.id;
      const siblings = existingStudents
        .filter((s) => s.familyId === matchedFamily.id && s.id !== matched?.id)
        .map((s) => `${s.fullName} (${s.centerClass})`);
      if (siblings.length > 0) detectedSiblingNames = siblings;

      const filledBits: string[] = [];
      if (!incoming.parentName && matchedFamily.parentName) {
        incoming.parentName = matchedFamily.parentName;
        filledBits.push('Tên PH');
      }
      if (!incoming.parentPhone && matchedFamily.parentPhone) {
        incoming.parentPhone = matchedFamily.parentPhone;
        filledBits.push('SĐT PH');
      }
      if (!incoming.parentZalo && matchedFamily.parentZalo) {
        incoming.parentZalo = matchedFamily.parentZalo;
      }
      if (incoming.parentEmails.length === 0 && (matchedFamily.parentEmails || []).length > 0) {
        incoming.parentEmails = [...(matchedFamily.parentEmails || [])];
        filledBits.push('Gmail PH');
      }
      autoParentLinkNote = `Tự khớp hộ gia đình ${matchedFamily.parentName}${
        siblings.length > 0 ? ` · Anh/chị/em: ${siblings.join(', ')}` : ''
      }${filledBits.length > 0 ? ` · Tự điền ${filledBits.join(', ')}` : ''}`;
    } else if (pPhoneNorm && batchParentByPhone.has(pPhoneNorm)) {
      const siblingInfo = batchParentByPhone.get(pPhoneNorm)!;
      if (!incoming.parentName && siblingInfo.parentName) incoming.parentName = siblingInfo.parentName;
      if (incoming.parentEmails.length === 0 && siblingInfo.parentEmails.length > 0) {
        incoming.parentEmails = [...siblingInfo.parentEmails];
        autoParentLinkNote = `Tự suy luận Gmail PH từ dòng cùng SĐT phụ huynh (${incoming.parentPhone})`;
      }
    } else if (incoming.parentEmails.length > 0) {
      const firstEm = incoming.parentEmails[0];
      const byEmStudents = byParentEmail.get(firstEm) || [];
      if (byEmStudents.length > 0) {
        const ref = byEmStudents[0];
        if (!incoming.parentName && ref.parentName) incoming.parentName = ref.parentName;
        if (!incoming.parentPhone && ref.parentPhone) incoming.parentPhone = ref.parentPhone;
        autoParentLinkNote = `Tự nhận diện phụ huynh ${ref.parentName} qua Gmail (${firstEm})`;
      } else if (batchParentByEmail.has(firstEm)) {
        const bInfo = batchParentByEmail.get(firstEm)!;
        if (!incoming.parentPhone && bInfo.parentPhone) {
          incoming.parentPhone = bInfo.parentPhone;
          autoParentLinkNote = `Tự liên kết SĐT PH từ dòng cùng Gmail (${firstEm})`;
        }
      }
    } else if (matched && (matched.parentPhone || (matched.parentEmails || []).length > 0)) {
      autoParentLinkNote = `Đã liên kết phụ huynh ${matched.parentName || matched.parentPhone} trong hồ sơ cũ`;
    }

    // 3. Build field-by-field non-destructive Diffs if matched
    const diffs: GmailFieldDiff[] = [];
    if (matched) {
      const pushDiff = (
        field: GmailFieldDiff['field'],
        label: string,
        existingRaw: string,
        incomingRaw: string,
      ) => {
        const ex = existingRaw.trim();
        const inc = incomingRaw.trim();
        if (!inc || ex.toLowerCase() === inc.toLowerCase()) return;
        const isAdditive = ex.length === 0;
        diffs.push({
          field,
          label,
          existingValue: ex,
          incomingValue: inc,
          isAdditive,
          // Prioritize preserving old DB values: only auto-check additive (previously empty) fields!
          apply: isAdditive,
        });
      };

      pushDiff('studentEmail', 'Gmail học sinh', matched.studentEmail || '', incoming.studentEmail || '');
      pushDiff('studentPhone', 'SĐT học sinh', matched.studentPhone || '', incoming.studentPhone || '');
      pushDiff('parentName', 'Tên phụ huynh', matched.parentName || '', incoming.parentName || '');
      pushDiff('parentPhone', 'SĐT phụ huynh', matched.parentPhone || '', incoming.parentPhone || '');
      pushDiff('parentZalo', 'SĐT Zalo phụ huynh', matched.parentZalo || '', incoming.parentZalo || '');
      pushDiff('centerClass', 'Lớp trung tâm', matched.centerClass || '', incoming.centerClass || '');

      // For parentEmails: merge union as additive if new emails discovered!
      const existingEmails = (matched.parentEmails || []).map((e) => normalizeEmail(e)).filter(Boolean);
      const newlyDiscoveredParentEmails = incoming.parentEmails.filter((e) => !existingEmails.includes(e));
      if (newlyDiscoveredParentEmails.length > 0) {
        const merged = Array.from(new Set([...existingEmails, ...newlyDiscoveredParentEmails]));
        diffs.push({
          field: 'parentEmails',
          label: 'Gmail phụ huynh (bổ sung)',
          existingValue: existingEmails.join(', '),
          incomingValue: merged.join(', '),
          isAdditive: true,
          apply: true,
        });
      }
    }

    return {
      id: `gmerge-${idx + 1}-${matched?.id || 'new'}`,
      rowIndex: incoming.rowIndex,
      matchStatus: matched ? 'MATCHED_EXISTING' : 'NEW_STUDENT',
      matchedStudentId: matched?.id,
      matchedStudentCode: matched?.code,
      matchedStudentName: matched?.fullName,
      matchedClass: matched?.centerClass,
      autoParentLinkNote,
      detectedFamilyId,
      detectedSiblingNames,
      incoming,
      diffs,
      approveCreateNew: !matched,
    };
  });

  return {
    totalRows: candidates.length,
    matchedCount: candidates.filter((c) => c.matchStatus === 'MATCHED_EXISTING').length,
    newStudentCount: candidates.filter((c) => c.matchStatus === 'NEW_STUDENT').length,
    withNewFieldsCount: candidates.filter((c) => c.diffs.some((d) => d.isAdditive)).length,
    withConflictCount: candidates.filter((c) => c.diffs.some((d) => !d.isAdditive)).length,
    autoLinkedParentsCount: candidates.filter((c) => Boolean(c.autoParentLinkNote)).length,
    candidates,
  };
}
