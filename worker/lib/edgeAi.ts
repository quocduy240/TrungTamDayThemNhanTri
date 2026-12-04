// ============================================================================
// 100% DETERMINISTIC EDGE SEARCH & EVALUATION ENGINE (ZERO-LLM · <5MS · OFFLINE-SAFE)
// Runs purely with Vietnamese BM25 ranking and Pedagogical Rubric Rules.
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
  engine: 'EDGE_BM25_DETERMINISTIC';
  latencyMs: number;
}

export async function runEdgeSemanticSearch(
  _env: WorkerEnv,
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

  return {
    query: result.query,
    hits: result.hits,
    aiSummary: result.summary,
    engine: 'EDGE_BM25_DETERMINISTIC',
    latencyMs: result.latencyMs,
  };
}

export async function generateStudentEvaluationEdgeAi(
  _env: WorkerEnv,
  db: DatabaseState,
  studentId: string,
  _options?: { useOptionalAi?: boolean },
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
  engine: 'PEDAGOGICAL_RULE_ENGINE';
  latencyMs: number;
}> {
  return generateDeterministicStudentEvaluation(db, studentId);
}
