import {
  annotationKey,
  type AnnotationMap,
  type EvalCase,
  type EvalRun,
  type FailureMode,
  type RunMetrics,
  type TagMetric,
} from '../types/eval';

export function getEffectivePassed(
  runId: string,
  evalCase: EvalCase,
  annotations: AnnotationMap = {}
): boolean {
  const ann = annotations[annotationKey(runId, evalCase.id)];
  if (ann && typeof ann.overridePassed === 'boolean') {
    return ann.overridePassed;
  }
  return evalCase.passed;
}

export function getEffectiveFailureMode(
  runId: string,
  evalCase: EvalCase,
  annotations: AnnotationMap = {}
): FailureMode | undefined {
  const ann = annotations[annotationKey(runId, evalCase.id)];
  return ann?.failureMode ?? evalCase.failureMode;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, index))];
}

export function computeRunMetrics(
  run: EvalRun,
  annotations: AnnotationMap = {}
): RunMetrics {
  const cases = run.cases;
  const total = cases.length;

  const failureModeCounts: Record<FailureMode, number> = {
    retrieval_miss: 0,
    hallucination: 0,
    formatting_error: 0,
    tool_call_error: 0,
    latency_timeout: 0,
    bad_ground_truth: 0,
    other: 0,
  };

  if (total === 0) {
    return {
      total: 0,
      passed: 0,
      failed: 0,
      passRate: 0,
      avgScore: 0,
      avgLatencyMs: 0,
      p50LatencyMs: 0,
      p95LatencyMs: 0,
      totalCostUsd: 0,
      avgCostUsd: 0,
      tagBreakdown: [],
      failureModeCounts,
    };
  }

  let passed = 0;
  let scoreSum = 0;
  let latencySum = 0;
  let costSum = 0;
  const latencies: number[] = [];

  const tagMap = new Map<
    string,
    { total: number; passed: number; scoreSum: number; latencySum: number }
  >();

  for (const c of cases) {
    const isPassed = getEffectivePassed(run.id, c, annotations);
    if (isPassed) {
      passed++;
    } else {
      const mode = getEffectiveFailureMode(run.id, c, annotations);
      if (mode) {
        if (mode in failureModeCounts) {
          failureModeCounts[mode]++;
        } else {
          failureModeCounts.other++;
        }
      }
    }

    scoreSum += c.score;
    latencySum += c.latencyMs;
    costSum += c.costUsd;
    latencies.push(c.latencyMs);

    const tags = c.tags.length > 0 ? c.tags : ['untagged'];
    for (const tag of tags) {
      const entry = tagMap.get(tag) ?? { total: 0, passed: 0, scoreSum: 0, latencySum: 0 };
      entry.total++;
      if (isPassed) entry.passed++;
      entry.scoreSum += c.score;
      entry.latencySum += c.latencyMs;
      tagMap.set(tag, entry);
    }
  }

  const tagBreakdown: TagMetric[] = Array.from(tagMap.entries())
    .map(([tag, stat]) => ({
      tag,
      total: stat.total,
      passed: stat.passed,
      passRate: stat.passed / stat.total,
      avgScore: stat.scoreSum / stat.total,
      avgLatencyMs: Math.round(stat.latencySum / stat.total),
    }))
    .sort((a, b) => a.passRate - b.passRate);

  return {
    total,
    passed,
    failed: total - passed,
    passRate: passed / total,
    avgScore: scoreSum / total,
    avgLatencyMs: Math.round(latencySum / total),
    p50LatencyMs: Math.round(percentile(latencies, 50)),
    p95LatencyMs: Math.round(percentile(latencies, 95)),
    totalCostUsd: costSum,
    avgCostUsd: costSum / total,
    tagBreakdown,
    failureModeCounts,
  };
}
