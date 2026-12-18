import fs from 'node:fs';
import path from 'node:path';
import type { EvalCase, EvalRun } from '../src/core/types/eval.ts';
import type { LlmConfig } from './agent/llmClient.ts';
import { runHybridAgent, type AgentVariant } from './agent/runAgent.ts';
import { GOLDEN_EVAL_CASES } from './dataset/goldenCases.ts';
import { gradeWithOptionalLlmJudge } from './eval/grader.ts';

function loadDotEnv(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function runSuite(
  variant: AgentVariant,
  llmConfig: LlmConfig,
  useLlmJudge: boolean,
  limit?: number
): Promise<EvalRun> {
  const casesToRun = limit ? GOLDEN_EVAL_CASES.slice(0, limit) : GOLDEN_EVAL_CASES;
  const results: EvalCase[] = [];

  console.log(`\n=== Running Hybrid RAG+Tool Agent [${variant}] with model=${llmConfig.model} ===`);

  for (const tc of casesToRun) {
    process.stdout.write(`  • ${tc.id} (${tc.tags.join(', ')}) ... `);
    try {
      const agentOut = await runHybridAgent(tc.input, variant, llmConfig);
      const grade = await gradeWithOptionalLlmJudge(tc, agentOut, llmConfig, useLlmJudge);

      results.push({
        id: tc.id,
        input: tc.input,
        expected: tc.expected,
        output: agentOut.output,
        passed: grade.passed,
        score: grade.score,
        latencyMs: agentOut.latencyMs,
        costUsd: agentOut.costUsd,
        inputTokens: agentOut.inputTokens,
        outputTokens: agentOut.outputTokens,
        tags: tc.tags,
        retrievedChunks: agentOut.retrievedChunks,
        trace: agentOut.trace,
        failureMode: grade.failureMode,
      });

      const badge = grade.passed ? 'PASS' : `FAIL (${grade.failureMode ?? 'other'})`;
      console.log(`${badge} | score=${Math.round(grade.score * 100)}% | ${agentOut.latencyMs}ms`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`ERROR: ${msg}`);
      results.push({
        id: tc.id,
        input: tc.input,
        expected: tc.expected,
        output: `Runtime Error: ${msg}`,
        passed: false,
        score: 0,
        latencyMs: 0,
        costUsd: 0,
        tags: tc.tags,
        failureMode: 'other',
      });
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    `>>> [${variant}] Finished: ${passedCount}/${results.length} passed (${Math.round((passedCount / Math.max(1, results.length)) * 100)}%)`
  );

  return {
    id: `agent-${variant}-${Date.now()}`,
    name:
      variant === 'baseline_v1'
        ? `HybridAgent v1.0 — Basic Keyword RAG (${llmConfig.model})`
        : `HybridAgent v2.0 — BM25 Rerank + Strict Tools (${llmConfig.model})`,
    description:
      variant === 'baseline_v1'
        ? 'Baseline agent with basic keyword RAG (top-2) and minimal prompt.'
        : 'Candidate agent with BM25+Bigram hybrid RAG (top-4), kb_search tool, and strict FDE prompt.',
    customer: 'Acme Global Legal & Support Ops',
    model: llmConfig.model,
    promptVersion: variant === 'baseline_v1' ? 'v1.0-basic' : 'v2.0-strict-hybrid',
    createdAt: new Date().toISOString(),
    cases: results,
    sourceFormat: 'json',
  };
}

async function main() {
  const cwd = process.cwd();
  loadDotEnv(path.join(cwd, '.env'));

  const apiKey = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
  const baselineModel = process.env.LLM_MODEL_BASELINE || process.env.LLM_MODEL || 'gpt-4o-mini';
  const candidateModel = process.env.LLM_MODEL_CANDIDATE || baselineModel;

  if (!apiKey) {
    console.error('\n[FieldEval Agent Harness] Missing LLM_API_KEY.');
    console.error('Copy .env.example to .env and set your OpenAI-compatible API key & base URL.\n');
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const useLlmJudge = !args.includes('--no-llm-judge');
  const limitArgIdx = args.indexOf('--limit');
  const limit = limitArgIdx !== -1 ? Number(args[limitArgIdx + 1]) : undefined;
  const onlyBaseline = args.includes('--baseline-only');
  const onlyCandidate = args.includes('--candidate-only');

  const outDir = path.join(cwd, 'eval-outputs');
  fs.mkdirSync(outDir, { recursive: true });

  if (!onlyCandidate) {
    const baselineRun = await runSuite(
      'baseline_v1',
      { apiKey, baseUrl, model: baselineModel },
      useLlmJudge,
      limit
    );
    const outPath = path.join(outDir, 'agent-baseline-v1.json');
    fs.writeFileSync(outPath, JSON.stringify(baselineRun, null, 2), 'utf-8');
    console.log(`Saved Baseline Run -> ${outPath}`);
  }

  if (!onlyBaseline) {
    const candidateRun = await runSuite(
      'candidate_v2',
      { apiKey, baseUrl, model: candidateModel },
      useLlmJudge,
      limit
    );
    const outPath = path.join(outDir, 'agent-candidate-v2.json');
    fs.writeFileSync(outPath, JSON.stringify(candidateRun, null, 2), 'utf-8');
    console.log(`Saved Candidate Run -> ${outPath}`);
  }

  console.log('\nNext step: Run `npm run dev` and drag the JSON files from `eval-outputs/` into FieldEval -> Import Run!\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
