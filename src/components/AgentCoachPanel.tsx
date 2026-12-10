import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2,
  MessageCircle,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import { sendAgentMessage } from '../agent/agentClient';
import type { ChessAgentContext } from '../agent/chessContext';
import { loadAgentConfig } from '../storage/agentSettings';
import type { AgentChatMessage, AgentConfig } from '../types/chess';
import { RichCoachText } from './RichCoachText';

interface AgentCoachPanelProps {
  context: ChessAgentContext;
  contextKey: string;
  onSelectSuggestedMove?: (san: string) => void;
  compact?: boolean;
  hideSettingsLink?: boolean;
}

function getQuickPrompts(
  mode: ChessAgentContext['mode'],
  puzzleSolved?: boolean,
): string[] {
  if (mode === 'puzzle') {
    return puzzleSolved
      ? ['Why does this work?', 'What pattern won here?']
      : ['Give me a hint', 'What pattern is here?', 'Show the solution'];
  }
  if (mode === 'insights') {
    return [
      'Build a 7-day study plan',
      'What mistakes hurt me most?',
      'What should I practice first?',
    ];
  }
  if (mode === 'play') {
    return [
      'What is my opponent threatening?',
      'Suggest a simple plan',
      'Are any of my pieces unsafe?',
    ];
  }
  return [
    'Why is this good or bad?',
    'What should my plan be?',
    'What is the threat?',
  ];
}

export const AgentCoachPanel: React.FC<AgentCoachPanelProps> = ({
  context,
  contextKey,
  onSelectSuggestedMove,
  compact = false,
  hideSettingsLink = false,
}) => {
  const [config, setConfig] = useState<AgentConfig>(() => loadAgentConfig());
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setConfig(loadAgentConfig());
    const syncConfig = () => setConfig(loadAgentConfig());
    window.addEventListener('knightlens-agent-config', syncConfig);
    return () => {
      window.removeEventListener('knightlens-agent-config', syncConfig);
    };
  }, [contextKey]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (messages.length === 0 && !isSending) return;
    const container = messagesScrollRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [messages.length, isSending]);

  const quickPrompts = useMemo(
    () =>
      getQuickPrompts(
        context.mode,
        context.puzzleSolved ?? context.puzzle?.status === 'solved',
      ),
    [context.mode, context.puzzle?.status, context.puzzleSolved],
  );

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const latestConfig = loadAgentConfig();
    setConfig(latestConfig);
    setErrorMsg(null);
    setInput('');

    const userMsg: AgentChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsSending(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const reply = await sendAgentMessage(
        latestConfig,
        context,
        messages,
        trimmed,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setMessages((prev) => [...prev, reply]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not get a response.',
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsSending(false);
      }
    }
  };

  const showCustomModelTag = config.provider !== 'builtin';

  return (
    <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#1a1613] border-b border-[#ede6d6]/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="w-3.5 h-3.5 text-[#c9964a] shrink-0" />
          <span className="text-xs font-semibold text-[#ede6d6] truncate">
            Study Notes
          </span>
          {showCustomModelTag && (
            <Link
              to="/agent"
              className="px-1.5 py-0.5 rounded-[3px] bg-[#1c1815] border border-[#ede6d6]/[0.09] font-mono text-[10px] text-[#c9964a] truncate"
            >
              {config.model || config.provider}
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMsg(null);
              }}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="w-11 h-11 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[4px] text-[#756c60] hover:text-[#ede6d6] hover:bg-[#25201b] cursor-pointer"
            >
              <Trash2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </button>
          )}
          {!hideSettingsLink && (
            <Link
              to="/agent"
              title="Coach Settings"
              aria-label="Coach Settings"
              className="w-11 h-11 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[4px] text-[#a89f91] hover:text-[#ede6d6] hover:bg-[#25201b]"
            >
              <Settings className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="px-3.5 py-2.5 border-b border-[#ede6d6]/[0.07] flex flex-nowrap lg:flex-wrap overflow-x-auto no-scrollbar gap-2 lg:gap-1.5">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => handleAsk(q)}
            className="shrink-0 whitespace-nowrap min-h-[40px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-45 border border-[#ede6d6]/[0.09] text-xs lg:text-[11px] font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer transition"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div
        ref={messagesScrollRef}
        className={`p-3.5 space-y-2.5 overflow-y-auto ${
          compact
            ? 'max-h-[38dvh] lg:max-h-[210px] min-h-[100px]'
            : 'max-h-[50dvh] lg:max-h-[360px] min-h-[140px]'
        }`}
      >
        {messages.length === 0 ? (
          <div className="text-[13px] lg:text-xs text-[#a89f91] leading-relaxed">
            {context.mode === 'insights'
              ? 'Ask for a personalized study plan, which mistakes cost the most points, or what to practice first.'
              : 'Ask anything about this position — why a move works, what to watch out for, or a hint.'}
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-[4px] p-2.5 text-[13px] lg:text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#25201b] text-[#ede6d6] ml-6 border border-[#ede6d6]/[0.1]'
                  : 'bg-[#1c1815] text-[#ede6d6] mr-2 border border-[#ede6d6]/[0.08]'
              }`}
            >
              <RichCoachText content={m.content} />

              {m.suggestedMoves && m.suggestedMoves.length > 0 && (
                <div className="mt-2 pt-1.5 border-t border-[#ede6d6]/[0.08] flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-[#756c60] mr-1">
                    {onSelectSuggestedMove ? 'Try move:' : 'Moves:'}
                  </span>
                  {m.suggestedMoves.slice(0, 6).map((san) =>
                    onSelectSuggestedMove ? (
                      <button
                        key={san}
                        type="button"
                        onClick={() => onSelectSuggestedMove(san)}
                        className="min-h-[36px] lg:min-h-0 px-2.5 lg:px-1.5 py-1.5 lg:py-0.5 rounded-[3px] bg-[#c9964a]/15 hover:bg-[#c9964a]/25 border border-[#c9964a]/35 font-mono text-xs lg:text-[11px] font-medium text-[#ede6d6] cursor-pointer transition"
                      >
                        {san}
                      </button>
                    ) : (
                      <span
                        key={san}
                        className="px-1.5 py-0.5 rounded-[3px] bg-[#12100e] border border-[#ede6d6]/[0.09] font-mono text-[11px] text-[#a89f91]"
                      >
                        {san}
                      </span>
                    ),
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {isSending && (
          <div className="inline-flex items-center gap-1.5 text-xs text-[#c9964a]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Thinking...
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-[4px] bg-[#c85a4a]/15 border border-[#c85a4a]/35 text-xs text-[#ede6d6]">
            {errorMsg}{' '}
            <Link to="/agent" className="underline font-semibold text-[#c9964a]">
              Open Coach Settings
            </Link>
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(input);
        }}
        className="p-2.5 bg-[#1a1613] border-t border-[#ede6d6]/[0.08] flex items-center gap-1.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            context.mode === 'insights'
              ? 'Ask for a study plan, priorities, or patterns...'
              : 'Ask a question about this position...'
          }
          className="flex-1 min-w-0 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2.5 lg:py-1.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base lg:text-xs text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          className="w-11 h-11 lg:w-auto lg:h-auto lg:p-1.5 flex items-center justify-center rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-40 text-[#14110e] cursor-pointer transition shrink-0"
          title="Ask coach"
          aria-label="Ask coach"
        >
          <Send className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
        </button>
      </form>
    </div>
  );
};
