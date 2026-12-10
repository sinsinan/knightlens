import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DATA_FILE_PATH,
  PUZZLES_FILE_PATH,
  deleteDiskGame,
  deleteDiskPuzzle,
  readDiskGames,
  readDiskPuzzles,
  syncChessComPlayer,
  syncLichessPlayer,
  upsertDiskGames,
  upsertDiskPuzzles,
} from './scripts/chesscomSyncCore.mjs';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function assertHttpUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Provider base URL must use http:// or https://.');
  }
  return cleaned;
}

async function handleAgentTest(body: Record<string, unknown>) {
  const provider = String(body.provider || 'builtin');
  const start = Date.now();

  if (provider === 'builtin') {
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: 'Built-in Local Coach is ready (offline, grounded in Stockfish).',
      models: ['stockfish-local-coach'],
    };
  }

  if (provider === 'ollama') {
    const baseUrl = assertHttpUrl(
      typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl
        : 'http://localhost:11434',
    );
    const res = await fetch(`${baseUrl}/api/tags`);
    if (!res.ok) {
      throw new Error(`Ollama returned HTTP ${res.status}`);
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

  if (provider === 'gemini') {
    const apiKey =
      (typeof body.apiKey === 'string' ? body.apiKey.trim() : '') ||
      (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('Please enter a Gemini API key (or set GEMINI_API_KEY).');
    }
    const model =
      (typeof body.model === 'string' && body.model.trim()) ||
      'gemini-2.5-flash';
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
      throw new Error(`Gemini API returned HTTP ${res.status}`);
    }
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `Connected to Google Gemini (${model}).`,
      models: [model],
    };
  }

  if (provider === 'openai_compatible') {
    const baseUrl = assertHttpUrl(
      typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl
        : 'https://api.openai.com/v1',
    );
    const apiKey =
      (typeof body.apiKey === 'string' ? body.apiKey.trim() : '') ||
      (process.env.OPENAI_API_KEY || '').trim();
    const model =
      (typeof body.model === 'string' && body.model.trim()) || 'gpt-4o-mini';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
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
      throw new Error(`Endpoint returned HTTP ${res.status}`);
    }
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `Connected to endpoint (${model}).`,
      models: [model],
    };
  }

  throw new Error(`Unsupported agent provider: ${provider}`);
}

async function handleAgentChat(body: Record<string, unknown>) {
  const provider = String(body.provider || 'builtin');
  const systemPrompt =
    typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages = rawMessages
    .filter(
      (m): m is { role: 'user' | 'assistant'; content: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: string }).role === 'user' ||
          (m as { role?: string }).role === 'assistant') &&
        typeof (m as { content?: unknown }).content === 'string',
    )
    .map((m) => ({ role: m.role, content: m.content }));

  if (provider === 'ollama') {
    const baseUrl = assertHttpUrl(
      typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl
        : 'http://localhost:11434',
    );
    const model =
      (typeof body.model === 'string' && body.model.trim()) || 'llama3.1';
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          ...(systemPrompt
            ? [{ role: 'system', content: systemPrompt }]
            : []),
          ...messages,
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Ollama returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    const content = data.message?.content?.trim();
    if (!content) throw new Error('Ollama returned an empty response.');
    return { ok: true, content };
  }

  if (provider === 'gemini') {
    const apiKey =
      (typeof body.apiKey === 'string' ? body.apiKey.trim() : '') ||
      (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('Gemini API key is required.');
    }
    const model =
      (typeof body.model === 'string' && body.model.trim()) ||
      'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt
          ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
          : {}),
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: 0.4 },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const content = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (!content) throw new Error('Gemini returned an empty response.');
    return { ok: true, content };
  }

  if (provider === 'openai_compatible') {
    const baseUrl = assertHttpUrl(
      typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl
        : 'https://api.openai.com/v1',
    );
    const apiKey =
      (typeof body.apiKey === 'string' ? body.apiKey.trim() : '') ||
      (process.env.OPENAI_API_KEY || '').trim();
    const model =
      (typeof body.model === 'string' && body.model.trim()) || 'gpt-4o-mini';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          ...(systemPrompt
            ? [{ role: 'system', content: systemPrompt }]
            : []),
          ...messages,
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Endpoint returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Provider returned an empty response.');
    return { ok: true, content };
  }

  throw new Error(`Unsupported external chat provider: ${provider}`);
}

function localGamesApiPlugin(): Plugin {
  return {
    name: 'local-games-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        const [pathname, queryStr = ''] = rawUrl.split('?');

        if (!pathname.startsWith('/api/')) {
          return next();
        }

        try {
          if (pathname === '/api/games' && req.method === 'GET') {
            const games = readDiskGames();
            return sendJson(res, 200, {
              games,
              storagePath: DATA_FILE_PATH,
            });
          }

          if (pathname === '/api/games/upsert' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const records = Array.isArray(body.records) ? body.records : [];
            const result = upsertDiskGames(records);
            return sendJson(res, 200, result);
          }

          if (pathname === '/api/games' && req.method === 'DELETE') {
            const params = new URLSearchParams(queryStr);
            const id = params.get('id') || '';
            const games = deleteDiskGame(id);
            return sendJson(res, 200, { games });
          }

          if (pathname === '/api/puzzles' && req.method === 'GET') {
            const puzzles = readDiskPuzzles();
            return sendJson(res, 200, {
              puzzles,
              storagePath: PUZZLES_FILE_PATH,
            });
          }

          if (pathname === '/api/puzzles/upsert' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const puzzles = Array.isArray(body.puzzles) ? body.puzzles : [];
            const result = upsertDiskPuzzles(puzzles);
            return sendJson(res, 200, result);
          }

          if (pathname === '/api/puzzles' && req.method === 'DELETE') {
            const params = new URLSearchParams(queryStr);
            const id = params.get('id') || '';
            const puzzles = deleteDiskPuzzle(id);
            return sendJson(res, 200, { puzzles });
          }

          if (pathname === '/api/agent/test' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await handleAgentTest(body);
            return sendJson(res, 200, result);
          }

          if (pathname === '/api/agent/chat' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await handleAgentChat(body);
            return sendJson(res, 200, result);
          }

          if (pathname === '/api/sync-chesscom' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const username =
              typeof body.username === 'string' ? body.username.trim() : '';
            if (!username) {
              return sendJson(res, 400, {
                error: 'Please provide a Chess.com username.',
              });
            }
            const result = await syncChessComPlayer(username);
            return sendJson(res, 200, result);
          }

          if (pathname === '/api/sync-lichess' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const username =
              typeof body.username === 'string' ? body.username.trim() : '';
            const maxGames =
              typeof body.maxGames === 'number' ? body.maxGames : 200;
            if (!username) {
              return sendJson(res, 400, {
                error: 'Please provide a Lichess username.',
              });
            }
            const result = await syncLichessPlayer(username, maxGames);
            return sendJson(res, 200, result);
          }

          return sendJson(res, 404, { error: 'Not found' });
        } catch (err) {
          return sendJson(res, 500, {
            error: err instanceof Error ? err.message : 'Server error',
          });
        }
      });
    },
  };
}

const rawBase = process.env.VITE_BASE_PATH || '/';
const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    localGamesApiPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: [
        'icons/icon.svg',
        'icons/apple-touch-icon-180.png',
        'stockfish/*',
      ],
      manifest: {
        name: 'KnightLens — Chess Study Studio',
        short_name: 'KnightLens',
        description:
          'Open-source chess analysis, offline Stockfish evaluation, tactical puzzles, and coaching.',
        theme_color: '#12100e',
        background_color: '#12100e',
        display: 'standalone',
        orientation: 'any',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: `${basePath}icons/icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: `${basePath}icons/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: `${basePath}icons/icon-maskable-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,ico,woff2}'],
        globIgnores: ['og-image.png'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [
          /^\/api\//,
          /\/robots\.txt$/,
          /\/sitemap\.xml$/,
        ],
      },
    }),
  ],
});
