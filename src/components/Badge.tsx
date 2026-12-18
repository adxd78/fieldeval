import type { CaseDiffStatus, FailureMode } from '../core/types/eval';
import { FAILURE_MODE_META } from '../core/types/eval';

export function DiffStatusBadge({ status }: { status: CaseDiffStatus }) {
  const styles: Record<CaseDiffStatus, string> = {
    regressed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    improved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    stable_pass: 'bg-slate-800 text-slate-300 border-slate-700',
    stable_fail: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    added: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    removed: 'bg-slate-800 text-slate-400 border-slate-700',
  };

  const labels: Record<CaseDiffStatus, string> = {
    regressed: 'Regressed',
    improved: 'Improved',
    stable_pass: 'Stable Pass',
    stable_fail: 'Stable Fail',
    added: 'Added',
    removed: 'Removed',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function PassBadge({ passed, overridden }: { passed: boolean; overridden?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
        passed
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${passed ? 'bg-emerald-400' : 'bg-rose-400'}`} />
      {passed ? 'PASS' : 'FAIL'}
      {overridden ? <span className="text-[10px] opacity-75">(FDE)</span> : null}
    </span>
  );
}

export function FailureModeBadge({ mode }: { mode: FailureMode }) {
  const meta = FAILURE_MODE_META[mode] ?? FAILURE_MODE_META.other;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-xs text-slate-200"
      title={meta.description}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.shortLabel}
    </span>
  );
}
