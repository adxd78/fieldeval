import type { ToolDefinition } from '../tools/enterpriseTools.ts';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature?: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatCompletionResult {
  message: ChatMessage;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const lower = model.toLowerCase();
  // Approximate per-1M token pricing for common models
  let inRate = 0.5;
  let outRate = 1.5;
  if (lower.includes('gpt-4o-mini') || lower.includes('flash') || lower.includes('deepseek')) {
    inRate = 0.15;
    outRate = 0.6;
  } else if (lower.includes('gpt-4o') || lower.includes('pro') || lower.includes('sonnet')) {
    inRate = 2.5;
    outRate = 10.0;
  }
  return Number(((inputTokens * inRate + outputTokens * outRate) / 1_000_000).toFixed(6));
}

export async function createChatCompletion(
  config: LlmConfig,
  messages: ChatMessage[],
  tools?: ToolDefinition[]
): Promise<ChatCompletionResult> {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const start = performance.now();

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: config.temperature ?? 0,
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const cause =
      err instanceof Error && 'cause' in err && err.cause
        ? ` (${String(err.cause)})`
        : '';
    throw new Error(
      `Network error calling ${endpoint}: ${err instanceof Error ? err.message : String(err)}${cause}`
    );
  }

  const latencyMs = Math.round(performance.now() - start);

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`LLM API Error (${res.status}): ${errorText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: ChatMessage }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const message = data.choices?.[0]?.message;
  if (!message) {
    throw new Error('LLM API returned empty choices.');
  }

  return {
    message,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
    latencyMs,
  };
}
