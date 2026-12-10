import React from 'react';
import { Link } from 'react-router-dom';
import {
  GitFork,
  Lightbulb,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Swords,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import type { PieceColor } from '../types/chess';

export interface MachinePromptState {
  startFen: string;
  userMove: {
    from: string;
    to: string;
    uci?: string;
    san: string;
    fenAfter: string;
    color: PieceColor;
    moveNumber: number;
  };
  botSide: PieceColor;
  targetElo: number;
  opponentName: string;
  opponentElo: number | null;
}

export interface MachineHistoryMove {
  plyOffset: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  from: string;
  to: string;
  uci?: string;
  fenAfter: string;
}

export interface MachineSessionState {
  active: boolean;
  startFen: string;
  userSide: PieceColor;
  botSide: PieceColor;
  targetElo: number;
  opponentName: string;
  opponentElo: number | null;
  history: MachineHistoryMove[];
  isThinking: boolean;
  status: 'playing' | 'user_won' | 'machine_won' | 'draw';
  hintUci: string | null;
}

interface MachinePlayBannerProps {
  prompt: MachinePromptState | null;
  session: MachineSessionState | null;
  onAcceptPlay: () => void;
  onDismissPrompt: () => void;
  onUndo: () => void;
  onHint: () => void;
  onAdjustElo: (delta: number) => void;
  onRematch: () => void;
  onExit: () => void;
  forkNewTabUrl?: string | null;
}

export const MachinePlayBanner: React.FC<MachinePlayBannerProps> = ({
  prompt,
  session,
  onAcceptPlay,
  onDismissPrompt,
  onUndo,
  onHint,
  onAdjustElo,
  onRematch,
  onExit,
  forkNewTabUrl,
}) => {
  if (session?.active) {
    const canUndo =
      !session.isThinking &&
      session.history.some((m) => m.color === session.userSide);

    const statusBanner =
      session.status === 'user_won'
        ? {
            text: `Checkmate! You defeated Computer (${session.targetElo} Elo)!`,
            cls: 'bg-[#7fa36b]/20 border-[#7fa36b]/40 text-[#c5d9b8]',
          }
        : session.status === 'machine_won'
          ? {
              text: `Checkmate! Computer (${session.targetElo} Elo) won this line.`,
              cls: 'bg-[#c85a4a]/20 border-[#c85a4a]/40 text-[#e79d92]',
            }
          : session.status === 'draw'
            ? {
                text: 'Game drawn!',
                cls: 'bg-[#d18a3b]/15 border-[#d18a3b]/40 text-[#e8b474]',
              }
            : null;

    return (
      <div className="mb-3 bg-[#161311] rounded-md border border-[#c9964a]/40 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Swords className="w-4 h-4 text-[#c9964a] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#ede6d6]">
                  Playing vs Computer
                </span>
                {session.isThinking && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#c9964a]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Thinking...
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#a89f91] truncate">
                Matched to {session.opponentName}
                {session.opponentElo ? ` (${session.opponentElo})` : ''} + 50
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#12100e] rounded-[4px] border border-[#ede6d6]/[0.1] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onAdjustElo(-50)}
              disabled={session.targetElo <= 250}
              title="Lower machine Elo by 50"
              aria-label="Lower machine Elo by 50"
              className="w-10 h-10 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
            <span className="px-1.5 font-mono text-xs font-medium text-[#c9964a] tabular-nums">
              {session.targetElo} Elo
            </span>
            <button
              type="button"
              onClick={() => onAdjustElo(50)}
              disabled={session.targetElo >= 2800}
              title="Raise machine Elo by 50"
              aria-label="Raise machine Elo by 50"
              className="w-10 h-10 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[3px] hover:bg-[#25201b] disabled:opacity-35 text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
          </div>
        </div>

        {statusBanner && (
          <div
            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border text-xs font-medium ${statusBanner.cls}`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              {statusBanner.text}
            </span>
            <button
              type="button"
              onClick={onRematch}
              className="min-h-[40px] lg:min-h-0 px-3 lg:px-2.5 py-1.5 lg:py-1 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] text-xs lg:text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Rematch
            </button>
          </div>
        )}

        {session.history.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.07] font-mono text-xs whitespace-nowrap">
            {session.history.map((m, idx) => (
              <span
                key={`${m.plyOffset}-${idx}`}
                className={`px-1.5 py-0.5 rounded-[3px] tabular-nums ${
                  idx === session.history.length - 1
                    ? 'bg-[#c9964a]/20 text-[#ede6d6]'
                    : 'text-[#a89f91]'
                }`}
              >
                {m.color === 'w'
                  ? `${m.moveNumber}. `
                  : idx === 0
                    ? `${m.moveNumber}... `
                    : ''}
                {m.san}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>

            {session.status === 'playing' && !session.isThinking && (
              <button
                type="button"
                onClick={onHint}
                className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#c9964a] border border-[#ede6d6]/[0.1] cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Hint
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {forkNewTabUrl && (
              <Link
                to={forkNewTabUrl}
                title="Open this continuation in dedicated Practice"
                className="inline-flex items-center gap-1 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#c9964a] border border-[#c9964a]/35 transition"
              >
                <GitFork className="w-3.5 h-3.5" />
                Practice Tab
              </Link>
            )}
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] bg-[#25201b] hover:bg-[#322b24] text-xs font-semibold text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Back to Review
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!prompt) return null;

  return (
    <div className="mb-3 bg-[#161311] rounded-md border border-[#c9964a]/40 p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Swords className="w-4 h-4 text-[#c9964a] shrink-0 mt-0.5" />
          <div>
            <h4 className="text-xs font-semibold text-[#ede6d6]">
              Practice from here vs Computer?
            </h4>
            <p className="text-[11px] text-[#a89f91] mt-0.5 leading-snug">
              You played{' '}
              <span className="font-mono font-medium text-[#ede6d6]">
                {prompt.userMove.moveNumber}
                {prompt.userMove.color === 'w' ? '.' : '...'} {prompt.userMove.san}
              </span>
              . Play on against a computer opponent at{' '}
              <span className="font-mono font-medium text-[#c9964a]">
                {prompt.targetElo} rating
              </span>
              ?
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismissPrompt}
          title="Dismiss"
          aria-label="Dismiss prompt"
          className="w-10 h-10 lg:w-auto lg:h-auto lg:p-1 flex items-center justify-center rounded-[3px] text-[#756c60] hover:text-[#ede6d6] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onAcceptPlay}
          className="flex-1 min-h-[44px] lg:min-h-0 inline-flex items-center justify-center gap-1.5 py-2 lg:py-1.5 px-3 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e] cursor-pointer transition"
        >
          <Swords className="w-3.5 h-3.5" />
          Play vs Computer ({prompt.targetElo})
        </button>
        {forkNewTabUrl && (
          <Link
            to={forkNewTabUrl}
            title="Play this position in Practice"
            className="min-h-[44px] lg:min-h-0 inline-flex items-center justify-center gap-1 py-2 lg:py-1.5 px-3 lg:px-2.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#c9964a] border border-[#c9964a]/35 transition"
          >
            <GitFork className="w-3.5 h-3.5" />
            Practice Tab
          </Link>
        )}
        <button
          type="button"
          onClick={onDismissPrompt}
          className="min-h-[44px] lg:min-h-0 py-2 lg:py-1.5 px-3 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer transition"
        >
          Just Explore
        </button>
      </div>
    </div>
  );
};
