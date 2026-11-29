import type { DatabaseState, ScoreRecord, Student } from '../types';
import {
  SUBJECTS_23,
  SUBJECT_BY_CODE,
  calculateFullYearSummary,
  calculateSemesterSummary,
  extractStudentSubjectSemesterRow,
  getGradeCurriculum,
  getStudentEnrollmentConfig,
  isGdptEligibleStudent,
  normalizeGdptGradeLevel,
  type GdptBatchUpsertItem,
  type GdptPassStatus,
  type GdptScoreType,
} from './gdpt2018ScoreEngine';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

export interface GdptGradebookQueryParams {
  academicYear?: string;
  grade?: number;
  subjectCode?: string;
  semester?: 1 | 2;
  studentId?: string;
}

export interface GdptD1SyncResult {
  syncedToD1: boolean;
  upsertedEntries: number;
  deletedEntries: number;
  updatedSummaries: number;
}

let d1SchemaReady = false;

const GDPT_SCORE_TYPE_TO_SQL: Record<
  GdptScoreType,
  { sqlType: GdptScoreType; weight: 1 | 2 | 3 }
> = {
  TX: { sqlType: 'TX', weight: 1 },
  CHUYEN_DE: { sqlType: 'CHUYEN_DE', weight: 1 },
  GK: { sqlType: 'GK', weight: 2 },
  CK: { sqlType: 'CK', weight: 3 },
};

function sanitizeAcademicYear(raw?: string): string {
  const cleaned = String(raw || '2025-2026').trim();
  if (/^\d{4}-\d{4}$/.test(cleaned)) return cleaned;
  return '2025-2026';
}

function parseGdptCellFromItem(
  item: GdptBatchUpsertItem,
  defaultAcademicYear: string,
): {
  academicYear: string;
  subjectCode: string;
  semester: 1 | 2;
  scoreType: GdptScoreType;
  txIndex: number;
  scoreValue: number | null;
  passStatus: GdptPassStatus | null;
  deleteCell: boolean;
  teacherComment: string;
} | null {
  if (item.gdptSqlRow && SUBJECT_BY_CODE.has(item.gdptSqlRow.subjectCode)) {
    const r = item.gdptSqlRow;
    const isDelete = Boolean(item.delete) || (r.scoreValue === null && r.passStatus === null);
    return {
      academicYear: sanitizeAcademicYear(r.academicYear || defaultAcademicYear),
      subjectCode: r.subjectCode,
      semester: r.semester === 2 ? 2 : 1,
      scoreType: r.scoreType,
      txIndex: r.scoreType === 'TX' ? Math.max(1, Math.min(4, Number(r.txIndex) || 1)) : 1,
      scoreValue:
        !isDelete && typeof r.scoreValue === 'number' && Number.isFinite(r.scoreValue)
          ? Math.max(0, Math.min(10, Math.round(r.scoreValue * 10) / 10))
          : null,
      passStatus: !isDelete && (r.passStatus === 'DAT' || r.passStatus === 'CHUA_DAT') ? r.passStatus : null,
      deleteCell: isDelete,
      teacherComment: String(r.teacherComment || item.aiSummary || '').trim().slice(0, 500),
    };
  }

  // Fallback parser for delete rows (id format: gdpt_2025-2026_<studentId>_<subjectCode>_HK<1|2>_<scoreType>_<txIndex>)
  const idStr = String(item.id || '');
  const tailMatch = idStr.match(/_HK(1|2)_(TX|GK|CK|CHUYEN_DE)_(\d+)$/);
  if (!tailMatch) return null;

  const yearMatch = idStr.match(/^gdpt_(\d{4}-\d{4})_/);
  const academicYear = sanitizeAcademicYear(yearMatch?.[1] || defaultAcademicYear);
  const semester = (Number(tailMatch[1]) === 2 ? 2 : 1) as 1 | 2;
  const scoreType = tailMatch[2] as GdptScoreType;
  const txIndex = scoreType === 'TX' ? Math.max(1, Math.min(4, Number(tailMatch[3]) || 1)) : 1;

  // Match known subject code suffix right before _HK...
  const prefixBeforeHk = idStr.slice(0, idStr.length - tailMatch[0].length);
  let matchedSubjectCode: string | null = null;
  for (const subj of SUBJECTS_23) {
    if (prefixBeforeHk.endsWith(`_${subj.code}`)) {
      if (!matchedSubjectCode || subj.code.length > matchedSubjectCode.length) {
        matchedSubjectCode = subj.code;
      }
    }
  }
  if (!matchedSubjectCode) return null;

  const subjMeta = SUBJECT_BY_CODE.get(matchedSubjectCode);
  if (!subjMeta) return null;

  const isDelete = Boolean(item.delete);
  let scoreValue: number | null = null;
  let passStatus: GdptPassStatus | null = null;
  if (!isDelete) {
    if (subjMeta.evaluationType === 'PASS_FAIL') {
      passStatus = Number(item.score) >= 5 ? 'DAT' : 'CHUA_DAT';
    } else if (Number.isFinite(Number(item.score))) {
      scoreValue = Math.max(0, Math.min(10, Math.round(Number(item.score) * 10) / 10));
    }
  }

  return {
    academicYear,
    subjectCode: matchedSubjectCode,
    semester,
    scoreType,
    txIndex,
    scoreValue,
    passStatus,
    deleteCell: isDelete || (scoreValue === null && passStatus === null),
    teacherComment: String(item.aiSummary || '').trim().slice(0, 500),
  };
}

export async function ensureGdptD1Schema(db: D1DatabaseLike): Promise<void> {
  if (d1SchemaReady) return;

  const ddlStatements: D1PreparedStatementLike[] = [
    db.prepare(
      `CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        student_code TEXT UNIQUE,
        full_name TEXT NOT NULL,
        date_of_birth TEXT,
        current_class_id INTEGER,
        grade INTEGER NOT NULL,
        level TEXT NOT NULL CHECK (level IN ('CAP_1', 'CAP_2', 'CAP_3')),
        center_class TEXT NOT NULL,
        school_class TEXT,
        school TEXT,
        homeroom_teacher TEXT,
        room TEXT,
        parent_name TEXT,
        parent_phone TEXT,
        parent_zalo TEXT,
        package_type TEXT NOT NULL CHECK (package_type IN ('TUTORING', 'ALL_IN_ONE', 'PER_SUBJECT')),
        has_boarding INTEGER DEFAULT 0,
        has_shuttle INTEGER DEFAULT 0,
        annual_prepaid INTEGER DEFAULT 0,
        pe_conflict_day TEXT,
        pe_conflict_shift TEXT,
        evening_makeup_slot TEXT,
        enrolled_subjects_json TEXT NOT NULL,
        status TEXT DEFAULT 'ACTIVE',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS academic_years (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(20) NOT NULL UNIQUE,
        is_active BOOLEAN DEFAULT 0
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code VARCHAR(20) NOT NULL UNIQUE,
        name VARCHAR(100) NOT NULL,
        evaluation_type VARCHAR(15) NOT NULL CHECK (evaluation_type IN ('SCORE', 'PASS_FAIL'))
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS student_subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        has_study_topic BOOLEAN DEFAULT 0,
        is_exempted BOOLEAN DEFAULT 0,
        UNIQUE (student_id, academic_year_id, subject_id)
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS score_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_subject_id INTEGER NOT NULL REFERENCES student_subjects(id) ON DELETE CASCADE,
        semester SMALLINT NOT NULL CHECK (semester IN (1, 2)),
        score_type VARCHAR(15) NOT NULL CHECK (score_type IN ('TX', 'GK', 'CK', 'CHUYEN_DE')),
        tx_index SMALLINT DEFAULT 1,
        weight SMALLINT NOT NULL CHECK (weight IN (1, 2, 3)),
        score_value NUMERIC(3, 1) CHECK (score_value >= 0.0 AND score_value <= 10.0),
        pass_status VARCHAR(10) CHECK (pass_status IN ('DAT', 'CHUA_DAT')),
        recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CHECK (
          (score_value IS NOT NULL AND pass_status IS NULL) OR
          (score_value IS NULL AND pass_status IS NOT NULL)
        )
      )`,
    ),
    db.prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_score_entries_cell
       ON score_entries(student_subject_id, semester, score_type, tx_index)`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS subject_summaries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_subject_id INTEGER NOT NULL REFERENCES student_subjects(id) ON DELETE CASCADE,
        period VARCHAR(10) NOT NULL CHECK (period IN ('HK1', 'HK2', 'FULL_YEAR')),
        avg_score NUMERIC(3, 1) CHECK (avg_score >= 0.0 AND avg_score <= 10.0),
        pass_status VARCHAR(10) CHECK (pass_status IN ('DAT', 'CHUA_DAT')),
        teacher_comment TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (student_subject_id, period)
      )`,
    ),
    db.prepare(`INSERT OR IGNORE INTO academic_years (name, is_active) VALUES (?, ?)`).bind('2025-2026', 1),
    db.prepare(`INSERT OR IGNORE INTO academic_years (name, is_active) VALUES (?, ?)`).bind('2026-2027', 1),
  ];

  for (const subj of SUBJECTS_23) {
    ddlStatements.push(
      db
        .prepare(`INSERT OR IGNORE INTO subjects (code, name, evaluation_type) VALUES (?, ?, ?)`)
        .bind(subj.code, subj.name, subj.evaluationType),
    );
  }

  await db.batch(ddlStatements);
  d1SchemaReady = true;
}

export function resetGdptD1SchemaCacheForTests(): void {
  d1SchemaReady = false;
}

async function runBatched(db: D1DatabaseLike, statements: D1PreparedStatementLike[]): Promise<void> {
  const CHUNK_SIZE = 75;
  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    const slice = statements.slice(i, i + CHUNK_SIZE);
    if (slice.length > 0) {
      await db.batch(slice);
    }
  }
}

export async function syncGdptBatchToD1(
  db: D1DatabaseLike,
  students: Student[],
  rows: GdptBatchUpsertItem[],
  allScoresAfterMutation: ScoreRecord[],
  defaultAcademicYear = '2025-2026',
): Promise<GdptD1SyncResult> {
  if (!rows.length) {
    return { syncedToD1: true, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
  }

  await ensureGdptD1Schema(db);

  const studentByCode = new Map<string, Student>();
  const studentById = new Map<string, Student>();
  for (const st of students) {
    studentById.set(st.id, st);
    studentByCode.set(st.code.toUpperCase(), st);
  }

  const touchedYears = new Set<string>([sanitizeAcademicYear(defaultAcademicYear)]);
  interface ParsedMutation {
    student: Student;
    academicYear: string;
    subjectCode: string;
    semester: 1 | 2;
    scoreType: GdptScoreType;
    txIndex: number;
    deleteCell: boolean;
    scoreValue: number | null;
    passStatus: GdptPassStatus | null;
    teacherComment: string;
  }

  const parsedMutations: ParsedMutation[] = [];
  const touchedStudentSubjects = new Map<
    string,
    { student: Student; academicYear: string; subjectCode: string }
  >();

  for (const row of rows) {
    const rawStudentKey = String(row.studentId || '').trim();
    const student =
      studentById.get(rawStudentKey) || studentByCode.get(rawStudentKey.toUpperCase());
    if (!student || !isGdptEligibleStudent(student)) continue;

    // Enrollment config row: touch student's grade curriculum so has_study_topic & is_exempted stay synced
    if (String(row.id || '').startsWith('gdpt-cfg_') || row.subject === 'GDPT2018_ENROLLMENT_CONFIG') {
      const year = sanitizeAcademicYear(defaultAcademicYear);
      touchedYears.add(year);
      const gradeLevel = normalizeGdptGradeLevel(student.grade, student.centerClass);
      for (const cur of getGradeCurriculum(gradeLevel)) {
        const key = `${student.id}::${year}::${cur.subjectCode}`;
        touchedStudentSubjects.set(key, { student, academicYear: year, subjectCode: cur.subjectCode });
      }
      continue;
    }

    const parsed = parseGdptCellFromItem(row, defaultAcademicYear);
    if (!parsed) continue;

    touchedYears.add(parsed.academicYear);
    parsedMutations.push({
      student,
      academicYear: parsed.academicYear,
      subjectCode: parsed.subjectCode,
      semester: parsed.semester,
      scoreType: parsed.scoreType,
      txIndex: parsed.txIndex,
      deleteCell: parsed.deleteCell,
      scoreValue: parsed.scoreValue,
      passStatus: parsed.passStatus,
      teacherComment: parsed.teacherComment,
    });

    const key = `${student.id}::${parsed.academicYear}::${parsed.subjectCode}`;
    touchedStudentSubjects.set(key, {
      student,
      academicYear: parsed.academicYear,
      subjectCode: parsed.subjectCode,
    });
  }

  if (touchedStudentSubjects.size === 0) {
    return { syncedToD1: true, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
  }

  const yearIdMap = new Map<string, number>();
  for (const yearName of touchedYears) {
    await db
      .prepare(`INSERT OR IGNORE INTO academic_years (name, is_active) VALUES (?, ?)`)
      .bind(yearName, 1)
      .run();
    const row = await db
      .prepare(`SELECT id FROM academic_years WHERE name = ?`)
      .bind(yearName)
      .first<{ id: number }>();
    if (row && typeof row.id === 'number') {
      yearIdMap.set(yearName, row.id);
    }
  }

  const subjectIdMap = new Map<string, number>();
  const subjectRows = await db.prepare(`SELECT id, code FROM subjects`).all<{ id: number; code: string }>();
  for (const sr of subjectRows.results || []) {
    subjectIdMap.set(sr.code, sr.id);
  }

  // Upsert minimal student records so FK student_subjects.student_id -> students(id) is always satisfied
  const uniqueStudents = new Map<string, Student>();
  for (const entry of touchedStudentSubjects.values()) {
    uniqueStudents.set(entry.student.id, entry.student);
  }

  const studentEnsureStatements: D1PreparedStatementLike[] = [];
  for (const st of uniqueStudents.values()) {
    const safeLevel = st.level === 'CAP_1' || st.level === 'CAP_2' || st.level === 'CAP_3' ? st.level : 'CAP_2';
    const safePackage =
      st.packageType === 'TUTORING' || st.packageType === 'ALL_IN_ONE' || st.packageType === 'PER_SUBJECT'
        ? st.packageType
        : 'ALL_IN_ONE';
    studentEnsureStatements.push(
      db
        .prepare(
          `INSERT INTO students (
            id, code, student_code, full_name, grade, level, center_class, school_class, school,
            homeroom_teacher, room, parent_name, parent_phone, parent_zalo, package_type,
            enrolled_subjects_json, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            full_name = excluded.full_name,
            grade = excluded.grade,
            center_class = excluded.center_class,
            school = excluded.school,
            status = excluded.status`,
        )
        .bind(
          st.id,
          st.code,
          st.code,
          st.fullName,
          Number(st.grade) || 6,
          safeLevel,
          st.centerClass || '6A',
          st.schoolClass || '',
          st.school || '',
          st.homeroomTeacher || '',
          st.room || '',
          st.parentName || '',
          st.parentPhone || '',
          st.parentZalo || '',
          safePackage,
          JSON.stringify(st.enrolledSubjects || []),
          st.status || 'ACTIVE',
        ),
    );
  }
  await runBatched(db, studentEnsureStatements);

  // Upsert student_subjects rows
  const studentSubjectIdMap = new Map<string, number>();
  const ssUpsertStatements: D1PreparedStatementLike[] = [];

  for (const item of touchedStudentSubjects.values()) {
    const academicYearId = yearIdMap.get(item.academicYear);
    const subjectId = subjectIdMap.get(item.subjectCode);
    if (!academicYearId || !subjectId) continue;

    const cfg = getStudentEnrollmentConfig(item.student, allScoresAfterMutation, item.academicYear);
    const hasStudyTopic = cfg.studyTopicCodes.includes(item.subjectCode) ? 1 : 0;
    const isExempted = cfg.exemptedCodes.includes(item.subjectCode) ? 1 : 0;

    ssUpsertStatements.push(
      db
        .prepare(
          `INSERT INTO student_subjects (student_id, academic_year_id, subject_id, has_study_topic, is_exempted)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(student_id, academic_year_id, subject_id) DO UPDATE SET
             has_study_topic = excluded.has_study_topic,
             is_exempted = excluded.is_exempted`,
        )
        .bind(item.student.id, academicYearId, subjectId, hasStudyTopic, isExempted),
    );
  }
  await runBatched(db, ssUpsertStatements);

  for (const [key, item] of touchedStudentSubjects.entries()) {
    const academicYearId = yearIdMap.get(item.academicYear);
    const subjectId = subjectIdMap.get(item.subjectCode);
    if (!academicYearId || !subjectId) continue;
    const found = await db
      .prepare(
        `SELECT id FROM student_subjects WHERE student_id = ? AND academic_year_id = ? AND subject_id = ?`,
      )
      .bind(item.student.id, academicYearId, subjectId)
      .first<{ id: number }>();
    if (found && typeof found.id === 'number') {
      studentSubjectIdMap.set(key, found.id);
    }
  }

  // Batch upsert/delete score_entries
  const entryAndSummaryStatements: D1PreparedStatementLike[] = [];
  let upsertedEntries = 0;
  let deletedEntries = 0;

  for (const mut of parsedMutations) {
    const key = `${mut.student.id}::${mut.academicYear}::${mut.subjectCode}`;
    const studentSubjectId = studentSubjectIdMap.get(key);
    if (!studentSubjectId) continue;

    const mapping = GDPT_SCORE_TYPE_TO_SQL[mut.scoreType];
    if (mut.deleteCell) {
      entryAndSummaryStatements.push(
        db
          .prepare(
            `DELETE FROM score_entries
             WHERE student_subject_id = ? AND semester = ? AND score_type = ? AND tx_index = ?`,
          )
          .bind(studentSubjectId, mut.semester, mapping.sqlType, mut.txIndex),
      );
      deletedEntries += 1;
    } else {
      entryAndSummaryStatements.push(
        db
          .prepare(
            `INSERT INTO score_entries (
              student_subject_id, semester, score_type, tx_index, weight, score_value, pass_status, recorded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(student_subject_id, semester, score_type, tx_index) DO UPDATE SET
              weight = excluded.weight,
              score_value = excluded.score_value,
              pass_status = excluded.pass_status,
              recorded_at = CURRENT_TIMESTAMP`,
          )
          .bind(
            studentSubjectId,
            mut.semester,
            mapping.sqlType,
            mut.txIndex,
            mapping.weight,
            mut.scoreValue,
            mut.passStatus,
          ),
      );
      upsertedEntries += 1;
    }
  }

  // Recompute and cache HK1, HK2, and FULL_YEAR summaries in subject_summaries
  let updatedSummaries = 0;
  for (const [key, item] of touchedStudentSubjects.entries()) {
    const studentSubjectId = studentSubjectIdMap.get(key);
    if (!studentSubjectId) continue;

    const subjMeta = SUBJECT_BY_CODE.get(item.subjectCode);
    if (!subjMeta) continue;

    const hk1Row = extractStudentSubjectSemesterRow(
      item.student,
      item.subjectCode,
      1,
      allScoresAfterMutation,
      item.academicYear,
    );
    const hk2Row = extractStudentSubjectSemesterRow(
      item.student,
      item.subjectCode,
      2,
      allScoresAfterMutation,
      item.academicYear,
    );
    const hk1Summary = calculateSemesterSummary(hk1Row);
    const hk2Summary = calculateSemesterSummary(hk2Row);
    const fullYearSummary = calculateFullYearSummary(
      subjMeta.evaluationType,
      hk1Summary,
      hk2Summary,
    );

    const periods: Array<{
      period: 'HK1' | 'HK2' | 'FULL_YEAR';
      avgScore: number | null;
      passStatus: GdptPassStatus | null;
      comment: string;
    }> = [
      {
        period: 'HK1',
        avgScore: hk1Summary.avgScore,
        passStatus: hk1Summary.passStatus,
        comment: hk1Row.teacherComment || '',
      },
      {
        period: 'HK2',
        avgScore: hk2Summary.avgScore,
        passStatus: hk2Summary.passStatus,
        comment: hk2Row.teacherComment || '',
      },
      {
        period: 'FULL_YEAR',
        avgScore: fullYearSummary.avgScore,
        passStatus: fullYearSummary.passStatus,
        comment: hk2Row.teacherComment || hk1Row.teacherComment || '',
      },
    ];

    for (const p of periods) {
      if (p.avgScore === null && p.passStatus === null && !p.comment) continue;
      entryAndSummaryStatements.push(
        db
          .prepare(
            `INSERT INTO subject_summaries (student_subject_id, period, avg_score, pass_status, teacher_comment, updated_at)
             VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(student_subject_id, period) DO UPDATE SET
               avg_score = excluded.avg_score,
               pass_status = excluded.pass_status,
               teacher_comment = excluded.teacher_comment,
               updated_at = CURRENT_TIMESTAMP`,
          )
          .bind(studentSubjectId, p.period, p.avgScore, p.passStatus, p.comment || null),
      );
      updatedSummaries += 1;
    }
  }

  await runBatched(db, entryAndSummaryStatements);

  return {
    syncedToD1: true,
    upsertedEntries,
    deletedEntries,
    updatedSummaries,
  };
}

export async function queryGdptGradebook(
  state: DatabaseState,
  params: GdptGradebookQueryParams,
  db?: D1DatabaseLike,
) {
  const academicYear = sanitizeAcademicYear(params.academicYear);
  const semester: 1 | 2 = params.semester === 2 ? 2 : 1;
  const requestedGrade =
    typeof params.grade === 'number' && params.grade >= 6 && params.grade <= 12 ? params.grade : undefined;
  const requestedSubject = params.subjectCode ? params.subjectCode.trim().toUpperCase() : undefined;

  const eligibleStudents = state.students.filter((st) => {
    if (!isGdptEligibleStudent(st)) return false;
    if (params.studentId && st.id !== params.studentId) return false;
    const g = normalizeGdptGradeLevel(st.grade, st.centerClass);
    if (requestedGrade && g !== requestedGrade) return false;
    return true;
  });

  const rows = eligibleStudents.flatMap((st) => {
    const gradeLevel = normalizeGdptGradeLevel(st.grade, st.centerClass);
    const curriculum = getGradeCurriculum(gradeLevel).filter((c) =>
      requestedSubject ? c.subjectCode === requestedSubject : true,
    );
    return curriculum.map((item) => {
      const row = extractStudentSubjectSemesterRow(
        st,
        item.subjectCode,
        semester,
        state.scores,
        academicYear,
      );
      const summary = calculateSemesterSummary(row);
      return {
        studentId: st.id,
        studentCode: st.code,
        studentName: st.fullName,
        centerClass: st.centerClass,
        gradeLevel,
        academicYear,
        semester,
        subjectCode: item.subjectCode,
        subjectName: item.subjectName,
        evaluationType: item.evaluationType,
        requiredTxCount: item.requiredTxCount,
        row,
        summary,
      };
    });
  });

  let d1SummaryCount = 0;
  let storageBackend: 'D1_RELATIONAL' | 'STATE_JSON' = 'STATE_JSON';
  if (db) {
    try {
      await ensureGdptD1Schema(db);
      const countRow = await db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM subject_summaries ss
           JOIN student_subjects sts ON sts.id = ss.student_subject_id
           JOIN academic_years ay ON ay.id = sts.academic_year_id
           WHERE ay.name = ?`,
        )
        .bind(academicYear)
        .first<{ cnt: number }>();
      d1SummaryCount = Number(countRow?.cnt || 0);
      storageBackend = 'D1_RELATIONAL';
    } catch {
      storageBackend = 'STATE_JSON';
    }
  }

  return {
    academicYear,
    semester,
    grade: requestedGrade ?? null,
    subjectCode: requestedSubject ?? null,
    totalRows: rows.length,
    d1SummaryCount,
    storageBackend,
    stateVersion: state.stateVersion ?? 1,
    rows,
  };
}
