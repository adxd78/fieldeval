# Contributing to FieldEval

Thank you for your interest in contributing to **FieldEval**!

## Development Setup

```bash
npm install
npm run dev
```

## Verification Before Opening a PR

Please make sure all checks pass locally before submitting a pull request:

```bash
npm run typecheck
npm test
npm run build
```

## Ideas for Contributions

- **New Parsers**: Add support for additional evaluation export formats (e.g., LangSmith, Arize Phoenix, Ragas) in `src/core/parser/parseEvalRun.ts`.
- **Evaluator Plugins**: Add deterministic evaluators (e.g., PII detection, JSON Schema validator, citation format checker) to `src/core/evaluators/registry.ts`.
- **Agent Harness Scenarios**: Add new enterprise RAG/Tool-Use test cases or retrievers under `agent-harness/`.
- **Report Templates**: Enhance HTML/Markdown executive acceptance reports in `src/core/report/exportReport.ts`.
