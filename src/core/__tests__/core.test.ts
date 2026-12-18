import { describe, expect, it } from 'vitest';
import { compareRuns, computeWordDiff, findGroundedTerms } from '../diff/compareRuns';
import { defaultEvaluatorRegistry, EvaluatorRegistry } from '../evaluators/registry';
import { computeRunMetrics } from '../metrics/computeMetrics';
import { parseCsvRows, parseEvalRun } from '../parser/parseEvalRun';
import { generateHtmlReport, generateMarkdownReport } from '../report/exportReport';
import { annotationKey, type AnnotationMap } from '../types/eval';
import { BUILTIN_SAMPLE_RUNS } from '../../data/sampleRuns';

describe('parseEvalRun', () => {
  it('parses JSONL with aliased fields', () => {
    const jsonl = [
      JSON.stringify({
        case_id: 'C1',
        prompt: 'What is the SLA?',
        response: '99.9% monthly uptime.',
        ground_truth: '99.9% monthly uptime',
        pass: true,
        score: 0.95,
        latency_ms: 850,
        cost_usd: 0.003,
        tags: 'sla;enterprise',
      }),
      JSON.stringify({
        case_id: 'C2',
        question: 'Breach notice?',
        answer: '72 hours',
        expected: '24 hours',
        passed: false,
        score: 0.2,
        latency: 1200,
        cost: 0.005,
        failure_mode: 'hallucination',
      }),
    ].join('\n');

    const run = parseEvalRun(jsonl, { fileName: 'acme-v1.jsonl', model: 'gpt-4o-mini' });
    expect(run.sourceFormat).toBe('jsonl');
    expect(run.cases).toHaveLength(2);
    expect(run.cases[0].id).toBe('C1');
    expect(run.cases[0].passed).toBe(true);
    expect(run.cases[0].tags).toEqual(['sla', 'enterprise']);
    expect(run.cases[1].failureMode).toBe('hallucination');
  });

  it('parses RFC 4180 CSV with quoted commas and escaped quotes', () => {
    const csv = [
      'id,input,output,expected,passed,score,latency_ms,cost_usd,tags',
      'K1,"What is ""Notice"", exactly?","60 days, written","60 days",true,0.9,1100,0.004,"msa;legal"',
    ].join('\n');

    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].input).toBe('What is "Notice", exactly?');
    expect(rows[0].output).toBe('60 days, written');

    const run = parseEvalRun(csv, { fileName: 'export.csv' });
    expect(run.sourceFormat).toBe('csv');
    expect(run.cases[0].score).toBe(0.9);
    expect(run.cases[0].tags).toEqual(['msa', 'legal']);
  });
});

describe('computeRunMetrics & compareRuns', () => {
  const [baseline, candidate] = BUILTIN_SAMPLE_RUNS;

  it('computes accurate aggregate metrics and respects human overrides', () => {
    const metrics = computeRunMetrics(baseline);
    expect(metrics.total).toBe(12);
    expect(metrics.passed).toBe(6);
    expect(metrics.failed).toBe(6);
    expect(metrics.passRate).toBeCloseTo(0.5);
    expect(metrics.p95LatencyMs).toBeGreaterThanOrEqual(metrics.p50LatencyMs);

    const overrides: AnnotationMap = {
      [annotationKey(baseline.id, 'CASE-002')]: {
        overridePassed: true,
        notes: 'Verified acceptable by customer legal',
        reviewedAt: '2026-12-18T00:00:00Z',
      },
    };
    const overriddenMetrics = computeRunMetrics(baseline, overrides);
    expect(overriddenMetrics.passed).toBe(7);
  });

  it('detects improvements, regressions, and sorts regressions first', () => {
    const { comparisons, summary } = compareRuns(baseline, candidate);
    expect(summary.totalCompared).toBe(12);
    expect(summary.improved).toBe(5);
    expect(summary.regressed).toBe(2);
    expect(summary.stablePass).toBe(4);
    expect(summary.stableFail).toBe(1);
    expect(comparisons[0].status).toBe('regressed');
  });

  it('computes word diff and grounded terms', () => {
    const diff = computeWordDiff('Notify within 72 hours.', 'Notify within 24 hours.');
    expect(diff.some((d) => d.type === 'removed' && d.text.includes('72'))).toBe(true);
    expect(diff.some((d) => d.type === 'added' && d.text.includes('24'))).toBe(true);

    const grounded = findGroundedTerms(
      'Provider must notify within 24 hours of a Personal Data Breach.',
      'Processor shall notify Controller within twenty-four (24) hours after confirming a Personal Data Breach.'
    );
    expect(grounded).toContain('personal');
    expect(grounded).toContain('breach.');
  });
});

describe('EvaluatorRegistry', () => {
  it('runs built-in evaluators and supports custom plugin registration', () => {
    const [baseline] = BUILTIN_SAMPLE_RUNS;
    const results = defaultEvaluatorRegistry.runAll(baseline.cases[0]);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.passed)).toBe(true);

    const registry = new EvaluatorRegistry();
    registry.register({
      id: 'no-todo',
      name: 'No TODO placeholder',
      description: 'Ensures no unfinished TODO text leaks into customer responses.',
      evaluate: (c) => ({
        evaluatorId: 'no-todo',
        evaluatorName: 'No TODO placeholder',
        passed: !c.output.includes('TODO'),
        score: c.output.includes('TODO') ? 0 : 1,
        reason: 'Checked for TODO tokens',
      }),
    });
    expect(registry.runAll(baseline.cases[0])[0].passed).toBe(true);
  });
});

describe('Report Generator', () => {
  const [baseline, candidate] = BUILTIN_SAMPLE_RUNS;

  it('generates executive Markdown and standalone HTML acceptance reports', () => {
    const md = generateMarkdownReport(candidate, baseline);
    expect(md).toContain('# AI Deployment Acceptance Report');
    expect(md).toContain('LegalRAG v2.0');
    expect(md).toContain('Failure Mode Taxonomy');

    const html = generateHtmlReport(candidate, baseline);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('LegalRAG v2.0');
    expect(html).toContain('Category Slice Breakdown');
  });
});
