import type { AttendanceRecord, ScoreRecord, Student } from '../types.ts';
import { isNumericAcademicScore } from './gdpt2018ScoreEngine.ts';
import {
  AWARD_CATALOG,
  type AwardType,
  type BrightTagCode,
  type LearningInterventionRecord,
  type LearningRadarOverviewPayload,
  type PracticeAttemptLite,
  type QuadrantKey,
  type RecitationLogLite,
  type RemedialKnowledgePack,
  type StudentAwardRecord,
  type StudentRadarEntry,
} from './learningRadarCatalog.ts';

export * from './learningRadarCatalog.ts';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function emptyBrightCounts(): Record<BrightTagCode, number> {
  return {
    'BRIGHT:SELF_STUDY': 0,
    'BRIGHT:CURIOUS': 0,
    'BRIGHT:CREATIVE_METHOD': 0,
    'BRIGHT:SELF_FIX': 0,
    'BRIGHT:PEER_HELP': 0,
  };
}

export function isInterventionOverdue(item: LearningInterventionRecord, nowMs = Date.now()): boolean {
  if (item.status === 'RESOLVED' || !item.slaDueAt) return false;
  const dueMs = new Date(item.slaDueAt).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function computeLearningRadarOverview(params: {
  students: Student[];
  scores: ScoreRecord[];
  attendance: AttendanceRecord[];
  recitations: RecitationLogLite[];
  practiceAttempts: PracticeAttemptLite[];
  interventions: LearningInterventionRecord[];
  awards: StudentAwardRecord[];
  remedialPacks: RemedialKnowledgePack[];
  nowMs?: number;
}): LearningRadarOverviewPayload {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff14d = nowMs - 14 * 86_400_000;
  const cutoff30d = nowMs - 30 * 86_400_000;

  const scoresByStudent = new Map<string, ScoreRecord[]>();
  for (const sc of (params.scores || []).filter((s) => isNumericAcademicScore(s))) {
    const arr = scoresByStudent.get(sc.studentId) || [];
    arr.push(sc);
    scoresByStudent.set(sc.studentId, arr);
  }

  const recitationsByStudent = new Map<string, RecitationLogLite[]>();
  for (const rec of params.recitations || []) {
    const ts = new Date(rec.sessionDate || 0).getTime();
    if (Number.isFinite(ts) && ts < cutoff30d) continue;
    const arr = recitationsByStudent.get(rec.studentId) || [];
    arr.push(rec);
    recitationsByStudent.set(rec.studentId, arr);
  }

  const practiceByStudent = new Map<string, PracticeAttemptLite[]>();
  for (const att of params.practiceAttempts || []) {
    const ts = new Date(att.createdAt || 0).getTime();
    if (Number.isFinite(ts) && ts < cutoff30d) continue;
    const arr = practiceByStudent.get(att.studentId) || [];
    arr.push(att);
    practiceByStudent.set(att.studentId, arr);
  }

  const openIntervByStudent = new Map<string, LearningInterventionRecord[]>();
  for (const inv of params.interventions || []) {
    if (inv.status === 'RESOLVED') continue;
    const arr = openIntervByStudent.get(inv.studentId) || [];
    arr.push(inv);
    openIntervByStudent.set(inv.studentId, arr);
  }

  const attAbsent30dByStudent = new Map<string, number>();
  for (const a of params.attendance || []) {
    const ts = new Date(a.date || 0).getTime();
    if (Number.isFinite(ts) && ts < cutoff30d) continue;
    if (a.status === 'ABSENT') {
      attAbsent30dByStudent.set(a.studentId, (attAbsent30dByStudent.get(a.studentId) || 0) + 1);
    }
  }

  const activeStudents = (params.students || []).filter((s) => s.status === 'ACTIVE');
  const quadrantCounts: Record<QuadrantKey, number> = {
    Q1_EXCEL_GROW: 0,
    Q2_RISING_EFFORT: 0,
    Q3_HIGH_STAGNANT: 0,
    Q4_PRIORITY_SUPPORT: 0,
  };
  let under5Count = 0;
  let scoreDropCount = 0;
  let missingRecitationCount = 0;
  let risingStarCount = 0;

  const entries: StudentRadarEntry[] = activeStudents.map((st) => {
    const stScores = [...(scoresByStudent.get(st.id) || [])].sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || '')),
    );
    const bySub = new Map<string, ScoreRecord[]>();
    for (const sc of stScores) {
      const key = String(sc.subject || 'Toán').trim();
      const list = bySub.get(key) || [];
      list.push(sc);
      bySub.set(key, list);
    }

    const latestSubScores: number[] = [];
    const baselineSubScores: number[] = [];
    let weakestSubject = st.enrolledSubjects?.[0] || 'Toán';
    let weakestScore: number | null = null;
    let strongestDeltaSubject = weakestSubject;
    let strongestDelta = -99;
    let isComebackHero = false;

    for (const [sub, list] of bySub.entries()) {
      const latest = list[list.length - 1];
      latestSubScores.push(latest.score);
      if (weakestScore === null || latest.score < weakestScore) {
        weakestScore = latest.score;
        weakestSubject = sub;
      }
      if (list.length >= 2) {
        const prior = list.slice(0, -1);
        const priorAvg = prior.reduce((acc, item) => acc + item.score, 0) / prior.length;
        baselineSubScores.push(priorAvg);
        const subDelta = latest.score - priorAvg;
        if (subDelta > strongestDelta) {
          strongestDelta = subDelta;
          strongestDeltaSubject = sub;
        }
        if (priorAvg < 5.0 && latest.score >= 5.5) isComebackHero = true;
      }
    }

    const latestScore =
      latestSubScores.length > 0
        ? round1(latestSubScores.reduce((a, b) => a + b, 0) / latestSubScores.length)
        : null;
    const baselineScore =
      baselineSubScores.length > 0
        ? round1(baselineSubScores.reduce((a, b) => a + b, 0) / baselineSubScores.length)
        : null;
    const deltaScore =
      latestScore !== null && baselineScore !== null ? round1(latestScore - baselineScore) : null;
    if (baselineScore !== null && latestScore !== null && baselineScore < 5.0 && latestScore >= 5.5) {
      isComebackHero = true;
    }

    const under5CountStudent = stScores.filter((sc) => sc.score < 5.0).length;
    const repeatUnder5Count = stScores.slice(-3).filter((sc) => sc.score < 5.0).length;
    const recs = recitationsByStudent.get(st.id) || [];
    const brightCounts = emptyBrightCounts();
    let goodRec = 0;
    let missingHw14d = 0;
    for (const r of recs) {
      if (r.status === 'GOOD') goodRec++;
      const ts = new Date(r.sessionDate || 0).getTime();
      if (r.status === 'MISSING_HW' && (!Number.isFinite(ts) || ts >= cutoff14d)) missingHw14d++;
      for (const t of r.tags || []) {
        if (t in brightCounts) brightCounts[t as BrightTagCode] += 1;
      }
    }
    const goodRecitationRate = recs.length > 0 ? Math.round((goodRec / recs.length) * 100) : 0;

    const attempts = practiceByStudent.get(st.id) || [];
    const attemptsBySlug = new Map<string, number[]>();
    for (const a of attempts) {
      const arr = attemptsBySlug.get(a.topicSlug) || [];
      arr.push(a.score10);
      attemptsBySlug.set(a.topicSlug, arr);
    }
    let improvedPracticeRetry = false;
    for (const arr of attemptsBySlug.values()) {
      if (arr.length >= 2 && arr[arr.length - 1] > arr[0]) {
        improvedPracticeRetry = true;
        break;
      }
    }

    const masteryScore = latestScore !== null ? clamp(Math.round(latestScore * 10), 0, 100) : 60;
    const personalGrowthScore = clamp(
      deltaScore !== null ? 60 + Math.round(deltaScore * 18) + (isComebackHero ? 10 : 0) : 60,
      10,
      100,
    );
    const selfBrightSum =
      brightCounts['BRIGHT:SELF_STUDY'] +
      brightCounts['BRIGHT:CURIOUS'] +
      brightCounts['BRIGHT:SELF_FIX'];
    const selfLearningScore = clamp(
      60 +
        (recs.length > 0 ? Math.round((goodRec / recs.length) * 20) : 0) +
        selfBrightSum * 8 +
        attempts.length * 5 -
        missingHw14d * 10,
      10,
      100,
    );
    const smartThinkingScore = clamp(
      55 +
        brightCounts['BRIGHT:CREATIVE_METHOD'] * 15 +
        brightCounts['BRIGHT:PEER_HELP'] * 12 +
        (improvedPracticeRetry ? 8 : 0),
      20,
      100,
    );
    const holisticIndex = Math.round(
      masteryScore * 0.35 +
        personalGrowthScore * 0.3 +
        selfLearningScore * 0.2 +
        smartThinkingScore * 0.15,
    );
    const totalBrightTags30d =
      selfBrightSum + brightCounts['BRIGHT:CREATIVE_METHOD'] + brightCounts['BRIGHT:PEER_HELP'];

    const isUnder5 =
      (latestScore !== null && latestScore < 5.0) || (weakestScore !== null && weakestScore < 5.0);
    const isDrop = deltaScore !== null && deltaScore <= -1.0;

    let quadrant: QuadrantKey;
    if (latestScore !== null && latestScore >= 7.5) {
      quadrant =
        (deltaScore === null || deltaScore > -0.5) && (personalGrowthScore + selfLearningScore) / 2 >= 65
          ? 'Q1_EXCEL_GROW'
          : 'Q3_HIGH_STAGNANT';
    } else if (isUnder5 || isDrop || missingHw14d >= 2) {
      quadrant = 'Q4_PRIORITY_SUPPORT';
    } else if ((deltaScore !== null && deltaScore >= 0.5) || totalBrightTags30d >= 2 || selfLearningScore >= 65) {
      quadrant = 'Q2_RISING_EFFORT';
    } else {
      quadrant = 'Q4_PRIORITY_SUPPORT';
    }

    quadrantCounts[quadrant] += 1;
    if (isUnder5) under5Count += 1;
    if (isDrop) scoreDropCount += 1;
    if (missingHw14d >= 2) missingRecitationCount += 1;
    if (isComebackHero || (deltaScore !== null && deltaScore >= 1.0) || totalBrightTags30d >= 2 || smartThinkingScore >= 70) {
      risingStarCount += 1;
    }

    const under5EffortType: 'NONE' | 'TRYING_HARD' | 'HABIT_SUPPORT' = !isUnder5
      ? 'NONE'
      : totalBrightTags30d > 0 && missingHw14d < 2
        ? 'TRYING_HARD'
        : 'HABIT_SUPPORT';

    const suggestedAwards: Array<{ awardType: AwardType; title: string; reason: string }> = [];
    const pushAward = (type: AwardType, customReason?: string) => {
      const meta = AWARD_CATALOG.find((a) => a.type === type);
      if (!meta || suggestedAwards.some((x) => x.awardType === type)) return;
      suggestedAwards.push({ awardType: type, title: meta.title, reason: customReason || meta.defaultReason });
    };
    if (isComebackHero) pushAward('COMEBACK_HERO', `Bứt phá từ nền ${baselineScore?.toFixed(1) ?? '<5.0'} lên ${latestScore?.toFixed(1) ?? '>=5.5'} điểm.`);
    if (deltaScore !== null && deltaScore >= 1.0) pushAward('MOST_IMPROVED', `Tăng +${deltaScore.toFixed(1)} điểm so với nền riêng (${baselineScore?.toFixed(1)} → ${latestScore?.toFixed(1)}, nổi bật ${strongestDeltaSubject}).`);
    if (latestScore !== null && latestScore >= 8.5 && missingHw14d === 0) pushAward('EXCELLENCE', `Đạt TBM xuất sắc ${latestScore.toFixed(1)}/10 cùng nề nếp ổn định.`);
    if (brightCounts['BRIGHT:CREATIVE_METHOD'] >= 1) pushAward('CREATIVE_THINKER', `Được GV ghi nhận ${brightCounts['BRIGHT:CREATIVE_METHOD']} lần giải nhanh / tư duy sáng tạo.`);
    if (brightCounts['BRIGHT:SELF_STUDY'] >= 2 || attempts.length >= 3) pushAward('SELF_STUDY_FLAME', `Chủ động tự học (${brightCounts['BRIGHT:SELF_STUDY']} điểm sáng, ${attempts.length} lượt tự luyện).`);
    if (brightCounts['BRIGHT:CURIOUS'] + brightCounts['BRIGHT:SELF_FIX'] >= 2) pushAward('CURIOSITY_STAR', `Tích cực hỏi bài sâu & tự sửa lỗi sai (${brightCounts['BRIGHT:CURIOUS'] + brightCounts['BRIGHT:SELF_FIX']} lần).`);
    if (brightCounts['BRIGHT:PEER_HELP'] >= 1) pushAward('PEER_MENTOR', 'Chủ động giảng lại bài và đồng hành giúp bạn cùng nhóm tiến bộ.');
    if (recs.length >= 3 && goodRec === recs.length && (attAbsent30dByStudent.get(st.id) || 0) === 0) pushAward('DILIGENCE_STAR', `Chuyên cần 100%, trả bài đạt tốt liên tục ${recs.length} buổi.`);
    if (latestScore !== null && latestScore >= 8.0 && brightCounts['BRIGHT:SELF_FIX'] >= 1) pushAward('SMART_STRATEGIST', `Phong độ cao (${latestScore.toFixed(1)}/10) kết hợp thói quen tự rà lỗi.`);

    const openList = openIntervByStudent.get(st.id) || [];
    return {
      studentId: st.id,
      studentCode: st.code,
      fullName: st.fullName,
      grade: st.grade,
      centerClass: st.centerClass,
      school: st.school,
      homeroomTeacher: st.homeroomTeacher || 'Cô Mẫn',
      parentName: st.parentName || '',
      parentPhone: st.parentPhone || '',
      holistic: {
        masteryScore,
        personalGrowthScore,
        selfLearningScore,
        smartThinkingScore,
        holisticIndex,
        baselineScore,
        latestScore,
        deltaScore,
        quadrant,
        brightTagCounts: brightCounts,
        under5Count: under5CountStudent,
        repeatUnder5Count,
        isComebackHero,
      },
      weakestSubject,
      weakestScore,
      strongestDeltaSubject,
      missingHw14d,
      goodRecitationRate,
      recitationCount30d: recs.length,
      practiceAttempts30d: attempts.length,
      totalBrightTags30d,
      under5EffortType,
      suggestedAwards,
      openInterventionsCount: openList.length,
      overdueInterventionsCount: openList.filter((inv) => isInterventionOverdue(inv, nowMs)).length,
    };
  });

  const openInterventions = (params.interventions || []).filter((i) => i.status !== 'RESOLVED');
  return {
    ok: true,
    generatedAt: new Date(nowMs).toISOString(),
    summary: {
      totalStudents: activeStudents.length,
      under5Count,
      scoreDropCount,
      missingRecitationCount,
      risingStarCount,
      openInterventionsCount: openInterventions.length,
      overdueSlaCount: openInterventions.filter((i) => isInterventionOverdue(i, nowMs)).length,
      quadrantCounts,
    },
    entries,
    interventions: params.interventions || [],
    awards: params.awards || [],
    remedialPacks: params.remedialPacks || [],
  };
}

export function matchRemedialPacksForStudent(
  packs: RemedialKnowledgePack[],
  grade: number,
  subject: string,
): RemedialKnowledgePack[] {
  const normSub = String(subject || '').toLowerCase();
  return [...packs]
    .filter((p) => {
      const gradeOk = grade >= p.gradeMin - 1 && grade <= p.gradeMax + 1;
      const subLower = p.subject.toLowerCase();
      const subOk =
        !normSub ||
        subLower.includes(normSub) ||
        normSub.includes(subLower) ||
        (normSub.includes('lý') && subLower.includes('khtn')) ||
        (normSub.includes('hóa') && subLower.includes('khtn'));
      return gradeOk && subOk;
    })
    .sort((a, b) => {
      const aExact = grade >= a.gradeMin && grade <= a.gradeMax ? 0 : 1;
      const bExact = grade >= b.gradeMin && grade <= b.gradeMax ? 0 : 1;
      return aExact - bExact;
    });
}

export function buildManagementRadarSummaryText(overview: LearningRadarOverviewPayload): string {
  const { summary, entries } = overview;
  const topUnder5 = entries
    .filter((e) => e.under5EffortType !== 'NONE')
    .slice(0, 4)
    .map(
      (e) =>
        `${e.fullName} (${e.centerClass}, ${e.weakestSubject} ${e.weakestScore?.toFixed(1) ?? '<5.0'}${e.under5EffortType === 'TRYING_HARD' ? ' · đang nỗ lực' : ''})`,
    )
    .join(', ');
  const topRising = entries
    .filter((e) => e.suggestedAwards.length > 0)
    .slice(0, 4)
    .map((e) => `${e.fullName} (${e.suggestedAwards[0].title})`)
    .join(', ');
  return [
    `📊 [RADAR NHÂN TRÍ · THƯỚC ĐÔI] HS dưới 5.0: ${summary.under5Count} em · Phiếu kèm SLA 48h đang mở: ${summary.openInterventionsCount} (${summary.overdueSlaCount} quá hạn).`,
    topUnder5
      ? `🔴 Cần gỡ nút thắt tuần này: ${topUnder5}.`
      : `✅ Chưa ghi nhận HS dưới 5.0 cần can thiệp khẩn.`,
    topRising
      ? `🌟 Điểm sáng & đề xuất khen thưởng (${summary.risingStarCount} em): ${topRising}.`
      : `🌟 Đang theo dõi ${summary.totalStudents} học sinh trên bản đồ 4 góc phần tư.`,
  ].join('\n');
}
