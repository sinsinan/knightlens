import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  XCircle,
} from 'lucide-react';
import {
  testAgentConnection,
  type AgentConnectionResult,
} from '../agent/agentClient';
import { AgentCoachPanel } from '../components/AgentCoachPanel';
import { useGameVault } from '../context/GameVaultContext';
import { buildCoachInsights } from '../engine/weaknessAnalyzer';
import {
  AGENT_PROVIDER_PRESETS,
  loadAgentConfig,
  saveAgentConfig,
} from '../storage/agentSettings';
import type { AgentConfig, AgentProviderId } from '../types/chess';

const PROVIDER_ORDER: AgentProviderId[] = [
  'builtin',
  'ollama',
  'gemini',
  'openai_compatible',
];

export const AgentPage: React.FC = () => {
  const { userHandle, savedGames } = useGameVault();
  const [config, setConfig] = useState<AgentConfig>(() => loadAgentConfig());
  const [showKey, setShowKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<AgentConnectionResult | null>(
    null,
  );
  const [detectedModels, setDetectedModels] = useState<string[]>([]);
  const [showExternalProviders, setShowExternalProviders] = useState<boolean>(
    () => config.provider !== 'builtin',
  );

  useEffect(() => {
    document.title = 'Study Plan & Coach Settings — KnightLens';
  }, []);

  const insights = useMemo(() => buildCoachInsights(savedGames), [savedGames]);
  const activePreset = AGENT_PROVIDER_PRESETS[config.provider];

  const handleSelectProvider = (provider: AgentProviderId) => {
    const preset = AGENT_PROVIDER_PRESETS[provider];
    const next: AgentConfig = {
      ...config,
      provider,
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
    };
    setConfig(next);
    setTestResult(null);
    setDetectedModels([]);
    saveAgentConfig(next);
  };

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    saveAgentConfig(config);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleTest = async () => {
    saveAgentConfig(config);
    setIsTesting(true);
    setTestResult(null);
    const res = await testAgentConnection(config);
    setTestResult(res);
    if (res.models && res.models.length > 0) {
      setDetectedModels(res.models);
    }
    setIsTesting(false);
  };

  return (
    <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Open Editorial Header */}
      <header className="border-b border-[#ede6d6]/[0.09] pb-5 space-y-2">
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
          COACHING &amp; TRAINING
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6]">
          Study Plan &amp; Coach Settings
        </h1>
        <p className="text-sm text-[#a89f91] max-w-2xl">
          Connected to{' '}
          <span className="font-mono text-[#ede6d6]">{insights.totalGames}</span>{' '}
          saved games (
          <span className="font-mono text-[#ede6d6]">
            {insights.reviewedGames}
          </span>{' '}
          reviewed) · Private and offline on your device.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-8 items-start">
        {/* Left: Personal Study Plan */}
        <section className="space-y-3 lg:order-1">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 pb-1">
            <h2 className="font-serif text-xl font-medium text-[#ede6d6]">
              Personal Study Plan
            </h2>
            <span className="text-xs text-[#756c60]">
              Ask for a 7-day routine, opening leaks, or priorities
            </span>
          </div>

          <AgentCoachPanel
            context={{
              mode: 'insights',
              insights,
              userHandle,
            }}
            contextKey={`agent-studio:${config.provider}:${config.model}:${insights.totalGames}:${insights.reviewedGames}`}
            hideSettingsLink
          />
        </section>

        {/* Right: Quiet Collapsible External AI Connection */}
        <section className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 sm:p-5 space-y-4 lg:order-2">
          <button
            type="button"
            aria-expanded={showExternalProviders}
            onClick={() => setShowExternalProviders((prev) => !prev)}
            className="w-full min-h-[44px] flex items-start justify-between gap-3 text-left cursor-pointer"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[#ede6d6]">
                  Connect an External AI (Optional)
                </h2>
                <span className="px-2 py-0.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.1] font-mono text-[10px] text-[#c9964a]">
                  {config.provider === 'builtin'
                    ? 'Built-in Coach'
                    : activePreset.name}
                </span>
              </div>
              <p className="text-xs text-[#a89f91] leading-relaxed">
                Everything works offline by default. Expand only if you prefer
                Ollama, Google Gemini, or an API endpoint.
              </p>
            </div>
            {showExternalProviders ? (
              <ChevronUp className="w-4 h-4 text-[#a89f91] shrink-0 mt-0.5" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#a89f91] shrink-0 mt-0.5" />
            )}
          </button>

          {showExternalProviders && (
            <div className="space-y-4 pt-3 border-t border-[#ede6d6]/[0.08]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PROVIDER_ORDER.map((id) => {
                  const p = AGENT_PROVIDER_PRESETS[id];
                  const active = config.provider === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectProvider(id)}
                      className={`p-3 rounded-[4px] border text-left transition cursor-pointer ${
                        active
                          ? 'bg-[#25201b] border-[#c9964a]'
                          : 'bg-[#12100e] border-[#ede6d6]/[0.09] hover:border-[#ede6d6]/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#ede6d6]">
                          {p.name}
                        </span>
                        {id === 'builtin' && (
                          <span className="font-mono text-[9px] uppercase text-[#c9964a]">
                            Offline
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#a89f91] mt-1 leading-snug">
                        {p.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleSave} className="space-y-3 pt-1">
                {activePreset.requiresBaseUrl && (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
                      Endpoint Base URL
                    </label>
                    <input
                      type="url"
                      value={config.baseUrl}
                      onChange={(e) =>
                        setConfig({ ...config, baseUrl: e.target.value })
                      }
                      placeholder={activePreset.defaultBaseUrl}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-xs text-[#ede6d6] focus:outline-none focus:border-[#c9964a]"
                    />
                  </div>
                )}

                {config.provider !== 'builtin' && (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
                      Model Name
                    </label>
                    <input
                      type="text"
                      value={config.model}
                      onChange={(e) =>
                        setConfig({ ...config, model: e.target.value })
                      }
                      placeholder={activePreset.defaultModel}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-xs text-[#ede6d6] focus:outline-none focus:border-[#c9964a]"
                    />

                    <div className="flex flex-wrap gap-2 sm:gap-1.5 mt-2 sm:mt-1.5">
                      {(detectedModels.length > 0
                        ? detectedModels
                        : activePreset.modelExamples
                      )
                        .slice(0, 6)
                        .map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setConfig({ ...config, model: m })}
                            className={`min-h-[38px] sm:min-h-0 px-3 py-2 sm:px-2 sm:py-0.5 rounded-[3px] font-mono text-xs sm:text-[10px] cursor-pointer border ${
                              config.model === m
                                ? 'bg-[#c9964a]/20 border-[#c9964a]/50 text-[#ede6d6]'
                                : 'bg-[#12100e] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {activePreset.requiresApiKey && (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="w-3 h-3" />
                        API Key (optional if set via env)
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={config.apiKey}
                        onChange={(e) =>
                          setConfig({ ...config, apiKey: e.target.value })
                        }
                        placeholder={
                          config.provider === 'gemini'
                            ? 'AIza... or GEMINI_API_KEY in env'
                            : 'sk-... or OPENAI_API_KEY in env'
                        }
                        className="w-full min-h-[44px] sm:min-h-0 pl-3 pr-12 sm:pr-9 py-2.5 sm:py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-xs text-[#ede6d6] focus:outline-none focus:border-[#c9964a]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((s) => !s)}
                        title={showKey ? 'Hide API key' : 'Show API key'}
                        aria-label={showKey ? 'Hide API key' : 'Show API key'}
                        className="absolute right-0 top-0 bottom-0 w-11 sm:w-9 flex items-center justify-center text-[#756c60] hover:text-[#ede6d6] cursor-pointer"
                      >
                        {showKey ? (
                          <EyeOff className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        ) : (
                          <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
                    Coaching Style
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'concise', label: 'Concise' },
                        { id: 'socratic', label: 'Socratic' },
                        { id: 'detailed', label: 'Detailed' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const next = { ...config, coachStyle: st.id };
                          setConfig(next);
                          saveAgentConfig(next);
                        }}
                        className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 rounded-[4px] text-xs font-medium cursor-pointer border transition ${
                          config.coachStyle === st.id
                            ? 'bg-[#c9964a] border-[#c9964a] text-[#14110e]'
                            : 'bg-[#12100e] border-[#ede6d6]/[0.09] text-[#a89f91] hover:bg-[#1c1815] hover:text-[#ede6d6]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer transition"
                  >
                    {savedToast ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Saved
                      </>
                    ) : (
                      <span>Save Settings</span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={handleTest}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-55 border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] cursor-pointer transition"
                  >
                    {isTesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a]" />
                    ) : (
                      <Cpu className="w-3.5 h-3.5 text-[#c9964a]" />
                    )}
                    Test Connection
                  </button>
                </div>
              </form>

              {testResult && (
                <div
                  className={`flex items-start gap-2 p-3 rounded-[4px] border text-xs ${
                    testResult.ok
                      ? 'bg-[#7fa36b]/15 border-[#7fa36b]/35 text-[#c5d9b8]'
                      : 'bg-[#c85a4a]/15 border-[#c85a4a]/35 text-[#e79d92]'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#7fa36b]" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#c85a4a]" />
                  )}
                  <div className="font-medium">
                    {testResult.message}
                    {typeof testResult.latencyMs === 'number'
                      ? ` (${testResult.latencyMs} ms)`
                      : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
