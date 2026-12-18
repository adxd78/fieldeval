import { compareRuns } from '../diff/compareRuns';
import { computeRunMetrics, getEffectiveFailureMode } from '../metrics/computeMetrics';
import {
  annotationKey,
  FAILURE_MODE_META,
  type AnnotationMap,
  type EvalRun,
  type FailureMode,
} from '../types/eval';

function fmtPct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function fmtSignedPct(v: number): string {
  const sign = v > 0 ? '+' : '';
  return `${sign}${(v * 100).toFixed(1)}%`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateMarkdownReport(
  candidate: EvalRun,
  baseline?: EvalRun,
  annotations: AnnotationMap = {}
): string {
  const candMetrics = computeRunMetrics(candidate, annotations);
  const baseMetrics = baseline ? computeRunMetrics(baseline, annotations) : null;
  const comparison = baseline ? compareRuns(baseline, candidate, annotations) : null;

  const lines: string[] = [];
  lines.push(`# AI Deployment Acceptance Report — ${candidate.name}`);
  lines.push('');
  lines.push(`- **Generated**: ${new Date().toISOString()}`);
  if (candidate.customer) lines.push(`- **Customer / Engagement**: ${candidate.customer}`);
  lines.push(`- **Candidate Model**: \`${candidate.model}\` (Prompt \`${candidate.promptVersion}\`)`);
  if (baseline) {
    lines.push(`- **Baseline Run**: ${baseline.name} (\`${baseline.model}\`, Prompt \`${baseline.promptVersion}\`)`);
  }
  lines.push(`- **Total Test Cases**: ${candMetrics.total}`);
  lines.push('');

  lines.push('## 1. Executive Summary');
  lines.push('');
  if (baseMetrics && comparison) {
    lines.push('| Metric | Baseline | Candidate | Delta |');
    lines.push('| --- | ---: | ---: | ---: |');
    lines.push(
      `| Pass Rate | ${fmtPct(baseMetrics.passRate)} | **${fmtPct(candMetrics.passRate)}** | ${fmtSignedPct(comparison.summary.passRateDelta)} |`
    );
    lines.push(
      `| Avg Quality Score | ${(baseMetrics.avgScore * 100).toFixed(1)} | **${(candMetrics.avgScore * 100).toFixed(1)}** | ${fmtSignedPct(comparison.summary.avgScoreDelta)} |`
    );
    lines.push(
      `| P95 Latency | ${baseMetrics.p95LatencyMs} ms | **${candMetrics.p95LatencyMs} ms** | ${comparison.summary.p95LatencyDeltaMs > 0 ? '+' : ''}${comparison.summary.p95LatencyDeltaMs} ms |`
    );
    lines.push(
      `| Total Eval Cost | $${baseMetrics.totalCostUsd.toFixed(4)} | **$${candMetrics.totalCostUsd.toFixed(4)}** | ${comparison.summary.totalCostDeltaUsd >= 0 ? '+' : '-'}$${Math.abs(comparison.summary.totalCostDeltaUsd).toFixed(4)} |`
    );
    lines.push('');
    lines.push(
      `**Regression Summary**: ${comparison.summary.improved} Improved · ${comparison.summary.regressed} Regressed · ${comparison.summary.stablePass} Stable Pass · ${comparison.summary.stableFail} Stable Fail`
    );
  } else {
    lines.push(`- **Pass Rate**: **${fmtPct(candMetrics.passRate)}** (${candMetrics.passed}/${candMetrics.total})`);
    lines.push(`- **Avg Score**: ${(candMetrics.avgScore * 100).toFixed(1)} / 100`);
    lines.push(`- **Latency (P50 / P95)**: ${candMetrics.p50LatencyMs} ms / ${candMetrics.p95LatencyMs} ms`);
    lines.push(`- **Total Cost**: $${candMetrics.totalCostUsd.toFixed(4)} ($${candMetrics.avgCostUsd.toFixed(5)} / query)`);
  }

  lines.push('');
  lines.push('## 2. Slice Performance by Category');
  lines.push('');
  lines.push('| Category / Tag | Cases | Pass Rate | Avg Latency |');
  lines.push('| --- | ---: | ---: | ---: |');
  for (const tag of candMetrics.tagBreakdown) {
    lines.push(`| ${tag.tag} | ${tag.total} | ${fmtPct(tag.passRate)} | ${tag.avgLatencyMs} ms |`);
  }

  const activeFailures = (Object.entries(candMetrics.failureModeCounts) as [FailureMode, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  if (activeFailures.length > 0) {
    lines.push('');
    lines.push('## 3. Failure Mode Taxonomy');
    lines.push('');
    for (const [mode, count] of activeFailures) {
      lines.push(`- **${FAILURE_MODE_META[mode].label}**: ${count} case(s) — ${FAILURE_MODE_META[mode].description}`);
    }
  }

  const notableCases = (comparison
    ? comparison.comparisons
        .filter((c) => c.status === 'regressed' || c.status === 'stable_fail')
        .map((c) => c.candidate)
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
    : candidate.cases.filter((c) => !c.passed)
  ).slice(0, 8);

  if (notableCases.length > 0) {
    lines.push('');
    lines.push('## 4. Priority Failure & Regression Triage');
    lines.push('');
    for (const c of notableCases) {
      const mode = getEffectiveFailureMode(candidate.id, c, annotations);
      const ann = annotations[annotationKey(candidate.id, c.id)];
      lines.push(`### \`${c.id}\` ${mode ? `— ${FAILURE_MODE_META[mode].label}` : ''}`);
      lines.push(`- **Query**: ${c.input}`);
      if (c.expected) lines.push(`- **Expected**: ${c.expected}`);
      lines.push(`- **Actual**: ${c.output}`);
      if (ann?.notes) lines.push(`- **FDE Field Note**: ${ann.notes}`);
      lines.push('');
    }
  }

  lines.push('---');
  lines.push('*Generated locally by [FieldEval](https://github.com/fieldeval/fieldeval) — Zero-upload enterprise AI acceptance workbench.*');
  return lines.join('\n');
}

export function generateHtmlReport(
  candidate: EvalRun,
  baseline?: EvalRun,
  annotations: AnnotationMap = {}
): string {
  const candMetrics = computeRunMetrics(candidate, annotations);
  const comparison = baseline ? compareRuns(baseline, candidate, annotations) : null;

  const failureRows = (Object.entries(candMetrics.failureModeCounts) as [FailureMode, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([mode, count]) =>
        `<tr><td><strong>${escapeHtml(FAILURE_MODE_META[mode].label)}</strong></td><td>${count}</td><td>${escapeHtml(FAILURE_MODE_META[mode].description)}</td></tr>`
    )
    .join('');

  const tagRows = candMetrics.tagBreakdown
    .map(
      (t) =>
        `<tr><td>${escapeHtml(t.tag)}</td><td>${t.total}</td><td>${fmtPct(t.passRate)}</td><td>${t.avgLatencyMs} ms</td></tr>`
    )
    .join('');

  const priorityCases = (comparison
    ? comparison.comparisons
        .filter((c) => c.status === 'regressed' || c.status === 'stable_fail')
        .map((c) => c.candidate)
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
    : candidate.cases.filter((c) => !c.passed)
  ).slice(0, 10);

  const caseCards = priorityCases
    .map((c) => {
      const mode = getEffectiveFailureMode(candidate.id, c, annotations);
      const ann = annotations[annotationKey(candidate.id, c.id)];
      return `
        <div class="case-card">
          <div class="case-header">
            <span class="case-id">${escapeHtml(c.id)}</span>
            ${mode ? `<span class="badge">${escapeHtml(FAILURE_MODE_META[mode].label)}</span>` : ''}
            <span class="meta">${c.latencyMs}ms · $${c.costUsd.toFixed(4)}</span>
          </div>
          <p><strong>Query:</strong> ${escapeHtml(c.input)}</p>
          ${c.expected ? `<p><strong>Expected:</strong> ${escapeHtml(c.expected)}</p>` : ''}
          <p><strong>Actual Output:</strong> ${escapeHtml(c.output)}</p>
          ${ann?.notes ? `<p class="note"><strong>FDE Field Note:</strong> ${escapeHtml(ann.notes)}</p>` : ''}
        </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>FieldEval Acceptance Report — ${escapeHtml(candidate.name)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; line-height: 1.55; }
  .container { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 36px; box-shadow: 0 4px 20px rgba(15,23,42,0.05); }
  h1 { margin: 0 0 8px; font-size: 24px; }
  h2 { margin: 28px 0 12px; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  .subtitle { color: #475569; font-size: 14px; margin-bottom: 24px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 24px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; }
  .kpi-label { font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
  .kpi-val { font-size: 24px; font-weight: 700; margin-top: 4px; }
  .kpi-delta { font-size: 12px; margin-top: 4px; color: #0284c7; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
  th { background: #f8fafc; color: #475569; font-weight: 600; }
  .case-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; background: #fff; }
  .case-header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .case-id { font-family: monospace; font-weight: 700; color: #0f172a; }
  .badge { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 999px; padding: 2px 8px; font-size: 12px; font-weight: 600; }
  .meta { margin-left: auto; font-size: 12px; color: #64748b; }
  .note { background: #f0f9ff; border-left: 3px solid #0284c7; padding: 8px 12px; border-radius: 4px; }
  .footer { margin-top: 32px; font-size: 12px; color: #64748b; text-align: center; }
</style>
</head>
<body>
  <div class="container">
    <h1>AI Deployment Acceptance Report</h1>
    <div class="subtitle">
      <strong>${escapeHtml(candidate.name)}</strong> · Model: <code>${escapeHtml(candidate.model)}</code> (${escapeHtml(candidate.promptVersion)})
      ${candidate.customer ? `· Customer: <strong>${escapeHtml(candidate.customer)}</strong>` : ''}
      ${baseline ? `<br/>Compared against Baseline: ${escapeHtml(baseline.name)} (<code>${escapeHtml(baseline.model)}</code>)` : ''}
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Pass Rate</div>
        <div class="kpi-val">${fmtPct(candMetrics.passRate)}</div>
        ${comparison ? `<div class="kpi-delta">${fmtSignedPct(comparison.summary.passRateDelta)} vs baseline</div>` : ''}
      </div>
      <div class="kpi">
        <div class="kpi-label">Regressions</div>
        <div class="kpi-val">${comparison ? comparison.summary.regressed : candMetrics.failed}</div>
        ${comparison ? `<div class="kpi-delta">${comparison.summary.improved} improved</div>` : `<div class="kpi-delta">${candMetrics.failed} failed cases</div>`}
      </div>
      <div class="kpi">
        <div class="kpi-label">P95 Latency</div>
        <div class="kpi-val">${candMetrics.p95LatencyMs} ms</div>
        <div class="kpi-delta">P50: ${candMetrics.p50LatencyMs} ms</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Total Eval Cost</div>
        <div class="kpi-val">$${candMetrics.totalCostUsd.toFixed(4)}</div>
        <div class="kpi-delta">$${candMetrics.avgCostUsd.toFixed(5)} / query</div>
      </div>
    </div>

    <h2>Category Slice Breakdown</h2>
    <table>
      <thead><tr><th>Category</th><th>Cases</th><th>Pass Rate</th><th>Avg Latency</th></tr></thead>
      <tbody>${tagRows}</tbody>
    </table>

    ${
      failureRows
        ? `<h2>Failure Mode Taxonomy</h2>
    <table>
      <thead><tr><th>Failure Mode</th><th>Count</th><th>Description</th></tr></thead>
      <tbody>${failureRows}</tbody>
    </table>`
        : ''
    }

    ${priorityCases.length > 0 ? `<h2>Priority Failures & FDE Triage</h2>${caseCards}` : ''}

    <div class="footer">Generated locally with FieldEval · Enterprise data remained 100% on-device.</div>
  </div>
</body>
</html>`;
}

export function exportAnnotatedJsonl(run: EvalRun, annotations: AnnotationMap = {}): string {
  return run.cases
    .map((c) => {
      const ann = annotations[annotationKey(run.id, c.id)];
      return JSON.stringify({
        ...c,
        fdeAnnotation: ann ?? null,
      });
    })
    .join('\n');
}
