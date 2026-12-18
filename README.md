# FieldEval

**Local-first AI / RAG / Agent evaluation, regression comparison, and customer acceptance workbench built for Forward Deployed Engineers (FDEs).**

[简体中文](./README.zh-CN.md)

---

## Why FieldEval?

When Forward Deployed Engineers deploy LLMs, RAG pipelines, or AI Agents inside enterprise customer environments, three problems come up on every engagement:

1. **Data Privacy**: Customer contracts, support tickets, and production traces cannot be uploaded to third-party SaaS eval platforms.
2. **Regression Attribution**: Stakeholders ask *"Why did case #42 fail?"* or *"Did our new hybrid reranker break anything that previously passed?"*
3. **Executive Sign-Off**: Engineers need a clean, reproducible acceptance report summarizing pass-rate deltas, latency SLAs, failure taxonomies, and human triage notes.

**FieldEval runs 100% in your browser (zero data upload, IndexedDB local persistence)** and ships with realistic built-in enterprise RAG/Agent demo runs so you can explore immediately.

---

## Key Features

- **Acceptance Overview Dashboard**: Executive KPI cards with baseline-vs-candidate deltas (Pass Rate, Regressions, P50/P95 Latency, Eval Cost), category slice comparison chart, latency-vs-quality outlier scatter plot, and failure mode taxonomy.
- **Run-vs-Run Regression Matrix**: Automatically aligns cases by ID and classifies every case as `Regressed`, `Improved`, `Stable Fail`, or `Stable Pass` with instant tag/status/text filtering.
- **RAG Context Attribution & Trace Inspector**:
  - Side-by-side and LCS Word-Diff output comparison.
  - Automatic lexical grounding highlights linking model output back to retrieved chunks.
  - Step-level Agent / RAG execution trace waterfall (`retrieval`, `llm`, `tool`, `guardrail`).
- **FDE Human-in-the-Loop Triage**: Override Pass/Fail verdicts, classify root-cause failure modes, and attach field notes—auto-saved locally in IndexedDB with live KPI recomputation.
- **Pluggable Deterministic Evaluator Engine**: Built-in evaluators (`RAG Lexical Groundedness`, `Reference Key-Term Recall`, `Latency SLA`, `Cost Budget`) with an extensible `EvaluatorRegistry`.
- **Flexible Ingestion & Executive Reporting**:
  - Import `.jsonl`, `.json`, or `.csv` (RFC 4180) with flexible field aliasing.
  - One-click export to **Standalone HTML Acceptance Report**, **Markdown**, or **Annotated JSONL**.

---

## Architecture

```mermaid
flowchart LR
  A["JSONL / JSON / CSV Runs"] --> B["Parser & Normalizer (Zod)"]
  B --> C["Zustand Store + IndexedDB"]
  C --> D["Metrics & Slice Aggregator"]
  C --> E["Run-vs-Run Diff & Grounding Engine"]
  C --> F["Pluggable Evaluator Registry"]
  D & E & F --> G["React Visualization Workbench"]
  G --> H["HTML / Markdown / JSONL Report Exporter"]
```

### Directory Structure

```text
src/
├── core/                 # Framework-agnostic pure TypeScript engines (100% unit-tested)
│   ├── types/            # Canonical domain models (EvalRun, EvalCase, FailureMode, etc.)
│   ├── parser/           # JSON / JSONL / RFC 4180 CSV parser with field aliasing
│   ├── diff/             # Run comparison, LCS word diff, RAG grounded-term matcher
│   ├── metrics/          # P50/P95 latency, category slices, human-override aggregation
│   ├── evaluators/       # Extensible EvaluatorRegistry + built-in deterministic plugins
│   ├── report/           # Standalone HTML, Markdown, and Annotated JSONL generators
│   └── storage/          # Local-first IndexedDB persistence
├── data/                 # Built-in enterprise LegalRAG v1.2 vs v2.0 demo datasets
├── store/                # Zustand workspace store
└── features/             # Feature-sliced UI (overview, compare, inspector, import, report)
```

---

## Quick Start

```bash
git clone https://github.com/<your-username>/fieldeval.git
cd fieldeval
npm install
npm run dev
```

### Run Tests & Production Build

```bash
npm test          # Vitest unit tests for core engines & agent harness
npm run typecheck # Strict TypeScript check
npm run build     # Production Vite bundle
```

---

## Live Hybrid RAG + Tool-Calling Agent Harness (`agent-harness/`)

FieldEval includes a runnable **Enterprise Legal & Support Hybrid Agent** (`baseline_v1` vs `candidate_v2`) that calls real OpenAI-compatible LLM APIs (OpenAI, DeepSeek, Gemini OpenAI endpoint, DashScope, OpenRouter) with both **BM25 Hybrid RAG** and **Function Calling Tools** (`lookup_customer_tickets`, `get_subscription_plan`, `calculate_sla_credit`).

```bash
cp .env.example .env
# Edit .env with your LLM_API_KEY, LLM_BASE_URL, and model names
npm run eval:agent
```

The runner evaluates 10 golden RAG + Tool-Use cases, records full step traces and retrieved chunks, grades outputs (deterministic checks + LLM-as-a-Judge), and writes:
- `eval-outputs/agent-baseline-v1.json`
- `eval-outputs/agent-candidate-v2.json`

Drag both files into **FieldEval → Import Run** to inspect regressions, RAG grounding, and tool-call traces live!

---

## Input Data Format (JSONL Example)

Each line represents one evaluation case (field aliases like `prompt`/`question`, `response`/`answer`, `ground_truth`/`expected`, `latency_ms`/`latency` are normalized automatically):

```json
{"id":"CASE-001","input":"What is the breach notice SLA?","expected":"Within 24 hours.","output":"Within 24 hours per DPA Clause 6.2.","passed":true,"score":0.98,"latencyMs":1420,"costUsd":0.008,"tags":["data-privacy","sla"]}
```

---

## Adding a Custom Evaluator Plugin

```ts
import { defaultEvaluatorRegistry } from './src/core/evaluators/registry';

defaultEvaluatorRegistry.register({
  id: 'no-pii-leak',
  name: 'No Email PII Leak',
  description: 'Flags responses that expose raw email addresses.',
  evaluate: (evalCase) => {
    const hasEmail = /\S+@\S+\.\S+/.test(evalCase.output);
    return {
      evaluatorId: 'no-pii-leak',
      evaluatorName: 'No Email PII Leak',
      passed: !hasEmail,
      score: hasEmail ? 0 : 1,
      reason: hasEmail ? 'Detected raw email address in output' : 'No email PII detected',
    };
  },
});
```

---

## License

MIT
