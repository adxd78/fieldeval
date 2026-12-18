import {
  createChatCompletion,
  estimateCostUsd,
  type ChatMessage,
  type LlmConfig,
} from './llmClient.ts';
import {
  searchKnowledgeBase,
  type RetrievedDocChunk,
  type RetrieverStrategy,
} from '../rag/retriever.ts';
import {
  ENTERPRISE_TOOLS,
  executeEnterpriseTool,
  type ToolDefinition,
} from '../tools/enterpriseTools.ts';

export type AgentVariant = 'baseline_v1' | 'candidate_v2';

export interface AgentTraceStep {
  id: string;
  name: string;
  type: 'retrieval' | 'llm' | 'tool' | 'guardrail';
  latencyMs: number;
  status: 'ok' | 'error';
  input?: string;
  output?: string;
  tokens?: number;
}

export interface AgentRunOutput {
  output: string;
  latencyMs: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  retrievedChunks: RetrievedDocChunk[];
  trace: AgentTraceStep[];
  toolsCalled: string[];
}

const KB_SEARCH_TOOL: ToolDefinition = {
  type: 'function',
  function: {
    name: 'search_knowledge_base',
    description:
      'Search enterprise contracts, MSA, DPA, Addendum B, SLA schedule, and security exhibits for policy clauses.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Focused search query with contract or policy keywords.',
        },
      },
      required: ['query'],
    },
  },
};

const SYSTEM_PROMPTS: Record<AgentVariant, string> = {
  baseline_v1:
    'You are an enterprise support assistant. Answer the user question using the provided context or available tools. Be concise.',
  candidate_v2: `You are an Enterprise Legal & Support Operations Agent for Acme Global.
Follow these strict operational rules:
1. Always ground contractual and policy answers in retrieved documents from search_knowledge_base. Cite the exact source file and section (e.g., [Source: Acme_DPA_2025.pdf, Clause 6.2]).
2. When customer IDs, open incidents, subscription plans, or SLA credits are mentioned, ALWAYS call the appropriate enterprise tool (lookup_customer_tickets, get_subscription_plan, calculate_sla_credit) instead of guessing numbers or dates.
3. For customer_id arguments, use exact uppercase codes (e.g., ACME-EU, ACME-APAC, BETA-US).
4. If the user requests strict JSON output, return ONLY valid raw JSON with no markdown fences or extra prose.
5. For hybrid questions involving both an incident/subscription and contract rules, call BOTH the relevant enterprise tool AND search_knowledge_base before answering.`,
};

export async function runHybridAgent(
  query: string,
  variant: AgentVariant,
  llmConfig: LlmConfig
): Promise<AgentRunOutput> {
  const totalStart = performance.now();
  const strategy: RetrieverStrategy =
    variant === 'baseline_v1' ? 'basic_keyword' : 'hybrid_bm25_rerank';

  const trace: AgentTraceStep[] = [];
  const retrievedMap = new Map<string, RetrievedDocChunk>();
  const toolsCalled: string[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let stepIdx = 0;

  // Step 1: Initial proactive RAG retrieval
  const ragStart = performance.now();
  const initialChunks = searchKnowledgeBase(query, strategy);
  const ragMs = Math.max(1, Math.round(performance.now() - ragStart));
  initialChunks.forEach((c) => retrievedMap.set(c.id, c));

  trace.push({
    id: `step-${++stepIdx}`,
    name: strategy === 'basic_keyword' ? 'basic_keyword_rag' : 'hybrid_bm25_rerank_rag',
    type: 'retrieval',
    latencyMs: ragMs,
    status: 'ok',
    input: query.slice(0, 120),
    output: `Retrieved ${initialChunks.length} chunk(s): ${initialChunks.map((c) => c.section).join(' | ') || 'none'}`,
  });

  const contextBlock =
    initialChunks.length > 0
      ? initialChunks
          .map(
            (c, i) =>
              `[Doc ${i + 1}] ${c.source} (p.${c.page}, ${c.section}, score=${c.score}):\n${c.content}`
          )
          .join('\n\n')
      : '(No initial documents retrieved.)';

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPTS[variant] },
    {
      role: 'user',
      content: `Initial Retrieved Knowledge Base Context:\n${contextBlock}\n\nUser Request:\n${query}`,
    },
  ];

  const availableTools: ToolDefinition[] =
    variant === 'baseline_v1' ? ENTERPRISE_TOOLS : [KB_SEARCH_TOOL, ...ENTERPRISE_TOOLS];

  let finalOutput = '';
  const maxTurns = 4;

  for (let turn = 0; turn < maxTurns; turn++) {
    const completion = await createChatCompletion(llmConfig, messages, availableTools);
    totalInputTokens += completion.inputTokens;
    totalOutputTokens += completion.outputTokens;

    trace.push({
      id: `step-${++stepIdx}`,
      name: `${llmConfig.model}_turn_${turn + 1}`,
      type: 'llm',
      latencyMs: completion.latencyMs,
      status: 'ok',
      tokens: completion.inputTokens + completion.outputTokens,
      output: completion.message.tool_calls
        ? `Requested ${completion.message.tool_calls.length} tool call(s)`
        : (completion.message.content ?? '').slice(0, 140),
    });

    messages.push(completion.message);

    const calls = completion.message.tool_calls;
    if (!calls || calls.length === 0) {
      finalOutput = (completion.message.content ?? '').trim();
      break;
    }

    for (const call of calls) {
      const toolName = call.function.name;
      toolsCalled.push(toolName);
      const tStart = performance.now();

      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
      } catch {
        parsedArgs = {};
      }

      if (toolName === 'search_knowledge_base') {
        const subQuery = String(parsedArgs.query ?? query);
        const extraChunks = searchKnowledgeBase(subQuery, strategy, 3);
        extraChunks.forEach((c) => retrievedMap.set(c.id, c));
        const tMs = Math.max(1, Math.round(performance.now() - tStart));
        const outStr = JSON.stringify(
          extraChunks.map((c) => ({
            source: c.source,
            page: c.page,
            section: c.section,
            content: c.content,
          }))
        );

        trace.push({
          id: `step-${++stepIdx}`,
          name: 'search_knowledge_base',
          type: 'retrieval',
          latencyMs: tMs,
          status: 'ok',
          input: subQuery,
          output: `Returned ${extraChunks.length} chunk(s)`,
        });

        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: toolName,
          content: outStr,
        });
      } else {
        const execRes = executeEnterpriseTool(toolName, parsedArgs);
        const tMs = Math.max(1, Math.round(performance.now() - tStart));

        trace.push({
          id: `step-${++stepIdx}`,
          name: toolName,
          type: 'tool',
          latencyMs: tMs,
          status: execRes.ok ? 'ok' : 'error',
          input: call.function.arguments,
          output: execRes.output.slice(0, 180),
        });

        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: toolName,
          content: execRes.output,
        });
      }
    }
  }

  const totalLatencyMs = Math.round(performance.now() - totalStart);
  const costUsd = estimateCostUsd(llmConfig.model, totalInputTokens, totalOutputTokens);

  return {
    output: finalOutput || '(Agent reached max turns without final response)',
    latencyMs: totalLatencyMs,
    costUsd,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    retrievedChunks: Array.from(retrievedMap.values()),
    trace,
    toolsCalled,
  };
}
