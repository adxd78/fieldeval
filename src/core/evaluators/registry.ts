import type { EvalCase, EvaluatorResult } from '../types/eval';

export interface EvaluatorPlugin {
  id: string;
  name: string;
  description: string;
  evaluate: (evalCase: EvalCase) => EvaluatorResult;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'can', 'will', 'shall', 'may', 'into',
  'than', 'then', 'when', 'where', 'which', 'their', 'there', 'about', 'under',
  'after', 'before', 'between', 'within', 'without', 'other', 'such', 'only',
]);

function extractKeyTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff.%$-]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

export const latencySlaEvaluator: EvaluatorPlugin = {
  id: 'latency-sla',
  name: 'Latency SLA (< 3000ms)',
  description: 'Verifies end-to-end response latency meets enterprise interactive SLA.',
  evaluate(evalCase) {
    const threshold = 3000;
    const passed = evalCase.latencyMs <= threshold;
    const score = passed
      ? 1
      : Math.max(0, Number((1 - (evalCase.latencyMs - threshold) / 5000).toFixed(2)));
    return {
      evaluatorId: this.id,
      evaluatorName: this.name,
      passed,
      score,
      reason: passed
        ? `${evalCase.latencyMs}ms within ${threshold}ms SLA`
        : `${evalCase.latencyMs}ms exceeded ${threshold}ms SLA by ${evalCase.latencyMs - threshold}ms`,
    };
  },
};

export const costGuardrailEvaluator: EvaluatorPlugin = {
  id: 'cost-guardrail',
  name: 'Cost Budget (< $0.05/req)',
  description: 'Flags individual requests exceeding per-query unit economics budget.',
  evaluate(evalCase) {
    const budget = 0.05;
    const passed = evalCase.costUsd <= budget;
    return {
      evaluatorId: this.id,
      evaluatorName: this.name,
      passed,
      score: passed ? 1 : 0,
      reason: passed
        ? `$${evalCase.costUsd.toFixed(4)} within $${budget.toFixed(2)} budget`
        : `$${evalCase.costUsd.toFixed(4)} exceeded $${budget.toFixed(2)} budget`,
    };
  },
};

export const ragGroundednessEvaluator: EvaluatorPlugin = {
  id: 'rag-groundedness',
  name: 'RAG Lexical Groundedness',
  description: 'Measures key-term overlap between model output and retrieved context chunks.',
  evaluate(evalCase) {
    if (!evalCase.retrievedChunks || evalCase.retrievedChunks.length === 0) {
      return {
        evaluatorId: this.id,
        evaluatorName: this.name,
        passed: true,
        score: 1,
        reason: 'No retrieved chunks attached (non-RAG case).',
      };
    }

    const contextTokens = new Set(
      evalCase.retrievedChunks.flatMap((chunk) => extractKeyTokens(chunk.content))
    );
    const outputTokens = Array.from(new Set(extractKeyTokens(evalCase.output)));

    if (outputTokens.length === 0) {
      return {
        evaluatorId: this.id,
        evaluatorName: this.name,
        passed: false,
        score: 0,
        reason: 'Empty output.',
      };
    }

    const grounded = outputTokens.filter((token) => contextTokens.has(token));
    const ratio = grounded.length / outputTokens.length;
    const score = Number(ratio.toFixed(2));
    const passed = ratio >= 0.45;

    return {
      evaluatorId: this.id,
      evaluatorName: this.name,
      passed,
      score,
      reason: `${grounded.length}/${outputTokens.length} key output terms grounded in retrieved chunks (${Math.round(ratio * 100)}%).`,
    };
  },
};

export const referenceMatchEvaluator: EvaluatorPlugin = {
  id: 'reference-overlap',
  name: 'Reference Key-Term Recall',
  description: 'Checks how many key terms from the expected ground truth appear in the output.',
  evaluate(evalCase) {
    if (!evalCase.expected) {
      return {
        evaluatorId: this.id,
        evaluatorName: this.name,
        passed: true,
        score: 1,
        reason: 'No ground truth expected answer provided.',
      };
    }

    const expectedTokens = Array.from(new Set(extractKeyTokens(evalCase.expected)));
    const outputTokenSet = new Set(extractKeyTokens(evalCase.output));

    if (expectedTokens.length === 0) {
      return {
        evaluatorId: this.id,
        evaluatorName: this.name,
        passed: true,
        score: 1,
        reason: 'Reference has no extractable key terms.',
      };
    }

    const matched = expectedTokens.filter((token) => outputTokenSet.has(token));
    const ratio = matched.length / expectedTokens.length;
    const score = Number(ratio.toFixed(2));
    return {
      evaluatorId: this.id,
      evaluatorName: this.name,
      passed: ratio >= 0.6,
      score,
      reason: `${matched.length}/${expectedTokens.length} reference key terms recalled (${Math.round(ratio * 100)}%).`,
    };
  },
};

export class EvaluatorRegistry {
  private plugins = new Map<string, EvaluatorPlugin>();

  constructor(initialPlugins: EvaluatorPlugin[] = []) {
    initialPlugins.forEach((plugin) => this.register(plugin));
  }

  register(plugin: EvaluatorPlugin): void {
    this.plugins.set(plugin.id, plugin);
  }

  unregister(id: string): void {
    this.plugins.delete(id);
  }

  list(): EvaluatorPlugin[] {
    return Array.from(this.plugins.values());
  }

  runAll(evalCase: EvalCase): EvaluatorResult[] {
    return this.list().map((plugin) => plugin.evaluate(evalCase));
  }
}

export const defaultEvaluatorRegistry = new EvaluatorRegistry([
  ragGroundednessEvaluator,
  referenceMatchEvaluator,
  latencySlaEvaluator,
  costGuardrailEvaluator,
]);
