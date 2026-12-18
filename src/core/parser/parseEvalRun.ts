import { z } from 'zod';
import type { EvalCase, EvalRun, FailureMode, RetrievedChunk, TraceStep } from '../types/eval';

const RetrievedChunkSchema = z.object({
  id: z.string().optional(),
  source: z.string().optional(),
  content: z.string(),
  score: z.coerce.number().optional(),
  page: z.coerce.number().optional(),
  section: z.string().optional(),
});

const TraceStepSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  type: z.enum(['retrieval', 'llm', 'tool', 'guardrail']).optional(),
  latencyMs: z.coerce.number().optional(),
  latency_ms: z.coerce.number().optional(),
  status: z.enum(['ok', 'error']).optional(),
  input: z.string().optional(),
  output: z.string().optional(),
  tokens: z.coerce.number().optional(),
});

const VALID_FAILURE_MODES = new Set<string>([
  'retrieval_miss',
  'hallucination',
  'formatting_error',
  'tool_call_error',
  'latency_timeout',
  'bad_ground_truth',
  'other',
]);

function coerceBoolean(val: unknown, fallbackScore?: number): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val >= 0.5;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (['true', 'pass', 'passed', '1', 'yes', 'ok'].includes(lower)) return true;
    if (['false', 'fail', 'failed', '0', 'no', 'error'].includes(lower)) return false;
  }
  if (typeof fallbackScore === 'number' && !Number.isNaN(fallbackScore)) {
    return fallbackScore >= 0.7;
  }
  return false;
}

function coerceNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function coerceTags(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string' && val.trim()) {
    return val
      .split(/[;,|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeChunks(raw: unknown): RetrievedChunk[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const chunks: RetrievedChunk[] = [];
  raw.forEach((item, idx) => {
    if (typeof item === 'string') {
      chunks.push({
        id: `chunk-${idx + 1}`,
        source: `context-${idx + 1}`,
        content: item,
        score: 0.8,
      });
      return;
    }
    const parsed = RetrievedChunkSchema.safeParse(item);
    if (parsed.success) {
      chunks.push({
        id: parsed.data.id ?? `chunk-${idx + 1}`,
        source: parsed.data.source ?? `doc-${idx + 1}`,
        content: parsed.data.content,
        score: parsed.data.score ?? 0.8,
        page: parsed.data.page,
        section: parsed.data.section,
      });
    }
  });
  return chunks.length > 0 ? chunks : undefined;
}

function normalizeTrace(raw: unknown): TraceStep[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const steps: TraceStep[] = [];
  raw.forEach((item, idx) => {
    const parsed = TraceStepSchema.safeParse(item);
    if (parsed.success) {
      steps.push({
        id: parsed.data.id ?? `step-${idx + 1}`,
        name: parsed.data.name,
        type: parsed.data.type ?? 'llm',
        latencyMs: parsed.data.latencyMs ?? parsed.data.latency_ms ?? 0,
        status: parsed.data.status ?? 'ok',
        input: parsed.data.input,
        output: parsed.data.output,
        tokens: parsed.data.tokens,
      });
    }
  });
  return steps.length > 0 ? steps : undefined;
}

export function normalizeRawCase(raw: Record<string, unknown>, index: number): EvalCase {
  const id = String(raw.id ?? raw.case_id ?? raw.caseId ?? `case-${String(index + 1).padStart(3, '0')}`);
  const input = String(raw.input ?? raw.prompt ?? raw.question ?? raw.query ?? '');
  const output = String(raw.output ?? raw.response ?? raw.actual ?? raw.answer ?? raw.completion ?? '');
  const expectedRaw = raw.expected ?? raw.reference ?? raw.ground_truth ?? raw.groundTruth ?? raw.ideal;
  const expected = expectedRaw !== undefined && expectedRaw !== null && String(expectedRaw) !== '' ? String(expectedRaw) : undefined;

  const rawScore = raw.score ?? raw.grade ?? raw.accuracy;
  const parsedScore = rawScore !== undefined ? coerceNumber(rawScore, NaN) : NaN;
  const rawPassed = raw.passed ?? raw.pass ?? raw.success ?? raw.correct;
  const passed = coerceBoolean(rawPassed, Number.isNaN(parsedScore) ? undefined : parsedScore);
  const score = !Number.isNaN(parsedScore)
    ? Math.max(0, Math.min(1, parsedScore > 1 ? parsedScore / 100 : parsedScore))
    : passed
      ? 1
      : 0;

  const latencyMs = coerceNumber(raw.latencyMs ?? raw.latency_ms ?? raw.latency ?? raw.duration_ms, 0);
  const costUsd = coerceNumber(raw.costUsd ?? raw.cost_usd ?? raw.cost, 0);
  const inputTokens = raw.inputTokens ?? raw.input_tokens ?? raw.prompt_tokens;
  const outputTokens = raw.outputTokens ?? raw.output_tokens ?? raw.completion_tokens;

  const rawFailure = String(raw.failureMode ?? raw.failure_mode ?? raw.error_type ?? '').trim();
  const failureMode = VALID_FAILURE_MODES.has(rawFailure) ? (rawFailure as FailureMode) : undefined;

  return {
    id,
    input,
    expected,
    output,
    passed,
    score,
    latencyMs,
    costUsd,
    inputTokens: inputTokens !== undefined ? coerceNumber(inputTokens) : undefined,
    outputTokens: outputTokens !== undefined ? coerceNumber(outputTokens) : undefined,
    tags: coerceTags(raw.tags ?? raw.category ?? raw.categories),
    retrievedChunks: normalizeChunks(raw.retrievedChunks ?? raw.retrieved_chunks ?? raw.contexts ?? raw.chunks),
    trace: normalizeTrace(raw.trace ?? raw.steps),
    failureMode,
  };
}

/**
 * RFC 4180 compliant CSV parser supporting quoted fields, escaped quotes, and multiline values.
 */
export function parseCsvRows(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        if (currentRow.some((cell) => cell.trim() !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        record[header] = row[idx] ?? '';
      }
    });
    return record;
  });
}

export interface ParseRunOptions {
  fileName?: string;
  name?: string;
  model?: string;
  promptVersion?: string;
  customer?: string;
}

export function parseEvalRun(content: string, options: ParseRunOptions = {}): EvalRun {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Input file is empty.');
  }

  const baseName = options.fileName?.replace(/\.(jsonl?|csv)$/i, '') ?? 'Imported Run';
  const ext = options.fileName?.split('.').pop()?.toLowerCase();

  // 1. Try JSON (full EvalRun object, { cases/results: [...] }, or array of cases)
  if (ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const cases = parsed
          .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
          .map((item, idx) => normalizeRawCase(item, idx));
        if (cases.length === 0) throw new Error('JSON array contains no valid evaluation cases.');
        return {
          id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: options.name ?? baseName,
          model: options.model ?? 'custom-model',
          promptVersion: options.promptVersion ?? 'v1.0',
          customer: options.customer,
          createdAt: new Date().toISOString(),
          cases,
          sourceFormat: 'json',
        };
      }
      if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        const rawCases = obj.cases ?? obj.results ?? obj.items ?? obj.data;
        if (Array.isArray(rawCases)) {
          const cases = rawCases
            .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
            .map((item, idx) => normalizeRawCase(item, idx));
          if (cases.length === 0) throw new Error('No evaluation cases found in JSON payload.');
          return {
            id: typeof obj.id === 'string' ? obj.id : `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: options.name ?? (typeof obj.name === 'string' ? obj.name : baseName),
            description: typeof obj.description === 'string' ? obj.description : undefined,
            customer: options.customer ?? (typeof obj.customer === 'string' ? obj.customer : undefined),
            model: options.model ?? (typeof obj.model === 'string' ? obj.model : 'custom-model'),
            promptVersion:
              options.promptVersion ??
              (typeof obj.promptVersion === 'string' ? obj.promptVersion : 'v1.0'),
            createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
            cases,
            sourceFormat: 'json',
          };
        }
      }
    } catch {
      // Fall through to JSONL if multi-line JSON objects
    }
  }

  // 2. Try JSONL (line-delimited JSON objects)
  if (ext === 'jsonl' || trimmed.startsWith('{')) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsedObjects: Record<string, unknown>[] = [];
    let allValid = true;
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) {
          parsedObjects.push(obj as Record<string, unknown>);
        } else {
          allValid = false;
          break;
        }
      } catch {
        allValid = false;
        break;
      }
    }
    if (allValid && parsedObjects.length > 0) {
      return {
        id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: options.name ?? baseName,
        model: options.model ?? 'custom-model',
        promptVersion: options.promptVersion ?? 'v1.0',
        customer: options.customer,
        createdAt: new Date().toISOString(),
        cases: parsedObjects.map((obj, idx) => normalizeRawCase(obj, idx)),
        sourceFormat: 'jsonl',
      };
    }
  }

  // 3. Try CSV
  const csvRows = parseCsvRows(trimmed);
  if (csvRows.length > 0) {
    return {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: options.name ?? baseName,
      model: options.model ?? 'custom-model',
      promptVersion: options.promptVersion ?? 'v1.0',
      customer: options.customer,
      createdAt: new Date().toISOString(),
      cases: csvRows.map((row, idx) => normalizeRawCase(row, idx)),
      sourceFormat: 'csv',
    };
  }

  throw new Error(
    'Unable to parse file. Supported formats: JSON (array or EvalRun), JSONL (one JSON object per line), or CSV with headers.'
  );
}
