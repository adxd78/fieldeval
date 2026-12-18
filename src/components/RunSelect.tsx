import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Trash2 } from 'lucide-react';
import type { EvalRun } from '../core/types/eval';

interface RunSelectProps {
  label: string;
  accent?: 'sky' | 'slate';
  runs: EvalRun[];
  selectedId: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export function RunSelect({
  label,
  accent = 'slate',
  runs,
  selectedId,
  onSelect,
  onDelete,
}: RunSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = runs.find((r) => r.id === selectedId) ?? runs[0];

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1 flex items-center justify-between">
        <span
          className={`text-[11px] font-medium ${
            accent === 'sky' ? 'text-sky-400/90' : 'text-slate-500'
          }`}
        >
          {label}
        </span>
        <span className="font-mono text-[10px] text-slate-500">
          {selected.cases.length} cases
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-slate-900 px-2.5 py-2 text-left text-xs transition ${
          accent === 'sky'
            ? 'border-sky-500/40 text-white hover:border-sky-400'
            : 'border-slate-800 text-slate-200 hover:border-slate-700'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{selected.name}</div>
          <div className="truncate font-mono text-[10px] text-slate-400">
            {selected.model} · {selected.promptVersion}
          </div>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-2xl">
          {runs.map((run) => {
            const isSelected = run.id === selected.id;
            return (
              <div
                key={run.id}
                className={`group flex items-center gap-1 rounded-lg transition ${
                  isSelected ? 'bg-sky-500/15' : 'hover:bg-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(run.id);
                    setOpen(false);
                  }}
                  className="flex min-w-0 flex-1 items-start gap-2 px-2 py-2 text-left"
                >
                  <Check
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isSelected ? 'text-sky-400 opacity-100' : 'opacity-0'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-xs ${
                        isSelected ? 'font-semibold text-white' : 'text-slate-200'
                      }`}
                    >
                      {run.name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      {run.model} · {run.cases.length} cases
                      {run.sourceFormat === 'builtin' ? ' · demo' : ' · imported'}
                    </div>
                  </div>
                </button>

                {run.sourceFormat !== 'builtin' && (
                  <button
                    type="button"
                    title="Remove imported run"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(run.id);
                    }}
                    className="mr-1 rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
