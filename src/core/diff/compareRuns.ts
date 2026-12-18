import { computeRunMetrics, getEffectivePassed } from '../metrics/computeMetrics';
import type {
  AnnotationMap,
  CaseComparison,
  CaseDiffStatus,
  EvalRun,
  RunComparisonSummary,
} from '../types/eval';

export interface DiffToken {
  type: 'equal' | 'added' | 'removed';
  text: string;
}

/**
 * Lightweight LCS-based word diff for side-by-side output comparison.
 */
export function computeWordDiff(beforeText: string, afterText: string): DiffToken[] {
  const a = beforeText.split(/(\s+)/).filter((t) => t.length > 0);
  const b = afterText.split(/(\s+)/).filter((t) => t.length > 0);

  // Guard against extremely large texts by falling back to line diff
  if (a.length * b.length > 250000) {
    return [
      { type: 'removed', text: beforeText },
      { type: 'added', text: afterText },
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;

  const pushToken = (type: DiffToken['type'], text: string) => {
    const last = tokens[tokens.length - 1];
    if (last && last.type === type) {
      last.text += text;
    } else {
      tokens.push({ type, text });
    }
  };

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      pushToken('equal', a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushToken('removed', a[i]);
      i++;
    } else {
      pushToken('added', b[j]);
      j++;
    }
  }

  while (i < m) {
    pushToken('removed', a[i]);
    i++;
  }
  while (j < n) {
    pushToken('added', b[j]);
    j++;
  }

  return tokens;
}

/**
 * Extracts significant terms from model output that also appear in a retrieved chunk,
 * enabling visual grounding highlights in the RAG Inspector.
 */
export function findGroundedTerms(output: string, chunkContent: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
    'have', 'has', 'had', 'not', 'but', 'can', 'will', 'shall', 'may', 'into',
    'your', 'their', 'about', 'under', 'within', 'which', 'would', 'should',
  ]);
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff.%$-]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !stop.has(t));

  const outputSet = new Set(tokenize(output));
  const chunkTokens = tokenize(chunkContent);
  const matched = new Set<string>();
  for (const token of chunkTokens) {
    if (outputSet.has(token)) {
      matched.add(token);
    }
  }
  return Array.from(matched);
}

export function compareRuns(
  baseline: EvalRun,
  candidate: EvalRun,
  annotations: AnnotationMap = {}
): {
  comparisons: CaseComparison[];
  summary: RunComparisonSummary;
} {
  const baseMap = new Map(baseline.cases.map((c) => [c.id, c]));
  const candMap = new Map(candidate.cases.map((c) => [c.id, c]));
  const allIds = Array.from(new Set([...baseMap.keys(), ...candMap.keys()]));

  const comparisons: CaseComparison[] = [];
  let improved = 0;
  let regressed = 0;
  let stablePass = 0;
  let stableFail = 0;
  let added = 0;
  let removed = 0;

  for (const id of allIds) {
    const b = baseMap.get(id);
    const c = candMap.get(id);

    const bPass = b ? getEffectivePassed(baseline.id, b, annotations) : null;
    const cPass = c ? getEffectivePassed(candidate.id, c, annotations) : null;

    let status: CaseDiffStatus;
    if (bPass === null && cPass !== null) {
      status = 'added';
      added++;
    } else if (bPass !== null && cPass === null) {
      status = 'removed';
      removed++;
    } else if (!bPass && cPass) {
      status = 'improved';
      improved++;
    } else if (bPass && !cPass) {
      status = 'regressed';
      regressed++;
    } else if (bPass && cPass) {
      status = 'stable_pass';
      stablePass++;
    } else {
      status = 'stable_fail';
      stableFail++;
    }

    comparisons.push({
      caseId: id,
      input: c?.input ?? b?.input ?? '',
      expected: c?.expected ?? b?.expected,
      tags: Array.from(new Set([...(b?.tags ?? []), ...(c?.tags ?? [])])),
      baseline: b,
      candidate: c,
      status,
      baselinePassed: bPass,
      candidatePassed: cPass,
      scoreDelta: (c?.score ?? 0) - (b?.score ?? 0),
      latencyDeltaMs: (c?.latencyMs ?? 0) - (b?.latencyMs ?? 0),
      costDeltaUsd: (c?.costUsd ?? 0) - (b?.costUsd ?? 0),
    });
  }

  // Sort regressions first, then stable_fail, improved, stable_pass
  const statusPriority: Record<CaseDiffStatus, number> = {
    regressed: 0,
    stable_fail: 1,
    improved: 2,
    added: 3,
    removed: 4,
    stable_pass: 5,
  };
  comparisons.sort((x, y) => statusPriority[x.status] - statusPriority[y.status]);

  const baseMetrics = computeRunMetrics(baseline, annotations);
  const candMetrics = computeRunMetrics(candidate, annotations);

  return {
    comparisons,
    summary: {
      totalCompared: allIds.length,
      improved,
      regressed,
      stablePass,
      stableFail,
      added,
      removed,
      passRateDelta: candMetrics.passRate - baseMetrics.passRate,
      avgScoreDelta: candMetrics.avgScore - baseMetrics.avgScore,
      p95LatencyDeltaMs: candMetrics.p95LatencyMs - baseMetrics.p95LatencyMs,
      totalCostDeltaUsd: candMetrics.totalCostUsd - baseMetrics.totalCostUsd,
    },
  };
}
