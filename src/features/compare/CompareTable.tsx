import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { compareRuns } from '../../core/diff/compareRuns';
import { getEffectiveFailureMode } from '../../core/metrics/computeMetrics';
import { annotationKey, type CaseDiffStatus, type EvalRun } from '../../core/types/eval';
import { useEvalStore } from '../../store/useEvalStore';
import { DiffStatusBadge, FailureModeBadge, PassBadge } from '../../components/Badge';

interface CompareTableProps {
  baseline: EvalRun;
  candidate: EvalRun;
}

const STATUS_FILTERS: { value: CaseDiffStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All Cases' },
  { value: 'regressed', label: 'Regressed' },
  { value: 'improved', label: 'Improved' },
  { value: 'stable_fail', label: 'Stable Fail' },
  { value: 'stable_pass', label: 'Stable Pass' },
];

export function CompareTable({ baseline, candidate }: CompareTableProps) {
  const annotations = useEvalStore((s) => s.annotations);
  const selectCase = useEvalStore((s) => s.selectCase);

  const [statusFilter, setStatusFilter] = useState<CaseDiffStatus | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const { comparisons, summary } = useMemo(
    () => compareRuns(baseline, candidate, annotations),
    [baseline, candidate, annotations]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    comparisons.forEach((c) => c.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [comparisons]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return comparisons.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (tagFilter !== 'all' && !c.tags.includes(tagFilter)) return false;
      if (q) {
        const hay = `${c.caseId} ${c.input} ${c.candidate?.output ?? ''} ${c.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [comparisons, statusFilter, tagFilter, query]);

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => {
            const count =
              f.value === 'all'
                ? summary.totalCompared
                : f.value === 'regressed'
                  ? summary.regressed
                  : f.value === 'improved'
                    ? summary.improved
                    : f.value === 'stable_fail'
                      ? summary.stableFail
                      : summary.stablePass;
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                    : 'bg-slate-800/70 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {f.label}{' '}
                <span className="ml-1 font-mono text-[11px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All Tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search case ID or prompt..."
              className="w-56 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs font-medium uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Diff Status</th>
                <th className="px-4 py-3">Baseline → Candidate</th>
                <th className="px-4 py-3">Score Δ</th>
                <th className="px-4 py-3">Latency Δ</th>
                <th className="px-4 py-3">Failure Mode</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((row) => {
                const candMode = row.candidate
                  ? getEffectiveFailureMode(candidate.id, row.candidate, annotations)
                  : undefined;
                const candAnn = row.candidate
                  ? annotations[annotationKey(candidate.id, row.candidate.id)]
                  : undefined;

                return (
                  <tr
                    key={row.caseId}
                    onClick={() => selectCase(row.caseId, true)}
                    className="cursor-pointer transition hover:bg-slate-800/40"
                  >
                    <td className="max-w-md px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-sky-400">
                          {row.caseId}
                        </span>
                        {row.tags.slice(0, 2).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-300">{row.input}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <DiffStatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        {row.baselinePassed !== null ? (
                          <PassBadge passed={row.baselinePassed} />
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                        <ArrowRight className="h-3 w-3 text-slate-600" />
                        {row.candidatePassed !== null ? (
                          <PassBadge
                            passed={row.candidatePassed}
                            overridden={typeof candAnn?.overridePassed === 'boolean'}
                          />
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs">
                      <span
                        className={
                          row.scoreDelta > 0.01
                            ? 'text-emerald-400'
                            : row.scoreDelta < -0.01
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }
                      >
                        {row.scoreDelta >= 0 ? '+' : ''}
                        {(row.scoreDelta * 100).toFixed(0)} pts
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs">
                      <span
                        className={
                          row.latencyDeltaMs <= 0
                            ? 'text-emerald-400'
                            : row.latencyDeltaMs > 800
                              ? 'text-amber-400'
                              : 'text-slate-300'
                        }
                      >
                        {row.latencyDeltaMs > 0 ? '+' : ''}
                        {row.latencyDeltaMs} ms
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {!row.candidatePassed && candMode ? (
                        <FailureModeBadge mode={candMode} />
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="text-xs font-medium text-sky-400 hover:underline">
                        Inspect →
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    No cases match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
