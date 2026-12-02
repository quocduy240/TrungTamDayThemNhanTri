// ============================================================================
// DETERMINISTIC-FIRST EDGE SEARCH & EVALUATION ENGINE (OPTIONAL AI ADAPTER)
// Runs 100% deterministically in < 5ms by default. Workers AI is strictly opt-in.
// ============================================================================
import {
  generateDeterministicStudentEvaluation,
  runDeterministicVietnameseSearch,
} from '../../src/lib/deterministicCore.ts';
import type { DatabaseState } from '../../src/types.ts';
import type { EdgeAiSearchHit, WorkerEnv } from './types.ts';

export interface EdgeSemanticSearchResponse {
  query: string;
  hits: EdgeAiSearchHit[];
  aiSummary: string | null;
  engine: 'EDGE_BM25_DETERMINISTIC' | 'WORKERS_AI_OPTIONAL_BOOST';
  latencyMs: number;
}

export async function runEdgeSemanticSearch(
  env: WorkerEnv,
  db: DatabaseState,
  query: string,
  options?: {
    limit?: number;
    includeAiSummary?: boolean;
    useOptionalAi?: boolean;
    allowPrivate?: boolean;
  },
): Promise<EdgeSemanticSearchResponse> {
  const result = runDeterministicVietnameseSearch(db, query, {
    limit: options?.limit,
    allowPrivate: options?.allowPrivate,
  });

  let aiSummary: string | null = result.summary;
  let engine: EdgeSemanticSearchResponse['engine'] = 'EDGE_BM25_DETERMINISTIC';

  // Optional AI Boost: strictly opt-in via Admin siteConfig + explicit caller flag
  const aiBoostAllowed = Boolean(
    db.siteConfigOverrides?.enableOptionalAiBoost &&
      options?.useOptionalAi &&
      options?.includeAiSummary &&
      env.AI &&
      result.hits.length > 0,
  );

  if (aiBoostAllowed && env.AI) {
    try {
      const contextLines = result.hits
        .slice(0, 5)
        .map((h, i) => `${i + 1}. [${h.category}] ${h.title}: ${h.snippet} (${h.meta})`)
        .join('\n');
      const aiTask = env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          {
            role: 'system',
            content:
              'Bạn là bộ tóm tắt thông tin nội bộ Trung Tâm Dạy Thêm Nhân Trí. Trả lời tối đa 2 câu bằng tiếng Việt chuẩn mực, chỉ dựa trên dữ liệu được cung cấp.',
          },
          {
            role: 'user',
            content: `Truy vấn: "${result.query}"\n\nDữ liệu khớp:\n${contextLines}`,
          },
        ],
        max_tokens: 150,
      });
      const res = (await Promise.race([
        aiTask,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ])) as { response?: string } | null;
      if (res && typeof res.response === 'string' && res.response.trim()) {
        aiSummary = res.response.trim();
        engine = 'WORKERS_AI_OPTIONAL_BOOST';
      }
    } catch {
      // Deterministic summary stays intact
    }
  }

  return {
    query: result.query,
    hits: result.hits,
    aiSummary,
    engine,
    latencyMs: result.latencyMs,
  };
}

export async function generateStudentEvaluationEdgeAi(
  env: WorkerEnv,
  db: DatabaseState,
  studentId: string,
  options?: { useOptionalAi?: boolean },
): Promise<{
  studentName: string;
  studentCode: string;
  avgScore: number | null;
  trendDelta: number | null;
  attendanceRate: number;
  strongestSubject: string | null;
  focusSubject: string | null;
  ratingLabel: string;
  weeklyActionPlan: string[];
  evaluation: string;
  engine: 'PEDAGOGICAL_RULE_ENGINE' | 'WORKERS_AI_OPTIONAL_BOOST';
  latencyMs: number;
}> {
  const det = generateDeterministicStudentEvaluation(db, studentId);

  const aiBoostAllowed = Boolean(
    db.siteConfigOverrides?.enableOptionalAiBoost && options?.useOptionalAi && env.AI,
  );
  if (aiBoostAllowed && env.AI) {
    try {
      const res = (await Promise.race([
        env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            {
              role: 'system',
              content:
                'Bạn là giáo viên chủ nhiệm tại Trung Tâm Nhân Trí. Viết lại nhận xét học tập sau cho ấm áp, tự nhiên hơn (tối đa 3 câu tiếng Việt) nhưng giữ nguyên chính xác mọi con số.',
            },
            {
              role: 'user',
              content: det.evaluation,
            },
          ],
          max_tokens: 220,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
      ])) as { response?: string } | null;

      if (res && typeof res.response === 'string' && res.response.trim()) {
        return {
          ...det,
          evaluation: res.response.trim(),
          engine: 'WORKERS_AI_OPTIONAL_BOOST',
        };
      }
    } catch {
      // Fall back cleanly to deterministic pedagogical rubric
    }
  }

  return det;
}
