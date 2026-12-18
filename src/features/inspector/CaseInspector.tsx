import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  FileText,
  GitCompare,
  Layers,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { compareRuns, computeWordDiff, findGroundedTerms } from '../../core/diff/compareRuns';
import { defaultEvaluatorRegistry } from '../../core/evaluators/registry';
import { getEffectiveFailureMode } from '../../core/metrics/computeMetrics';
import {
  annotationKey,
  FAILURE_MODE_META,
  type EvalRun,
  type FailureMode,
} from '../../core/types/eval';
import { useEvalStore } from '../../store/useEvalStore';
import { DiffStatusBadge, PassBadge } from '../../components/Badge';

interface CaseInspectorProps {
  baseline: EvalRun;
  candidate: EvalRun;
}

function HighlightedChunkText({ content, terms }: { content: string; terms: string[] }) {
  if (terms.length === 0) return <>{content}</>;
  const escaped = terms
    .slice(0, 20)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = content.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="rounded bg-emerald-500/25 px-0.5 text-emerald-200 ring-1 ring-emerald-500/30"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

export function CaseInspector({ baseline, candidate }: CaseInspectorProps) {
  const annotations = useEvalStore((s) => s.annotations);
  const selectedCaseId = useEvalStore((s) => s.selectedCaseId);
  const selectCase = useEvalStore((s) => s.selectCase);
  const upsertAnnotation = useEvalStore((s) => s.upsertAnnotation);
  const clearAnnotation = useEvalStore((s) => s.clearAnnotation);

  const [viewMode, setViewMode] = useState<'side-by-side' | 'diff'>('side-by-side');

  const { comparisons } = useMemo(
    () => compareRuns(baseline, candidate, annotations),
    [baseline, candidate, annotations]
  );

  const active =
    comparisons.find((c) => c.caseId === selectedCaseId) ?? comparisons[0] ?? null;

  const candCase = active?.candidate;
  const baseCase = active?.baseline;

  const ann = candCase ? annotations[annotationKey(candidate.id, candCase.id)] : undefined;
  const effectiveMode = candCase
    ? getEffectiveFailureMode(candidate.id, candCase, annotations)
    : undefined;

  const evaluatorResults = useMemo(
    () => (candCase ? defaultEvaluatorRegistry.runAll(candCase) : []),
    [candCase]
  );

  const wordDiff = useMemo(() => {
    if (!baseCase || !candCase) return [];
    return computeWordDiff(baseCase.output, candCase.output);
  }, [baseCase, candCase]);

  if (!active) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        No cases available to inspect.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Case List */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 lg:col-span-4 xl:col-span-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Test Cases ({comparisons.length})
          </span>
        </div>
        <div className="max-h-[calc(100vh-11rem)] space-y-1.5 overflow-y-auto pr-1">
          {comparisons.map((item) => {
            const isSelected = item.caseId === active.caseId;
            return (
              <button
                key={item.caseId}
                onClick={() => selectCase(item.caseId)}
                className={`w-full rounded-lg border p-2.5 text-left transition ${
                  isSelected
                    ? 'border-sky-500/50 bg-sky-500/10'
                    : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-sky-400">
                    {item.caseId}
                  </span>
                  <DiffStatusBadge status={item.status} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-300">{item.input}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Deep-Dive Panel */}
      <div className="space-y-5 lg:col-span-8 xl:col-span-9">
        {/* Case Header & Prompt */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-sky-400">{active.caseId}</span>
              <DiffStatusBadge status={active.status} />
              {active.tags.map((t) => (
                <span
                  key={t}
                  className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300"
                >
                  #{t}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-3 font-mono text-xs text-slate-400">
              <span>Candidate: {candCase?.latencyMs ?? 0}ms</span>
              <span>•</span>
              <span>${(candCase?.costUsd ?? 0).toFixed(4)}</span>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Customer Query / Input
              </div>
              <p className="mt-1 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-sm text-slate-100">
                {active.input}
              </p>
            </div>
            {active.expected && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-500/80">
                  Golden Ground Truth (Expected)
                </div>
                <p className="mt-1 rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3 text-sm text-emerald-100/90">
                  {active.expected}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Baseline vs Candidate Output Comparison */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Model Output Comparison</h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <button
                onClick={() => setViewMode('side-by-side')}
                className={`rounded-md px-2.5 py-1 transition ${
                  viewMode === 'side-by-side'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Side-by-Side
              </button>
              <button
                onClick={() => setViewMode('diff')}
                className={`rounded-md px-2.5 py-1 transition ${
                  viewMode === 'diff'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Word Diff
              </button>
            </div>
          </div>

          {viewMode === 'side-by-side' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-400">
                    Baseline ({baseline.model})
                  </span>
                  {active.baselinePassed !== null && (
                    <PassBadge passed={active.baselinePassed} />
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-300">
                  {baseCase?.output ?? 'Not present in baseline run.'}
                </p>
              </div>

              <div className="rounded-lg border border-sky-500/30 bg-slate-950/70 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-sky-300">
                    Candidate ({candidate.model})
                  </span>
                  {active.candidatePassed !== null && (
                    <PassBadge
                      passed={active.candidatePassed}
                      overridden={typeof ann?.overridePassed === 'boolean'}
                    />
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-100">
                  {candCase?.output ?? 'Not present in candidate run.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-4 text-sm leading-relaxed">
              {wordDiff.map((token, idx) =>
                token.type === 'equal' ? (
                  <span key={idx} className="text-slate-300">
                    {token.text}
                  </span>
                ) : token.type === 'added' ? (
                  <span
                    key={idx}
                    className="rounded bg-emerald-500/20 px-0.5 text-emerald-200"
                  >
                    {token.text}
                  </span>
                ) : (
                  <span
                    key={idx}
                    className="rounded bg-rose-500/20 px-0.5 text-rose-300 line-through"
                  >
                    {token.text}
                  </span>
                )
              )}
            </div>
          )}
        </div>

        {/* RAG Context Attribution & Execution Trace */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* RAG Chunks */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  RAG Context Attribution ({candCase?.retrievedChunks?.length ?? 0})
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">Green = Grounded in Output</span>
            </div>

            {candCase?.retrievedChunks && candCase.retrievedChunks.length > 0 ? (
              <div className="space-y-3">
                {candCase.retrievedChunks.map((chunk) => {
                  const groundedTerms = findGroundedTerms(candCase.output, chunk.content);
                  return (
                    <div
                      key={chunk.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-sky-300">
                          {chunk.source}
                          {chunk.page ? ` · p.${chunk.page}` : ''}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                          sim {(chunk.score * 100).toFixed(0)}%
                        </span>
                      </div>
                      {chunk.section && (
                        <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                          {chunk.section}
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-slate-300">
                        <HighlightedChunkText content={chunk.content} terms={groundedTerms} />
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                No retrieved chunks attached for this case.
              </div>
            )}
          </div>

          {/* Trace & Deterministic Evaluators */}
          <div className="space-y-5">
            {/* Trace Waterfall */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-white">Pipeline / Agent Trace</h3>
              </div>
              {candCase?.trace && candCase.trace.length > 0 ? (
                <div className="space-y-2.5">
                  {candCase.trace.map((step) => {
                    const total = Math.max(1, candCase.latencyMs);
                    const pct = Math.max(8, Math.min(100, Math.round((step.latencyMs / total) * 100)));
                    return (
                      <div key={step.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                step.status === 'ok' ? 'bg-emerald-400' : 'bg-rose-400'
                              }`}
                            />
                            <span className="font-mono font-medium text-slate-200">
                              {step.name}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                              {step.type}
                            </span>
                          </div>
                          <span className="font-mono text-slate-400">{step.latencyMs} ms</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              step.status === 'error' ? 'bg-rose-500' : 'bg-sky-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {step.output && (
                          <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                            {step.output}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                  No step-level trace spans attached.
                </div>
              )}
            </div>

            {/* Built-in Evaluator Checks */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-white">Deterministic Evaluator Checks</h3>
              </div>
              <div className="space-y-2">
                {evaluatorResults.map((res) => (
                  <div
                    key={res.evaluatorId}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      {res.passed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      )}
                      <div>
                        <div className="font-medium text-slate-200">{res.evaluatorName}</div>
                        <div className="text-[11px] text-slate-400">{res.reason}</div>
                      </div>
                    </div>
                    <span className="font-mono text-slate-300">
                      {Math.round(res.score * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* FDE Human-in-the-Loop Triage Panel */}
        {candCase && (
          <div className="rounded-xl border border-sky-500/30 bg-slate-900/80 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-white">
                  FDE Human Triage & Customer Sign-Off Notes
                </h3>
                <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                  Auto-saved locally to IndexedDB
                </span>
              </div>
              {ann && (
                <button
                  onClick={() => clearAnnotation(candidate.id, candCase.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Override
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-400">
                  Verdict Override
                </label>
                <div className="mt-1.5 flex gap-2">
                  <button
                    onClick={() =>
                      upsertAnnotation(candidate.id, candCase.id, { overridePassed: true })
                    }
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      active.candidatePassed === true
                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Mark PASS
                  </button>
                  <button
                    onClick={() =>
                      upsertAnnotation(candidate.id, candCase.id, { overridePassed: false })
                    }
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      active.candidatePassed === false
                        ? 'border-rose-500/50 bg-rose-500/20 text-rose-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Mark FAIL
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400">
                  Failure Mode Classification
                </label>
                <select
                  value={effectiveMode ?? ''}
                  onChange={(e) =>
                    upsertAnnotation(candidate.id, candCase.id, {
                      failureMode: (e.target.value || undefined) as FailureMode | undefined,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="">None / Unclassified</option>
                  {(Object.keys(FAILURE_MODE_META) as FailureMode[]).map((mode) => (
                    <option key={mode} value={mode}>
                      {FAILURE_MODE_META[mode].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400">
                  FDE Field Notes (included in Acceptance Report)
                </label>
                <input
                  type="text"
                  value={ann?.notes ?? ''}
                  onChange={(e) =>
                    upsertAnnotation(candidate.id, candCase.id, { notes: e.target.value })
                  }
                  placeholder="e.g. Reranker cold start caused SLA breach; warm pool fixes it"
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
