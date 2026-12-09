import type {
  AgentChatMessage,
  AgentConfig,
} from '../types/chess';
import { getProviderDisplayLabel } from '../storage/agentSettings';
import { isJsonApiResponse, isNativePlatform } from '../utils/nativePlatform';
import {
  buildAgentSystemPrompt,
  extractLegalMovesFromText,
  type ChessAgentContext,
} from './chessContext';
import { generateLocalCoachReply } from './localCoachEngine';

export interface AgentConnectionResult {
  ok: boolean;
  latencyMs?: number;
  message: string;
  models?: string[];
}

function assertHttpUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Endpoint URL must start with http:// or https://');
  }
  return parsed.toString().replace(/\/+$/, '');
}

async function directAgentTest(
  config: AgentConfig,
): Promise<AgentConnectionResult> {
  const start = Date.now();
  if (config.provider === 'ollama') {
    const baseUrl = assertHttpUrl(config.baseUrl || 'http://localhost:11434');
    const res = await fetch(`${baseUrl}/api/tags`);
    if (!res.ok) {
      return { ok: false, message: `Ollama returned HTTP ${res.status}` };
    }
    const data = (await res.json()) as { models?: { name?: string }[] };
    const models = (data.models ?? [])
      .map((m) => m.name)
      .filter((n): n is string => Boolean(n));
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message:
        models.length > 0
          ? `Connected to Ollama (${models.length} local model${models.length > 1 ? 's' : ''} available).`
          : 'Connected to Ollama (no pulled models found yet).',
      models,
    };
  }

  if (config.provider === 'gemini') {
    const apiKey = (config.apiKey || '').trim();
    if (!apiKey) {
      return { ok: false, message: 'Please enter a Gemini API key.' };
    }
    const model = (config.model || '').trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    });
    if (!res.ok) {
      return { ok: false, message: `Gemini API returned HTTP ${res.status}` };
    }
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `Connected to Google Gemini (${model}).`,
      models: [model],
    };
  }

  if (config.provider === 'openai_compatible') {
    const baseUrl = assertHttpUrl(
      config.baseUrl || 'https://api.openai.com/v1',
    );
    const apiKey = (config.apiKey || '').trim();
    const model = (config.model || '').trim() || 'gpt-4o-mini';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 12,
      }),
    });
    if (!res.ok) {
      return { ok: false, message: `Endpoint returned HTTP ${res.status}` };
    }
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `Connected to endpoint (${model}).`,
      models: [model],
    };
  }

  return { ok: false, message: `Unsupported provider: ${config.provider}` };
}

async function directAgentChat(
  config: AgentConfig,
  systemPrompt: string,
  wireMessages: { role: 'user' | 'assistant'; content: string }[],
  signal?: AbortSignal,
): Promise<string> {
  if (config.provider === 'ollama') {
    const baseUrl = assertHttpUrl(config.baseUrl || 'http://localhost:11434');
    const model = (config.model || '').trim() || 'llama3.1';
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          ...(systemPrompt
            ? [{ role: 'system', content: systemPrompt }]
            : []),
          ...wireMessages,
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
    const data = (await res.json()) as { message?: { content?: string } };
    const content = data.message?.content?.trim();
    if (!content) throw new Error('Ollama returned an empty response.');
    return content;
  }

  if (config.provider === 'gemini') {
    const apiKey = (config.apiKey || '').trim();
    if (!apiKey) throw new Error('Gemini API key is required.');
    const model = (config.model || '').trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        ...(systemPrompt
          ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
          : {}),
        contents: wireMessages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: 0.4 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const content = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (!content) throw new Error('Gemini returned an empty response.');
    return content;
  }

  if (config.provider === 'openai_compatible') {
    const baseUrl = assertHttpUrl(
      config.baseUrl || 'https://api.openai.com/v1',
    );
    const apiKey = (config.apiKey || '').trim();
    const model = (config.model || '').trim() || 'gpt-4o-mini';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          ...(systemPrompt
            ? [{ role: 'system', content: systemPrompt }]
            : []),
          ...wireMessages,
        ],
      }),
    });
    if (!res.ok) throw new Error(`Endpoint returned HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Provider returned an empty response.');
    return content;
  }

  throw new Error(`Unsupported external chat provider: ${config.provider}`);
}

export async function testAgentConnection(
  config: AgentConfig,
): Promise<AgentConnectionResult> {
  if (config.provider === 'builtin') {
    return {
      ok: true,
      latencyMs: 1,
      message:
        'Built-in Local Coach is ready (offline Stockfish + chess.js grounding).',
      models: ['stockfish-local-coach'],
    };
  }

  if (!isNativePlatform()) {
    try {
      const res = await fetch('/api/agent/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: config.provider,
          baseUrl: config.baseUrl,
          model: config.model,
          apiKey: config.apiKey,
        }),
      });
      if (isJsonApiResponse(res)) {
        const data = (await res.json()) as AgentConnectionResult & {
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            message: data.error || data.message || `HTTP ${res.status}`,
          };
        }
        return data;
      }
    } catch {
      // Fall back to direct client request (static PWA / CORS-enabled endpoint)
    }
  }

  try {
    return await directAgentTest(config);
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not reach configured provider endpoint.',
    };
  }
}

export async function sendAgentMessage(
  config: AgentConfig,
  ctx: ChessAgentContext,
  history: AgentChatMessage[],
  userPrompt: string,
  signal?: AbortSignal,
): Promise<AgentChatMessage> {
  const providerLabel = getProviderDisplayLabel(config);
  const isUnsolvedPuzzle =
    ctx.mode === 'puzzle' &&
    ctx.puzzle != null &&
    !(ctx.puzzleSolved ?? ctx.puzzle.status === 'solved');

  let content: string;

  if (config.provider === 'builtin') {
    content = generateLocalCoachReply(ctx, userPrompt, config.coachStyle);
  } else {
    const systemPrompt = buildAgentSystemPrompt(ctx, config.coachStyle);
    const wireMessages = [
      ...history.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: 'user' as const, content: userPrompt },
    ];

    let proxyContent: string | null = null;
    if (!isNativePlatform()) {
      try {
        const res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            provider: config.provider,
            baseUrl: config.baseUrl,
            model: config.model,
            apiKey: config.apiKey,
            systemPrompt,
            messages: wireMessages,
          }),
        });
        if (isJsonApiResponse(res)) {
          const data = (await res.json()) as {
            ok?: boolean;
            content?: string;
            error?: string;
          };
          if (!res.ok || !data.ok || !data.content) {
            throw new Error(
              data.error || `Agent request failed (HTTP ${res.status})`,
            );
          }
          proxyContent = data.content;
        }
      } catch (err) {
        if (
          err instanceof Error &&
          (err.name === 'AbortError' ||
            err.message.startsWith('Agent request failed'))
        ) {
          throw err;
        }
        // Static PWA / offline fallback to direct client call
      }
    }

    content =
      proxyContent ??
      (await directAgentChat(config, systemPrompt, wireMessages, signal));
  }

  const suggestedMoves =
    ctx.fen && !isUnsolvedPuzzle
      ? extractLegalMovesFromText(content, ctx.fen)
      : [];

  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'assistant',
    content,
    createdAt: new Date().toISOString(),
    providerLabel,
    suggestedMoves,
  };
}
