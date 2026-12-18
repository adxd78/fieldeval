import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  FileOutput,
  FileSearch,
  GitCompareArrows,
  Lock,
  Upload,
} from 'lucide-react';
import { useEvalStore, type ActiveTab } from './store/useEvalStore';
import { OverviewDashboard } from './features/overview/OverviewDashboard';
import { CompareTable } from './features/compare/CompareTable';
import { CaseInspector } from './features/inspector/CaseInspector';
import { ImportRunModal } from './features/import/ImportRunModal';
import { ExportReportModal } from './features/report/ExportReportModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RunSelect } from './components/RunSelect';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: 'Acceptance Overview', icon: BarChart3 },
  { id: 'compare', label: 'Regression Matrix', icon: GitCompareArrows },
  { id: 'inspector', label: 'RAG & Trace Inspector', icon: FileSearch },
];

export default function App() {
  const runs = useEvalStore((s) => s.runs);
  const baselineRunId = useEvalStore((s) => s.baselineRunId);
  const candidateRunId = useEvalStore((s) => s.candidateRunId);
  const activeTab = useEvalStore((s) => s.activeTab);
  const hydrate = useEvalStore((s) => s.hydrate);
  const setActiveTab = useEvalStore((s) => s.setActiveTab);
  const setBaselineRunId = useEvalStore((s) => s.setBaselineRunId);
  const setCandidateRunId = useEvalStore((s) => s.setCandidateRunId);
  const swapRuns = useEvalStore((s) => s.swapRuns);
  const deleteRun = useEvalStore((s) => s.deleteRun);

  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const baseline = runs.find((r) => r.id === baselineRunId) ?? runs[0];
  const candidate = runs.find((r) => r.id === candidateRunId) ?? runs[1] ?? runs[0];

  return (
    <div className="flex h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="flex h-screen w-72 shrink-0 flex-col overflow-y-auto border-r border-slate-800/80 bg-slate-900/50 p-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 font-mono text-base font-bold text-sky-400 ring-1 ring-sky-500/30">
            FE
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">FieldEval</div>
            <div className="text-[11px] text-slate-400">FDE AI Acceptance Workbench</div>
          </div>
        </div>

        {/* Privacy Badge */}
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>100% Local-First · Zero Data Upload</span>
        </div>

        {/* Navigation */}
        <nav className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Run Selector */}
        <div className="mt-6 space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Comparison
            </span>
            <button
              onClick={swapRuns}
              title="Swap Baseline and Candidate"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <RunSelect
            label="Baseline Run"
            accent="slate"
            runs={runs}
            selectedId={baseline.id}
            onSelect={setBaselineRunId}
            onDelete={deleteRun}
          />

          <RunSelect
            label="Candidate Run"
            accent="sky"
            runs={runs}
            selectedId={candidate.id}
            onSelect={setCandidateRunId}
            onDelete={deleteRun}
          />
        </div>

        {/* Actions */}
        <div className="mt-auto space-y-2 pt-6">
          <button
            onClick={() => setImportOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5 text-sky-400" />
            Import Run (JSONL / CSV)
          </button>
          <button
            onClick={() => setExportOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <FileOutput className="h-3.5 w-3.5" />
            Export Acceptance Report
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        <div className="mx-auto max-w-7xl">
          <ErrorBoundary resetKey={`${activeTab}-${baseline.id}-${candidate.id}`}>
            {activeTab === 'overview' && (
              <OverviewDashboard baseline={baseline} candidate={candidate} />
            )}
            {activeTab === 'compare' && (
              <CompareTable baseline={baseline} candidate={candidate} />
            )}
            {activeTab === 'inspector' && (
              <CaseInspector baseline={baseline} candidate={candidate} />
            )}
          </ErrorBoundary>
        </div>
      </main>

      {/* Modals */}
      <ImportRunModal open={importOpen} onClose={() => setImportOpen(false)} />
      <ExportReportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        baseline={baseline}
        candidate={candidate}
      />
    </div>
  );
}
