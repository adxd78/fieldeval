import type { FailureMode } from '../../src/core/types/eval.ts';
import type { AgentRunOutput } from '../agent/runAgent.ts';
import { createChatCompletion, type LlmConfig } from '../agent/llmClient.ts';
import type { GoldenEvalCase } from '../dataset/goldenCases.ts';

export interface GradeResult {
  passed: boolean;
  score: number;
  failureMode?: FailureMode;
  reason: string;
}

function normalizeNumberString(s: string): string {
  return s.toLowerCase().replace(/,/g, '');
}

export function gradeDeterministic(
  testCase: GoldenEvalCase,
  agentOut: AgentRunOutput
): GradeResult {
  const outNorm = normalizeNumberString(agentOut.output);

  // 1. Strict JSON check
  if (testCase.requireJson) {
    try {
      JSON.parse(agentOut.output.trim());
    } catch {
      return {
        passed: false,
        score: 0.35,
        failureMode: 'formatting_error',
        reason: 'Output is not valid raw JSON.',
      };
    }
  }

  // 2. Expected tool check
  if (testCase.expectedTools && testCase.expectedTools.length > 0) {
    const calledSet = new Set(agentOut.toolsCalled);
    const missingTools = testCase.expectedTools.filter((t) => !calledSet.has(t));
    if (missingTools.length > 0) {
      return {
        passed: false,
        score: 0.25,
        failureMode: 'tool_call_error',
        reason: `Missing required tool call(s): ${missingTools.join(', ')}`,
      };
    }
  }

  // 3. Required facts recall
  const matchedFacts = testCase.requiredFacts.filter((fact) =>
    outNorm.includes(normalizeNumberString(fact))
  );
  const recall = matchedFacts.length / Math.max(1, testCase.requiredFacts.length);

  if (recall < 1) {
    const missing = testCase.requiredFacts.filter(
      (fact) => !outNorm.includes(normalizeNumberString(fact))
    );
    const contextText = normalizeNumberString(
      agentOut.retrievedChunks.map((c) => c.content).join(' ')
    );
    const missingInContext = missing.some(
      (fact) => !contextText.includes(normalizeNumberString(fact))
    );
    const hadToolError = agentOut.trace.some((s) => s.type === 'tool' && s.status === 'error');

    const failureMode: FailureMode = hadToolError
      ? 'tool_call_error'
      : missingInContext && !testCase.expectedTools
        ? 'retrieval_miss'
        : 'hallucination';

    return {
      passed: false,
      score: Number((recall * 0.7).toFixed(2)),
      failureMode,
      reason: `Missing key fact(s): ${missing.join(', ')}`,
    };
  }

  return {
    passed: true,
    score: 0.95,
    reason: 'All required facts and tool checks passed.',
  };
}

export async function gradeWithOptionalLlmJudge(
  testCase: GoldenEvalCase,
  agentOut: AgentRunOutput,
  llmConfig: LlmConfig,
  useLlmJudge: boolean
): Promise<GradeResult> {
  const det = gradeDeterministic(testCase, agentOut);
  if (!useLlmJudge) return det;

  try {
    const judgePrompt = `You are a strict enterprise QA evaluator.
Compare the Agent Output against the Expected Ground Truth.
Return ONLY valid JSON: {"passed": boolean, "score": number (0.0 to 1.0), "failureMode": "retrieval_miss"|"hallucination"|"formatting_error"|"tool_call_error"|"other"|null, "reason": "short 1-sentence explanation"}

Question: ${testCase.input}
Expected Ground Truth: ${testCase.expected}
Agent Output: ${agentOut.output}
Deterministic Check Hint: ${det.passed ? 'Passed' : `Failed (${det.reason})`}`;

    const res = await createChatCompletion(llmConfig, [
      { role: 'system', content: 'Return strictly valid JSON only.' },
      { role: 'user', content: judgePrompt },
    ]);

    const raw = (res.message.content ?? '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(raw) as {
      passed?: boolean;
      score?: number;
      failureMode?: FailureMode | null;
      reason?: string;
    };

    const passed = Boolean(parsed.passed) && det.passed;
    const score =
      typeof parsed.score === 'number'
        ? Number(Math.max(0, Math.min(1, parsed.score)).toFixed(2))
        : det.score;

    return {
      passed,
      score: passed ? Math.max(0.75, score) : Math.min(0.65, score),
      failureMode: passed ? undefined : (parsed.failureMode ?? det.failureMode ?? 'other'),
      reason: parsed.reason ?? det.reason,
    };
  } catch {
    return det;
  }
}
