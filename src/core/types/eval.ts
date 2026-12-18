export type FailureMode =
  | 'retrieval_miss'
  | 'hallucination'
  | 'formatting_error'
  | 'tool_call_error'
  | 'latency_timeout'
  | 'bad_ground_truth'
  | 'other';

export const FAILURE_MODE_META: Record<
  FailureMode,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  retrieval_miss: {
    label: 'Retrieval Miss',
    shortLabel: 'Retrieval',
    color: '#f59e0b',
    description: 'Relevant source chunk was not retrieved or ranked too low.',
  },
  hallucination: {
    label: 'Hallucination / Ungrounded',
    shortLabel: 'Hallucination',
    color: '#ef4444',
    description: 'Model fabricated facts not supported by retrieved context.',
  },
  formatting_error: {
    label: 'Formatting / Schema Error',
    shortLabel: 'Format',
    color: '#a855f7',
    description: 'Output violated required JSON, citation, or template schema.',
  },
  tool_call_error: {
    label: 'Tool / Agent Error',
    shortLabel: 'Tool Error',
    color: '#ec4899',
    description: 'Agent invoked the wrong tool, bad arguments, or looped.',
  },
  latency_timeout: {
    label: 'Latency SLA Breach',
    shortLabel: 'Latency',
    color: '#06b6d4',
    description: 'Response exceeded customer latency budget or timed out.',
  },
  bad_ground_truth: {
    label: 'Bad Ground Truth',
    shortLabel: 'Bad GT',
    color: '#64748b',
    description: 'Golden reference answer itself is outdated or ambiguous.',
  },
  other: {
    label: 'Other Issue',
    shortLabel: 'Other',
    color: '#94a3b8',
    description: 'Uncategorized failure requiring follow-up.',
  },
};

export interface RetrievedChunk {
  id: string;
  source: string;
  content: string;
  score: number;
  page?: number;
  section?: string;
}

export interface TraceStep {
  id: string;
  name: string;
  type: 'retrieval' | 'llm' | 'tool' | 'guardrail';
  latencyMs: number;
  status: 'ok' | 'error';
  input?: string;
  output?: string;
  tokens?: number;
}

export interface EvaluatorResult {
  evaluatorId: string;
  evaluatorName: string;
  passed: boolean;
  score: number;
  reason: string;
}

export interface HumanAnnotation {
  failureMode?: FailureMode;
  overridePassed?: boolean;
  notes: string;
  reviewedAt: string;
  reviewer?: string;
}

export interface EvalCase {
  id: string;
  input: string;
  expected?: string;
  output: string;
  passed: boolean;
  score: number; // 0 to 1
  latencyMs: number;
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
  tags: string[];
  retrievedChunks?: RetrievedChunk[];
  trace?: TraceStep[];
  failureMode?: FailureMode;
  metadata?: Record<string, string | number | boolean>;
  evaluatorResults?: EvaluatorResult[];
}

export interface EvalRun {
  id: string;
  name: string;
  description?: string;
  customer?: string;
  model: string;
  promptVersion: string;
  createdAt: string;
  cases: EvalCase[];
  sourceFormat?: 'json' | 'jsonl' | 'csv' | 'builtin';
}

export type CaseDiffStatus =
  | 'improved'
  | 'regressed'
  | 'stable_pass'
  | 'stable_fail'
  | 'added'
  | 'removed';

export interface CaseComparison {
  caseId: string;
  input: string;
  expected?: string;
  tags: string[];
  baseline?: EvalCase;
  candidate?: EvalCase;
  status: CaseDiffStatus;
  baselinePassed: boolean | null;
  candidatePassed: boolean | null;
  scoreDelta: number;
  latencyDeltaMs: number;
  costDeltaUsd: number;
}

export interface TagMetric {
  tag: string;
  total: number;
  passed: number;
  passRate: number;
  avgScore: number;
  avgLatencyMs: number;
}

export interface RunMetrics {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  avgScore: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  totalCostUsd: number;
  avgCostUsd: number;
  tagBreakdown: TagMetric[];
  failureModeCounts: Record<FailureMode, number>;
}

export interface RunComparisonSummary {
  totalCompared: number;
  improved: number;
  regressed: number;
  stablePass: number;
  stableFail: number;
  added: number;
  removed: number;
  passRateDelta: number;
  avgScoreDelta: number;
  p95LatencyDeltaMs: number;
  totalCostDeltaUsd: number;
}

export type AnnotationMap = Record<string, HumanAnnotation>; // key: `${runId}::${caseId}`

export function annotationKey(runId: string, caseId: string): string {
  return `${runId}::${caseId}`;
}
