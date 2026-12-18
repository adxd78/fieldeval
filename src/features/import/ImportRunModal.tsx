import { useState, type DragEvent } from 'react';
import { Download, FileUp, X } from 'lucide-react';
import { parseEvalRun } from '../../core/parser/parseEvalRun';
import { useEvalStore } from '../../store/useEvalStore';

interface ImportRunModalProps {
  open: boolean;
  onClose: () => void;
}

const SAMPLE_JSONL_TEMPLATE = [
  JSON.stringify({
    id: 'CASE-001',
    input: 'What is the termination notice period for convenience?',
    expected: '60 days prior written notice.',
    output: 'Either party may terminate with 60 days prior written notice.',
    passed: true,
    score: 0.96,
    latencyMs: 1120,
    costUsd: 0.004,
    tags: ['termination', 'msa'],
  }),
  JSON.stringify({
    id: 'CASE-002',
    input: 'What is the breach notification SLA?',
    expected: 'Within 24 hours.',
    output: 'Within 72 hours per GDPR.',
    passed: false,
    score: 0.25,
    latencyMs: 1340,
    costUsd: 0.005,
    tags: ['data-privacy', 'sla'],
    failureMode: 'hallucination',
  }),
].join('\n');

export function ImportRunModal({ open, onClose }: ImportRunModalProps) {
  const addRun = useEvalStore((s) => s.addRun);

  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [runName, setRunName] = useState('');
  const [model, setModel] = useState('');
  const [assignAs, setAssignAs] = useState<'candidate' | 'baseline'>('candidate');
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  if (!open) return null;

  const handleFile = async (file: File) => {
    const text = await file.text();
    setRawText(text);
    setFileName(file.name);
    setRunName(file.name.replace(/\.(jsonl?|csv)$/i, ''));
    setError(null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleImport = () => {
    try {
      const parsed = parseEvalRun(rawText, {
        fileName: fileName || 'pasted.jsonl',
        name: runName.trim() || undefined,
        model: model.trim() || undefined,
      });
      addRun(parsed, assignAs);
      setRawText('');
      setFileName('');
      setRunName('');
      setModel('');
      setError(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse evaluation file.');
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE_JSONL_TEMPLATE], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fieldeval-sample.jsonl';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Import Evaluation Run</h2>
            <p className="text-xs text-slate-400">
              Supports JSONL, JSON, and CSV · Processed 100% locally in your browser
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
            dragging
              ? 'border-sky-400 bg-sky-500/10'
              : 'border-slate-700 bg-slate-950/50 hover:border-slate-600'
          }`}
        >
          <FileUp className="h-7 w-7 text-sky-400" />
          <p className="mt-2 text-sm text-slate-200">
            Drop a <span className="font-mono text-sky-300">.jsonl</span>,{' '}
            <span className="font-mono text-sky-300">.json</span>, or{' '}
            <span className="font-mono text-sky-300">.csv</span> file here
          </p>
          <div className="mt-3 flex items-center gap-3">
            <label className="cursor-pointer rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/30">
              Browse File
              <input
                type="file"
                accept=".json,.jsonl,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> Sample JSONL
            </button>
          </div>
          {fileName && (
            <div className="mt-2 font-mono text-xs text-emerald-400">Loaded: {fileName}</div>
          )}
        </div>

        {/* Metadata Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-slate-400">Run Name</label>
            <input
              type="text"
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
              placeholder="e.g. RAG v2.1 Candidate"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400">Model</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. gemini-2.5-pro"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400">Assign As</label>
            <select
              value={assignAs}
              onChange={(e) => setAssignAs(e.target.value as 'candidate' | 'baseline')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="candidate">Candidate Run</option>
              <option value="baseline">Baseline Run</option>
            </select>
          </div>
        </div>

        {/* Paste Raw Payload */}
        <div className="mt-3">
          <label className="block text-xs text-slate-400">
            Or paste raw JSONL / JSON / CSV payload directly
          </label>
          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder='{"id": "CASE-001", "input": "...", "output": "...", "passed": true, "score": 0.95, "latencyMs": 950}'
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 placeholder-slate-600 focus:border-sky-500 focus:outline-none"
          />
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={handleImport}
            disabled={!rawText.trim()}
            className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Import & Analyze
          </button>
        </div>
      </div>
    </div>
  );
}
