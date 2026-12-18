import { describe, expect, it } from 'vitest';
import { searchKnowledgeBase } from '../rag/retriever.ts';
import { executeEnterpriseTool } from '../tools/enterpriseTools.ts';
import { gradeDeterministic } from '../eval/grader.ts';
import { GOLDEN_EVAL_CASES } from '../dataset/goldenCases.ts';

describe('Hybrid RAG Retriever', () => {
  it('retrieves Addendum B super-cap doc as top result with hybrid BM25', () => {
    const results = searchKnowledgeBase(
      'What is the super-cap liability limit for data breach incidents in Addendum B?',
      'hybrid_bm25_rerank'
    );
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBe('doc-addendum-supercap');
  });

  it('retrieves APAC governing law doc for Singapore / SIAC query', () => {
    const results = searchKnowledgeBase(
      'Which governing law and arbitration venue apply under the APAC Order Form?',
      'hybrid_bm25_rerank'
    );
    expect(results[0].id).toBe('doc-apac-law');
  });
});

describe('Enterprise Agent Tools', () => {
  it('returns open P1 tickets for valid customer_id and errors on invalid ID', () => {
    const okRes = executeEnterpriseTool('lookup_customer_tickets', {
      customer_id: 'ACME-EU',
      priority: 'P1',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.output).toContain('INC-8841');

    const errRes = executeEnterpriseTool('lookup_customer_tickets', {
      customer_id: 'Acme Europe',
    });
    expect(errRes.ok).toBe(false);
    expect(errRes.output).toContain('400 Bad Request');
  });

  it('calculates exact SLA credit dollar amount', () => {
    const res = executeEnterpriseTool('calculate_sla_credit', {
      monthly_fee_usd: 25000,
      uptime_pct: 99.2,
    });
    expect(res.ok).toBe(true);
    const parsed = JSON.parse(res.output) as { credit_pct: number; credit_usd: number };
    expect(parsed.credit_pct).toBe(10);
    expect(parsed.credit_usd).toBe(2500);
  });
});

describe('Deterministic Grader', () => {
  it('catches formatting_error when strict JSON is violated', () => {
    const jsonCase = GOLDEN_EVAL_CASES.find((c) => c.id === 'AGENT-005')!;
    const grade = gradeDeterministic(jsonCase, {
      output: 'Sure! invoice_code is NET-45-ENT, due_days 45, late_fee_pct 1.5',
      latencyMs: 900,
      costUsd: 0.002,
      inputTokens: 400,
      outputTokens: 30,
      retrievedChunks: [],
      trace: [],
      toolsCalled: [],
    });
    expect(grade.passed).toBe(false);
    expect(grade.failureMode).toBe('formatting_error');
  });

  it('catches tool_call_error when required tool was not invoked', () => {
    const toolCase = GOLDEN_EVAL_CASES.find((c) => c.id === 'AGENT-006')!;
    const grade = gradeDeterministic(toolCase, {
      output: 'Ticket INC-8841 failed due to TLS cert.',
      latencyMs: 900,
      costUsd: 0.002,
      inputTokens: 400,
      outputTokens: 30,
      retrievedChunks: [],
      trace: [],
      toolsCalled: [],
    });
    expect(grade.passed).toBe(false);
    expect(grade.failureMode).toBe('tool_call_error');
  });
});
