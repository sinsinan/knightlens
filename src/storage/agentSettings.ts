import type { AgentConfig, AgentProviderId } from '../types/chess';

const AGENT_CONFIG_KEY = 'knightlens_agent_config_v1';

export const DEFAULT_AGENT_CONFIG: AgentConfig = {
  provider: 'builtin',
  baseUrl: '',
  model: 'stockfish-local-coach',
  apiKey: '',
  coachStyle: 'concise',
};

export interface AgentProviderPreset {
  id: AgentProviderId;
  name: string;
  tagline: string;
  defaultBaseUrl: string;
  defaultModel: string;
  modelExamples: string[];
  requiresApiKey: boolean;
  requiresBaseUrl: boolean;
}

export const AGENT_PROVIDER_PRESETS: Record<
  AgentProviderId,
  AgentProviderPreset
> = {
  builtin: {
    id: 'builtin',
    name: 'Built-in Coach (Included)',
    tagline:
      'Works offline right away using KnightLens chess analysis — no account or API key needed.',
    defaultBaseUrl: '',
    defaultModel: 'stockfish-local-coach',
    modelExamples: ['stockfish-local-coach'],
    requiresApiKey: false,
    requiresBaseUrl: false,
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local LLM)',
    tagline:
      'Connect your private local Ollama models running on your machine.',
    defaultBaseUrl: 'http://localhost:11434',
    defaultModel: 'llama3.1',
    modelExamples: ['llama3.1', 'qwen2.5:7b', 'mistral', 'gemma2:9b'],
    requiresApiKey: false,
    requiresBaseUrl: true,
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    tagline:
      'Bring your own Gemini API key (or GEMINI_API_KEY env var) proxied locally.',
    defaultBaseUrl: '',
    defaultModel: 'gemini-2.5-flash',
    modelExamples: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    requiresApiKey: true,
    requiresBaseUrl: false,
  },
  openai_compatible: {
    id: 'openai_compatible',
    name: 'OpenAI / Compatible',
    tagline:
      'Works with OpenAI, OpenRouter, Groq, Together, LM Studio, or vLLM endpoints.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelExamples: ['gpt-4o-mini', 'gpt-4.1-mini', 'llama-3.3-70b-versatile'],
    requiresApiKey: true,
    requiresBaseUrl: true,
  },
};

export function loadAgentConfig(): AgentConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_AGENT_CONFIG;
    }
    const raw = window.localStorage.getItem(AGENT_CONFIG_KEY);
    if (!raw) return DEFAULT_AGENT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AgentConfig>;
    const provider: AgentProviderId =
      parsed.provider && parsed.provider in AGENT_PROVIDER_PRESETS
        ? parsed.provider
        : 'builtin';
    const preset = AGENT_PROVIDER_PRESETS[provider];
    return {
      provider,
      baseUrl:
        typeof parsed.baseUrl === 'string'
          ? parsed.baseUrl
          : preset.defaultBaseUrl,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model
          : preset.defaultModel,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      coachStyle:
        parsed.coachStyle === 'socratic' || parsed.coachStyle === 'detailed'
          ? parsed.coachStyle
          : 'concise',
    };
  } catch {
    return DEFAULT_AGENT_CONFIG;
  }
}

export function saveAgentConfig(config: AgentConfig): AgentConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AGENT_CONFIG_KEY, JSON.stringify(config));
      window.dispatchEvent(new Event('knightlens-agent-config'));
    }
  } catch {
    // ignore storage quota errors
  }
  return config;
}

export function getProviderDisplayLabel(config: AgentConfig): string {
  switch (config.provider) {
    case 'builtin':
      return 'Local Coach';
    case 'ollama':
      return `Ollama · ${config.model || 'local'}`;
    case 'gemini':
      return `Gemini · ${config.model || 'flash'}`;
    case 'openai_compatible':
      return config.model || 'OpenAI API';
  }
}
