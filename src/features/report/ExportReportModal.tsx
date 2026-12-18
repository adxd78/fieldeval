import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, X } from 'lucide-react';
import {
  exportAnnotatedJsonl,
  generateHtmlReport,
  generateMarkdownReport,
} from '../../core/report/exportReport';
import type { EvalRun } from '../../core/types/eval';
import { useEvalStore } from '../../store/useEvalStore';

interface ExportReportModalProps {
  open: boolean;
  onClose: () => void;
  baseline: EvalRun;
  candidate: EvalRun;
}

export function ExportReportModal({
  open,
  onClose,
  baseline,
  candidate,
}: ExportReportModalProps) {
  const annotations = useEvalStore((s) => s.annotations);
  const [copied, setCopied] = useState(false);

  const markdown = useMemo(
    () => (open ? generateMarkdownReport(candidate, baseline, annotations) : ''),
    [open, candidate, baseline, annotations]
  );

  if (!open) return null;

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const slug = candidate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Export Customer Acceptance Report</h2>
            <p className="text-xs text-slate-400">
              Includes executive KPIs, regression summary, failure taxonomy, and your FDE field notes
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Export Format Buttons */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            onClick={() =>
              downloadFile(
                generateHtmlReport(candidate, baseline, annotations),
                `${slug}-acceptance-report.html`,
                'text/html;charset=utf-8'
              )
            }
            className="flex items-center gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3.5 text-left transition hover:bg-sky-500/20"
          >
            <FileCode2 className="h-5 w-5 shrink-0 text-sky-400" />
            <div>
              <div className="text-xs font-semibold text-white">Standalone HTML</div>
              <div className="text-[11px] text-slate-400">Executive sign-off ready</div>
            </div>
          </button>

          <button
            onClick={() =>
              downloadFile(markdown, `${slug}-acceptance-report.md`, 'text/markdown;charset=utf-8')
            }
            className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-3.5 text-left transition hover:border-slate-600 hover:bg-slate-800/70"
          >
            <FileText className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-semibold text-white">Markdown (.md)</div>
              <div className="text-[11px] text-slate-400">For GitHub PRs / Notion</div>
            </div>
          </button>

          <button
            onClick={() =>
              downloadFile(
                exportAnnotatedJsonl(candidate, annotations),
                `${slug}-annotated.jsonl`,
                'application/x-ndjson;charset=utf-8'
              )
            }
            className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-3.5 text-left transition hover:border-slate-600 hover:bg-slate-800/70"
          >
            <Download className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <div className="text-xs font-semibold text-white">Annotated JSONL</div>
              <div className="text-[11px] text-slate-400">With FDE triage labels</div>
            </div>
          </button>
        </div>

        {/* Markdown Preview */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Markdown Report Preview</span>
            <button
              onClick={() => void handleCopyMarkdown()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy Markdown
                </>
              )}
            </button>
          </div>
          <pre className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-300">
            {markdown}
          </pre>
        </div>
      </div>
    </div>
  );
}
