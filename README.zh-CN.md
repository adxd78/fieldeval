# FieldEval

**面向 Forward Deployed Engineer（前线部署工程师）的纯本地 AI / RAG / Agent 验收评测、回归对比与归因工作台。**

[English](./README.md)

---

## 为什么做 FieldEval？

FDE 在企业客户现场落地大模型、RAG 或 Agent 时，经常遇到三个痛点：

1. **数据隐私红线**：客户的合同、工单、生产日志绝不能上传到第三方 SaaS 评测平台。
2. **回归定位困难**：客户常问“为什么第 42 条答错了？”、“升级新 Prompt / 混合检索后，有没有把原本对的 Case 改坏？”。
3. **验收交付繁琐**：每次迭代都需要把通过率变化、P95 延迟、失败归因和人工复核结论整理成给客户高层看的验收报告。

**FieldEval 100% 在浏览器本地运行（零上传，IndexedDB 本地持久化）**，开箱自带企业级 LegalRAG v1.2 vs v2.0 演示数据集。

---

## 核心功能

- **验收总览看板**：核心指标对比卡片（Pass Rate、Regressions、P95 延迟、评测成本）、按业务标签分片对比柱状图、延迟-质量散点图、失败模式分布。
- **双版本回归矩阵**：按 Case ID 自动对齐 Baseline 与 Candidate，精准标记 `Regressed`（退化）/ `Improved`（提升）/ `Stable Fail` / `Stable Pass`，支持多维度筛选。
- **RAG 溯源与 Trace 归因检查器**：
  - 支持双栏对比与词级 Diff（LCS）查看输出变化。
  - 自动高亮模型回答与检索片段（Retrieved Chunks）的词项对应关系。
  - 展示 `retrieval` / `llm` / `tool` / `guardrail` 全链路耗时瀑布图。
- **FDE 人工复核打标**：支持覆盖 Pass/Fail 结论、归类 Failure Mode、记录现场备注，实时同步至 IndexedDB 并重算所有图表。
- **可扩展评测器插件机制**：内置 RAG Groundedness、Reference Recall、Latency SLA、Cost Guardrail，支持通过 `EvaluatorRegistry` 注册自定义规则。
- **灵活导入与一键导出报告**：支持拖入 `.jsonl` / `.json` / `.csv`；一键导出 **独立 HTML 客户验收报告**、**Markdown 报告** 与 **带标注的 JSONL**。

---

## 快速开始

```bash
git clone https://github.com/<your-username>/fieldeval.git
cd fieldeval
npm install
npm run dev
```

### 运行测试与构建

```bash
npm test          # 运行核心引擎与 Agent Harness 单元测试
npm run typecheck # TypeScript 严格类型检查
npm run build     # 生产环境构建
```

---

## 内置可运行 Hybrid RAG + 工具调用 Agent（`agent-harness/`）

仓库自带一套完整的**企业法务与运维支持混合 Agent**，同时涵盖 **RAG 检索（v1 关键词基础检索 vs v2 BM25+双词组混合重排）** 与 **真实 Function Calling 工具调用**（工单查询、套餐查询、SLA 赔付计算），支持任意 OpenAI 兼容大模型 API（OpenAI / DeepSeek / Gemini / 通义千问 / OpenRouter）：

```bash
cp .env.example .env
# 在 .env 中填入你的 LLM_API_KEY、LLM_BASE_URL 和模型名
npm run eval:agent
```

运行完成后会在 `eval-outputs/` 生成：
- `agent-baseline-v1.json`（Baseline v1 评测结果，含完整检索片段与链路 Trace）
- `agent-candidate-v2.json`（Candidate v2 评测结果）

启动 `npm run dev`，把这两个文件直接拖进 **FieldEval → Import Run** 即可可视化对比你自己的真实大模型评测结果！

---

## 开源协议

MIT
