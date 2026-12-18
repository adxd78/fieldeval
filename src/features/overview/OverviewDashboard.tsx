import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { compareRuns } from '../../core/diff/compareRuns';
import { computeRunMetrics } from '../../core/metrics/computeMetrics';
import { FAILURE_MODE_META, type EvalRun, type FailureMode } from '../../core/types/eval';
import { useEvalStore } from '../../store/useEvalStore';
import { DiffStatusBadge } from '../../components/Badge';

interface OverviewDashboardProps {
  baseline: EvalRun;
  candidate: EvalRun;
}

export function OverviewDashboard({ baseline, candidate }: OverviewDashboardProps) {
  const annotations = useEvalStore((s) => s.annotations);
  const selectCase = useEvalStore((s) => s.selectCase);

  const baseMetrics = computeRunMetrics(baseline, annotations);
  const candMetrics = computeRunMetrics(candidate, annotations);
  const { comparisons, summary } = compareRuns(baseline, candidate, annotations);

  // Merge category slice breakdown for grouped bar chart
  const baseTagMap = new Map(baseMetrics.tagBreakdown.map((t) => [t.tag, t]));
  const tagChartData = candMetrics.tagBreakdown.map((t) => ({
    tag: t.tag,
    Baseline: Math.round((baseTagMap.get(t.tag)?.passRate ?? 0) * 100),
    Candidate: Math.round(t.passRate * 100),
    total: t.total,
  }));

  // Failure mode taxonomy data
  const failureData = (Object.entries(candMetrics.failureModeCounts) as [FailureMode, number][])
    .filter(([, count]) => count > 0)
    .map(([mode, count]) => ({
      mode,
      label: FAILURE_MODE_META[mode].label,
      count,
      color: FAILURE_MODE_META[mode].color,
    }))
    .sort((a, b) => b.count - a.count);

  // Scatter plot: Latency vs Score (colored by pass/fail)
  const scatterData = candidate.cases.map((c) => ({
    id: c.id,
    latencyMs: c.latencyMs,
    scorePct: Math.round(c.score * 100),
    costUsd: Number((c.costUsd * 1000).toFixed(2)), // millidollars for bubble size
    passed: c.passed,
  }));

  const priorityRegressions = comparisons.filter(
    (c) => c.status === 'regressed' || c.status === 'stable_fail'
  );

  const passDeltaPct = (summary.passRateDelta * 100).toFixed(1);
  const latencyDelta = summary.p95LatencyDeltaMs;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-sky-400">
            <span>Customer Acceptance Overview</span>
            {candidate.customer && (
              <>
                <span className="text-slate-600">•</span>
                <span className="text-slate-300">{candidate.customer}</span>
              </>
            )}
          </div>
          <h1 className="mt-1 text-xl font-semibold text-white">{candidate.name}</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Comparing <span className="font-mono text-sky-300">{candidate.model}</span> (
            {candidate.promptVersion}) against baseline{' '}
            <span className="font-mono text-slate-300">{baseline.model}</span> (
            {baseline.promptVersion})
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-emerald-300">
            <span className="font-semibold">{summary.improved}</span> Improved
          </div>
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-rose-300">
            <span className="font-semibold">{summary.regressed}</span> Regressed
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-slate-300">
            <span className="font-semibold">{summary.stablePass}</span> Stable Pass
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>PASS RATE</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-white">
              {(candMetrics.passRate * 100).toFixed(1)}%
            </span>
            <span
              className={`inline-flex items-center text-xs font-semibold ${
                summary.passRateDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {summary.passRateDelta >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {summary.passRateDelta >= 0 ? '+' : ''}
              {passDeltaPct}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {candMetrics.passed}/{candMetrics.total} passed (Baseline:{' '}
            {(baseMetrics.passRate * 100).toFixed(1)}%)
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>REGRESSIONS</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-white">{summary.regressed}</span>
            <span className="text-xs font-medium text-slate-400">
              {summary.stableFail} persistent fail
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Pass → Fail cases requiring FDE triage before sign-off
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>P95 LATENCY</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-white">{candMetrics.p95LatencyMs} ms</span>
            <span
              className={`inline-flex items-center text-xs font-semibold ${
                latencyDelta <= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {latencyDelta > 0 ? '+' : ''}
              {latencyDelta} ms
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            P50: {candMetrics.p50LatencyMs} ms · Avg: {candMetrics.avgLatencyMs} ms
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>EVAL SUITE COST</span>
            <Coins className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-white">
              ${candMetrics.totalCostUsd.toFixed(3)}
            </span>
            <span className="text-xs font-medium text-slate-400">
              ${candMetrics.avgCostUsd.toFixed(4)} / req
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Baseline total: ${baseMetrics.totalCostUsd.toFixed(3)}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Category Slice Comparison */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Pass Rate by Category Slice (%)</h2>
              <p className="text-xs text-slate-400">Baseline vs Candidate across domain tags</p>
            </div>
            <TrendingUp className="h-4 w-4 text-slate-500" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`bar-${baseline.id}-${candidate.id}`}
                data={tagChartData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="tag" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="Baseline"
                  fill="#475569"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="Candidate"
                  fill="#38bdf8"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Latency vs Quality Scatter */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-white">Latency vs Quality Score</h2>
            <p className="text-xs text-slate-400">
              Identify slow outliers and expensive failures (click points to inspect)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                key={`scatter-${candidate.id}`}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  type="number"
                  dataKey="latencyMs"
                  name="Latency"
                  unit="ms"
                  stroke="#94a3b8"
                  fontSize={11}
                />
                <YAxis
                  type="number"
                  dataKey="scorePct"
                  name="Score"
                  unit="%"
                  domain={[0, 105]}
                  stroke="#94a3b8"
                  fontSize={11}
                />
                <ZAxis type="number" dataKey="costUsd" range={[60, 220]} name="Cost (m$)" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Scatter
                  data={scatterData}
                  isAnimationActive={false}
                  onClick={(point) => {
                    if (point?.id) selectCase(String(point.id), true);
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.passed ? '#10b981' : '#f43f5e'}
                      fillOpacity={0.85}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Failure Taxonomy + Priority Triage Queue */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h2 className="text-sm font-semibold text-white">Failure Mode Taxonomy</h2>
          <p className="mb-4 text-xs text-slate-400">Root-cause distribution in Candidate run</p>
          {failureData.length === 0 ? (
            <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
              No categorized failures in candidate run.
            </div>
          ) : (
            <div className="space-y-3">
              {failureData.map((item) => {
                const pct = Math.round((item.count / Math.max(1, candMetrics.failed)) * 100);
                return (
                  <div key={item.mode}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-200">{item.label}</span>
                      <span className="font-mono text-slate-400">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Priority FDE Triage Queue ({priorityRegressions.length})
              </h2>
              <p className="text-xs text-slate-400">
                Regressions and persistent failures sorted by customer impact
              </p>
            </div>
          </div>

          {priorityRegressions.length === 0 ? (
            <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-emerald-400">
              Zero regressions or persistent failures. Ready for customer sign-off!
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {priorityRegressions.map((item) => (
                <button
                  key={item.caseId}
                  onClick={() => selectCase(item.caseId, true)}
                  className="flex w-full items-start justify-between gap-4 py-3 text-left transition hover:bg-slate-800/40 rounded-lg px-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-sky-400">
                        {item.caseId}
                      </span>
                      <DiffStatusBadge status={item.status} />
                      {item.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-200">{item.input}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs">
                    <div className="text-slate-300">
                      {item.candidate?.latencyMs ?? 0} ms
                    </div>
                    <div
                      className={
                        item.scoreDelta < 0 ? 'text-rose-400' : 'text-slate-500'
                      }
                    >
                      {item.scoreDelta >= 0 ? '+' : ''}
                      {(item.scoreDelta * 100).toFixed(0)} pts
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
