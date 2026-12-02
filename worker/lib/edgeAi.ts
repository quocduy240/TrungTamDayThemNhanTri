// Phase 3: Cloudflare Workers AI + Edge Hybrid Semantic Search Engine
import type { DatabaseState } from '../../src/types.ts';
import type { EdgeAiSearchHit, WorkerEnv } from './types.ts';

function normalizeVi(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTextRelevance(haystack: string, rawQuery: string, tokens: string[]): number {
  const normHay = normalizeVi(haystack);
  if (!normHay || !rawQuery) return 0;
  let score = 0;
  if (normHay.includes(rawQuery)) score += 12;
  for (const tok of tokens) {
    if (tok.length < 2) continue;
    if (normHay.includes(tok)) {
      score += tok.length >= 4 ? 4 : 2;
    }
  }
  return score;
}

export interface EdgeSemanticSearchResponse {
  query: string;
  hits: EdgeAiSearchHit[];
  aiSummary: string | null;
  engine: 'WORKERS_AI_HYBRID' | 'EDGE_BM25_SEMANTIC';
  latencyMs: number;
}

export async function runEdgeSemanticSearch(
  env: WorkerEnv,
  db: DatabaseState,
  query: string,
  options?: { limit?: number; includeAiSummary?: boolean; allowPrivate?: boolean },
): Promise<EdgeSemanticSearchResponse> {
  const started = Date.now();
  const cleanQuery = String(query || '').trim().slice(0, 200);
  const normQuery = normalizeVi(cleanQuery);
  const tokens = normQuery.split(' ').filter((t) => t.length >= 2);
  const limit = Math.min(25, Math.max(3, Number(options?.limit || 12)));
  const hits: EdgeAiSearchHit[] = [];

  // 1. Courses & Programs
  for (const c of db.courses || []) {
    const text = `${c.title} ${c.grades} ${(c.subjects || []).join(' ')} ${(c.highlights || []).join(' ')}`;
    const score = scoreTextRelevance(text, normQuery, tokens);
    if (score > 0) {
      hits.push({
        id: `course:${c.id}`,
        category: 'COURSE',
        title: c.title,
        snippet: (c.highlights || []).slice(0, 2).join(' · ') || c.grades,
        meta: `${Math.round(Number(c.monthlyPrice || 0)).toLocaleString('vi-VN')} đ/tháng`,
        score: score + 2,
        targetTab: 'system',
      });
    }
  }

  // 2. Editorial Articles & News
  for (const art of db.editorialArticles || []) {
    const plainContent = String(art.contentHtml || '').replace(/<[^>]+>/g, ' ');
    const text = `${art.title} ${art.excerpt || ''} ${plainContent} ${art.category || ''}`;
    const score = scoreTextRelevance(text, normQuery, tokens);
    if (score > 0) {
      hits.push({
        id: `art:${art.id}`,
        category: 'ARTICLE',
        title: art.title,
        snippet: (art.excerpt || plainContent).slice(0, 150),
        meta: art.category || 'Tin tức Nhân Trí',
        score: score + 1,
        targetTab: 'content-studio',
      });
    }
  }

  // 3. Timetable Slots
  for (const sl of db.timetable || []) {
    const text = `${sl.centerClass} ${sl.subject} ${sl.teacherName} ${sl.day} ${sl.timeRange} ${sl.room}`;
    const score = scoreTextRelevance(text, normQuery, tokens);
    if (score > 0) {
      hits.push({
        id: `tt:${sl.id}`,
        category: 'TIMETABLE',
        title: `${sl.centerClass} · ${sl.subject}`,
        snippet: `${sl.day} (${sl.timeRange}) · GV ${sl.teacherName} · Phòng ${sl.room}`,
        meta: sl.slotType === 'MAIN' ? 'TKB Chính' : 'TKB Phụ',
        score,
        targetTab: 'timetable',
      });
    }
  }

  // 4. Teachers
  for (const t of db.teachers || []) {
    const text = `${t.name} ${t.shortName} ${(t.subjects || []).join(' ')} ${t.degree || ''} ${t.roomDefault || ''}`;
    const score = scoreTextRelevance(text, normQuery, tokens);
    if (score > 0) {
      hits.push({
        id: `teacher:${t.id}`,
        category: 'TEACHER',
        title: t.name,
        snippet: `${(t.subjects || []).join(', ')} · ${t.degree || 'Giáo viên Nhân Trí'}`,
        meta: `Phòng ${t.roomDefault || '—'}`,
        score: score + 1,
        targetTab: 'teachers',
      });
    }
  }

  // 5. Students (only for authenticated CMS/staff searches)
  if (options?.allowPrivate) {
    for (const st of db.students || []) {
      const text = `${st.fullName} ${st.code} ${st.centerClass} ${st.school || ''} ${st.parentName || ''} ${st.parentPhone || ''}`;
      const score = scoreTextRelevance(text, normQuery, tokens);
      if (score > 0) {
        hits.push({
          id: `student:${st.id}`,
          category: 'STUDENT',
          title: `${st.fullName} (${st.code})`,
          snippet: `Lớp ${st.centerClass} · Trường ${st.school || '—'} · PH ${st.parentName || '—'}`,
          meta: st.status,
          score: score + 3,
          targetTab: 'students',
        });
      }
    }
  }

  // 6. Notifications & Announcements
  for (const n of db.notifications || []) {
    const text = `${n.title} ${n.body || ''} ${n.channel || ''}`;
    const score = scoreTextRelevance(text, normQuery, tokens);
    if (score > 0) {
      hits.push({
        id: `notif:${n.id}`,
        category: 'NOTIFICATION',
        title: n.title,
        snippet: (n.body || '').slice(0, 150),
        meta: n.createdAt?.slice(0, 10) || 'Thông báo',
        score,
        targetTab: 'social',
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  const topHits = hits.slice(0, limit);

  let aiSummary: string | null = null;
  let engine: EdgeSemanticSearchResponse['engine'] = 'EDGE_BM25_SEMANTIC';

  if (options?.includeAiSummary && env.AI && topHits.length > 0) {
    try {
      const contextLines = topHits
        .slice(0, 5)
        .map((h, i) => `${i + 1}. [${h.category}] ${h.title}: ${h.snippet} (${h.meta})`)
        .join('\n');
      const aiTask = env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          {
            role: 'system',
            content:
              'Bạn là trợ lý học vụ nội bộ Trung Tâm Dạy Thêm Nhân Trí (Long Xuyên). Trả lời ngắn gọn tối đa 3 câu bằng tiếng Việt chuẩn mực, chỉ dựa trên dữ liệu được cung cấp.',
          },
          {
            role: 'user',
            content: `Câu hỏi: "${cleanQuery}"\n\nDữ liệu tìm thấy:\n${contextLines}`,
          },
        ],
        max_tokens: 180,
      });
      const res = (await Promise.race([
        aiTask,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
      ])) as { response?: string } | null;
      if (res && typeof res.response === 'string' && res.response.trim()) {
        aiSummary = res.response.trim();
        engine = 'WORKERS_AI_HYBRID';
      }
    } catch {
      // Fallback cleanly to deterministic semantic hits
    }
  }

  return {
    query: cleanQuery,
    hits: topHits,
    aiSummary,
    engine,
    latencyMs: Math.max(1, Date.now() - started),
  };
}

export async function generateStudentEvaluationEdgeAi(
  env: WorkerEnv,
  db: DatabaseState,
  studentId: string,
): Promise<{
  studentName: string;
  studentCode: string;
  avgScore: number | null;
  attendanceRate: number;
  evaluation: string;
  engine: 'WORKERS_AI_LLAMA3' | 'PEDAGOGICAL_RULE_ENGINE';
}> {
  const student = (db.students || []).find((s) => s.id === studentId);
  if (!student) {
    throw new Error('Không tìm thấy học viên để tạo nhận xét.');
  }
  const scores = (db.scores || []).filter((s) => s.studentId === student.id);
  const attendance = (db.attendance || []).filter((a) => a.studentId === student.id);

  const avgScore =
    scores.length > 0
      ? Number((scores.reduce((acc, s) => acc + Number(s.score || 0), 0) / scores.length).toFixed(2))
      : null;
  const presentCount = attendance.filter((a) => a.status === 'PRESENT').length;
  const attendanceRate = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 100;

  const subjectSummary = scores
    .slice(0, 6)
    .map((s) => `${s.subject}: ${s.score}/${s.maxScore}`)
    .join(', ');

  if (env.AI) {
    try {
      const res = (await Promise.race([
        env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            {
              role: 'system',
              content:
                'Bạn là giáo viên chủ nhiệm tại Trung Tâm Nhân Trí Long Xuyên. Viết nhận xét học tập cuối tháng chuẩn GDPT 2018 (3-4 câu tiếng Việt ấm áp, tích cực, nêu rõ điểm mạnh và hướng rèn luyện cho phụ huynh).',
            },
            {
              role: 'user',
              content: `Học viên: ${student.fullName}, lớp ${student.centerClass}, khối ${student.grade}. Điểm TB: ${avgScore ?? 'chưa có'}/10. Các điểm gần đây: ${subjectSummary || 'chưa nhập'}. Chuyên cần: ${attendanceRate}% (${attendance.length} buổi).`,
            },
          ],
          max_tokens: 240,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ])) as { response?: string } | null;

      if (res && typeof res.response === 'string' && res.response.trim()) {
        return {
          studentName: student.fullName,
          studentCode: student.code,
          avgScore,
          attendanceRate,
          evaluation: res.response.trim(),
          engine: 'WORKERS_AI_LLAMA3',
        };
      }
    } catch {
      // Fallback to pedagogical engine below
    }
  }

  const levelPraise =
    avgScore === null
      ? 'có thái độ học tập nghiêm túc và hòa nhập tốt với nhịp độ lớp học'
      : avgScore >= 8.5
        ? `đạt kết quả học tập xuất sắc (điểm trung bình ${avgScore}/10), nắm vững kiến thức trọng tâm GDPT 2018`
        : avgScore >= 7.0
          ? `có kết quả học tập khá tốt (điểm trung bình ${avgScore}/10), hoàn thành đầy đủ bài tập trên lớp`
          : `đang có nhiều cố gắng (điểm trung bình ${avgScore}/10), cần tăng cường kèm sát ở các buổi trả bài phụ đạo`;

  const attComment =
    attendanceRate >= 90
      ? `Chuyên cần rất tốt (${attendanceRate}%).`
      : `Tỷ lệ chuyên cần đạt ${attendanceRate}%, phụ huynh cần phối hợp nhắc em đi học đầy đủ hơn để không hổng kiến thức.`;

  const evaluation = `Em ${student.fullName} (${student.centerClass}) ${levelPraise}. ${attComment} ${
    subjectSummary ? `Kết quả nổi bật gần đây: ${subjectSummary}. ` : ''
  }Trung tâm đề xuất phụ huynh tiếp tục động viên và theo dõi lịch ôn luyện hàng tuần cùng giáo viên phụ trách.`;

  return {
    studentName: student.fullName,
    studentCode: student.code,
    avgScore,
    attendanceRate,
    evaluation,
    engine: 'PEDAGOGICAL_RULE_ENGINE',
  };
}
