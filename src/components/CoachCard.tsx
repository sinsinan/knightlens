import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  AnalyzedMove,
  GameMeta,
  PieceColor,
  SkillLevel,
} from '../types/chess';
import { evalToDisplay } from '../engine/classifier';
import {
  describeEvalPlainEnglish,
  describeMovePlainEnglish,
} from '../engine/chessHelpers';
import { CLASSIFICATION_META, ClassificationBadge } from './ClassificationBadge';
import { BrandMark } from './BrandMark';

export interface RetryState {
  active: boolean;
  ply: number;
  status: 'prompt' | 'wrong' | 'solved';
  triedSan?: string;
  hintShown: boolean;
}

interface CoachCardProps {
  move: AnalyzedMove | null;
  meta: GameMeta;
  userColor: PieceColor | null;
  skillLevel: SkillLevel;
  threatSummary?: string | null;
  isAnalyzing: boolean;
  showBestMove: boolean;
  bestLineStep: number | null;
  onPlayBestLineStep: (step: number | null) => void;
  onToggleBestMove: () => void;
  retryState: RetryState | null;
  onStartRetry: () => void;
  onShowRetryHint: () => void;
  onExitRetry: () => void;
  onNextKeyMoment: () => void;
  hasKeyMoments: boolean;
}

function formatLineMoveLabel(
  startMoveNumber: number,
  startColor: PieceColor,
  idx: number,
  san: string,
): string {
  const startHalfMoves =
    (startMoveNumber - 1) * 2 + (startColor === 'b' ? 1 : 0);
  const currentHalf = startHalfMoves + idx;
  const moveNum = Math.floor(currentHalf / 2) + 1;
  const isWhite = currentHalf % 2 === 0;
  if (isWhite) return `${moveNum}. ${san}`;
  if (idx === 0) return `${moveNum}... ${san}`;
  return san;
}

export const CoachCard: React.FC<CoachCardProps> = ({
  move,
  meta,
  userColor,
  skillLevel,
  threatSummary,
  isAnalyzing,
  showBestMove,
  bestLineStep,
  onPlayBestLineStep,
  onToggleBestMove,
  retryState,
  onStartRetry,
  onShowRetryHint,
  onExitRetry,
  onNextKeyMoment,
  hasKeyMoments,
}) => {
  const isBeginner = skillLevel === 'beginner';

  const isErrorMove =
    move != null &&
    (move.classification === 'inaccuracy' ||
      move.classification === 'mistake' ||
      move.classification === 'miss' ||
      move.classification === 'blunder');

  const canRetry = Boolean(
    move &&
      isErrorMove &&
      move.bestMoveUci &&
      (!userColor || move.color === userColor),
  );

  const badgeMeta = move ? CLASSIFICATION_META[move.classification] : null;
  const evalText = move ? evalToDisplay(move.evalAfter) : '+0.2';
  const humanEval = move
    ? describeEvalPlainEnglish(move.evalAfter, userColor)
    : null;
  const plainMoveText = move
    ? describeMovePlainEnglish(move.fenBefore, move.uci)
    : '';
  const bestMovePlainText =
    move && isErrorMove && move.bestMoveUci
      ? describeMovePlainEnglish(move.fenBefore, move.bestMoveUci)
      : '';

  const bestLineSlice = move ? move.bestLineSan.slice(0, 6) : [];
  const showInteractiveBestLine =
    move != null &&
    bestLineSlice.length > 0 &&
    move.classification !== 'book' &&
    !move.isCheckmate &&
    (showBestMove || isErrorMove || bestLineStep !== null);

  return (
    <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4">
      <div className="flex items-start gap-3">
        {move && !retryState?.active ? (
          <ClassificationBadge
            classification={move.classification}
            size="lg"
            className="mt-0.5"
          />
        ) : (
          <BrandMark compact />
        )}

        <div className="flex-1 min-w-0">
          {retryState?.active ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#d18a3b]">
                  Try Better Move
                </span>
                <button
                  type="button"
                  onClick={onExitRetry}
                  className="min-h-[44px] lg:min-h-0 px-2 lg:px-0 text-xs text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              {retryState.status === 'prompt' && (
                <p className="text-sm text-[#ede6d6] mt-1">
                  Instead of{' '}
                  <span className="font-mono font-semibold text-[#ede6d6]">{move?.san}</span>,
                  find a stronger move right on the board.
                </p>
              )}
              {retryState.status === 'wrong' && (
                <div className="flex items-start gap-1.5 mt-1 text-sm text-[#e07b6c]">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <span className="font-mono font-semibold">
                      {retryState.triedSan}
                    </span>{' '}
                    still runs into trouble. Try another move.
                  </span>
                </div>
              )}
              {retryState.status === 'solved' && (
                <div className="flex items-start gap-1.5 mt-1 text-sm text-[#7fa36b]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Nice find!{' '}
                    <span className="font-mono font-semibold">{move?.bestMoveSan}</span>
                    {bestMovePlainText ? ` (${bestMovePlainText})` : ''} was much
                    stronger.
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2 mt-2.5">
                {retryState.status !== 'solved' && !retryState.hintShown && (
                  <button
                    type="button"
                    onClick={onShowRetryHint}
                    className="min-h-[44px] lg:min-h-0 px-3.5 lg:px-2.5 py-2 lg:py-1 rounded-[4px] text-xs font-medium bg-[#1c1815] hover:bg-[#25201b] text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
                  >
                    Show Hint
                  </button>
                )}
                {retryState.status === 'solved' && (
                  <button
                    type="button"
                    onClick={onExitRetry}
                    className="min-h-[44px] lg:min-h-0 px-3.5 lg:px-3 py-2 lg:py-1 rounded-[4px] text-xs font-semibold bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] cursor-pointer"
                  >
                    Back to Review
                  </button>
                )}
              </div>
            </div>
          ) : move ? (
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-[#ede6d6] truncate">
                    {move.coachTitle}
                  </h3>
                  {isBeginner && plainMoveText && (
                    <p className="text-[11px] font-medium text-[#a89f91] mt-0.5">
                      {plainMoveText}
                    </p>
                  )}
                </div>

                <span
                  className="px-2 py-0.5 rounded-[3px] font-mono text-[11px] font-medium tabular-nums shrink-0 border border-[#ede6d6]/[0.1]"
                  style={{
                    backgroundColor: '#1c1815',
                    color: badgeMeta?.color ?? '#ede6d6',
                  }}
                >
                  {isBeginner && humanEval ? humanEval.headline : evalText}
                </span>
              </div>

              <p className="text-[13px] leading-relaxed text-[#a89f91] mt-1.5">
                {move.coachComment}
              </p>

              {isBeginner && threatSummary && (
                <div className="mt-2.5 flex items-start gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#c85a4a]/12 border border-[#c85a4a]/30 text-[11px] font-medium text-[#e79d92]">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#c85a4a]" />
                  <span>{threatSummary}</span>
                </div>
              )}

              {showInteractiveBestLine && (
                <div className="mt-2.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.09] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#7fa36b] min-w-0">
                      Better Line · Tap any move
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={bestLineStep === null}
                        onClick={() => onPlayBestLineStep(null)}
                        title="Reset better line"
                        aria-label="Reset better line"
                        className="w-10 h-10 sm:w-auto lg:h-6 sm:px-2.5 lg:px-2 inline-flex items-center justify-center gap-1 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 disabled:hover:bg-[#1c1815] disabled:cursor-default text-xs lg:text-[10px] font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5 lg:w-3 lg:h-3 shrink-0" />
                        <span className="hidden sm:inline">Reset</span>
                      </button>
                      <button
                        type="button"
                        disabled={bestLineStep === null}
                        onClick={() =>
                          onPlayBestLineStep(
                            bestLineStep !== null && bestLineStep > 0
                              ? bestLineStep - 1
                              : null,
                          )
                        }
                        title="Step back"
                        aria-label="Step back in better line"
                        className="w-10 h-10 lg:w-6 lg:h-6 inline-flex items-center justify-center rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 disabled:hover:bg-[#1c1815] disabled:cursor-default text-[#ede6d6] cursor-pointer transition"
                      >
                        <ChevronLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          bestLineStep !== null &&
                          bestLineStep >= bestLineSlice.length - 1
                        }
                        onClick={() =>
                          onPlayBestLineStep(
                            bestLineStep === null ? 0 : bestLineStep + 1,
                          )
                        }
                        title="Step forward"
                        aria-label="Step forward in better line"
                        className="w-10 h-10 lg:w-6 lg:h-6 inline-flex items-center justify-center rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-35 disabled:hover:bg-[#1c1815] disabled:cursor-default text-[#ede6d6] cursor-pointer transition"
                      >
                        <ChevronRight className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 lg:gap-1">
                    {bestLineSlice.map((san, idx) => {
                      const isActive = idx === bestLineStep;
                      const isPlayedEarlier =
                        bestLineStep !== null && idx < bestLineStep;
                      return (
                        <button
                          key={`${move.ply}-bl-${idx}`}
                          type="button"
                          onClick={() => onPlayBestLineStep(idx)}
                          className={`min-h-[38px] lg:min-h-0 px-2.5 lg:px-2 py-1.5 lg:py-1 rounded-[3px] font-mono text-xs font-medium transition cursor-pointer tabular-nums border ${
                            isActive
                              ? 'bg-[#7fa36b] border-[#7fa36b] text-[#12100e]'
                              : isPlayedEarlier
                                ? 'bg-[#7fa36b]/20 border-[#7fa36b]/40 text-[#c5d9b8]'
                                : 'bg-[#1c1815] hover:bg-[#25201b] border-[#ede6d6]/[0.09] text-[#ede6d6]'
                          }`}
                        >
                          {formatLineMoveLabel(
                            move.moveNumber,
                            move.color,
                            idx,
                            san,
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <h3 className="font-serif font-medium text-base text-[#ede6d6]">
                {meta.opening || 'Starting Position'}
              </h3>
              <p className="text-[13px] leading-relaxed text-[#a89f91] mt-1">
                {isAnalyzing
                  ? 'Reviewing every move of your game...'
                  : 'Step through the moves or tap Next Moment to jump to turning points.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {!retryState?.active && (
        <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-[#ede6d6]/[0.08]">
          {move &&
            move.bestMoveUci &&
            move.classification !== 'book' &&
            !move.isCheckmate && (
              <button
                type="button"
                onClick={onToggleBestMove}
                className={`inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] text-xs font-medium transition cursor-pointer border ${
                  bestLineStep !== null
                    ? 'bg-[#7fa36b]/20 text-[#c5d9b8] border-[#7fa36b]/45'
                    : 'bg-[#1c1815] hover:bg-[#25201b] text-[#ede6d6] border-[#ede6d6]/[0.1]'
                }`}
              >
                {bestLineStep !== null ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Back to Played Move
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Show Best Move
                  </>
                )}
              </button>
            )}

          {canRetry && (
            <button
              type="button"
              onClick={onStartRetry}
              className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-[4px] text-xs font-medium bg-[#d18a3b]/15 hover:bg-[#d18a3b]/25 text-[#e8b474] border border-[#d18a3b]/35 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Try Better Move
            </button>
          )}

          {hasKeyMoments && (
            <button
              type="button"
              onClick={onNextKeyMoment}
              className="ml-auto inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 px-3.5 lg:px-3 py-2 lg:py-1.5 rounded-[4px] text-xs font-semibold bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] transition cursor-pointer"
            >
              Next Moment
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
