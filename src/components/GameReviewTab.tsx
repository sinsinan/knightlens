import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Flag, Loader2 } from 'lucide-react';
import type {
  AnalyzedMove,
  GameMeta,
  GameReviewSummary,
  MoveClassification,
  PieceColor,
  SkillLevel,
} from '../types/chess';
import type { ReviewProgress } from '../engine/analyzer';
import {
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
  ClassificationBadge,
} from './ClassificationBadge';
import { CoachCard, type RetryState } from './CoachCard';
import { EvalGraph } from './EvalGraph';

interface GameReviewTabProps {
  meta: GameMeta;
  moves: AnalyzedMove[];
  summary: GameReviewSummary | null;
  currentPly: number;
  userColor: PieceColor | null;
  skillLevel: SkillLevel;
  threatSummary?: string | null;
  isAnalyzing: boolean;
  progress: ReviewProgress | null;
  analysisError: string | null;
  showBestMove: boolean;
  bestLineStep: number | null;
  onPlayBestLineStep: (step: number | null) => void;
  onToggleBestMove: () => void;
  retryState: RetryState | null;
  onStartRetry: () => void;
  onShowRetryHint: () => void;
  onExitRetry: () => void;
  onSelectPly: (ply: number) => void;
  onNextKeyMoment: () => void;
  onJumpToClassification: (cls: MoveClassification) => void;
}

const BEGINNER_GROUPS: {
  label: string;
  badge: MoveClassification;
  keys: MoveClassification[];
  color: string;
}[] = [
  {
    label: 'Great & Sacrifices',
    badge: 'great',
    keys: ['brilliant', 'great'],
    color: '#6d8ea0',
  },
  {
    label: 'Solid & Best',
    badge: 'best',
    keys: ['best', 'excellent', 'good'],
    color: '#7fa36b',
  },
  {
    label: 'Opening Book',
    badge: 'book',
    keys: ['book'],
    color: '#9b87a8',
  },
  {
    label: 'Slips & Mistakes',
    badge: 'mistake',
    keys: ['inaccuracy', 'mistake'],
    color: '#d18a3b',
  },
  {
    label: 'Blunders & Missed Wins',
    badge: 'blunder',
    keys: ['miss', 'blunder'],
    color: '#c85a4a',
  },
];

export const GameReviewTab: React.FC<GameReviewTabProps> = ({
  meta,
  moves,
  summary,
  currentPly,
  userColor,
  skillLevel,
  threatSummary,
  isAnalyzing,
  progress,
  analysisError,
  showBestMove,
  bestLineStep,
  onPlayBestLineStep,
  onToggleBestMove,
  retryState,
  onStartRetry,
  onShowRetryHint,
  onExitRetry,
  onSelectPly,
  onNextKeyMoment,
  onJumpToClassification,
}) => {
  const [showDetailedCounts, setShowDetailedCounts] = useState(false);

  const currentMove =
    currentPly > 0 ? moves[currentPly - 1] ?? null : null;

  const pct =
    progress && progress.totalPlies > 0
      ? Math.round((progress.completedPlies / progress.totalPlies) * 100)
      : 0;

  const keyMoments = moves.filter((m) => m.isKeyMoment);
  const useGrouped = skillLevel === 'beginner' && !showDetailedCounts;

  return (
    <div className="space-y-3">
      {isAnalyzing && (
        <div className="bg-[#161311] rounded-md border border-[#c9964a]/35 p-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#c9964a]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Reviewing your game...
            </span>
            <span className="font-mono text-[#a89f91] tabular-nums">
              {progress?.completedPlies ?? 0} / {progress?.totalPlies ?? 0} moves ({pct}%)
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#25201b] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#c9964a] transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {analysisError && (
        <div className="bg-[#c85a4a]/15 border border-[#c85a4a]/35 text-[#ede6d6] rounded-md p-3 text-xs">
          {analysisError}
        </div>
      )}

      <CoachCard
        move={currentMove}
        meta={meta}
        userColor={userColor}
        skillLevel={skillLevel}
        threatSummary={threatSummary}
        isAnalyzing={isAnalyzing}
        showBestMove={showBestMove}
        bestLineStep={bestLineStep}
        onPlayBestLineStep={onPlayBestLineStep}
        onToggleBestMove={onToggleBestMove}
        retryState={retryState}
        onStartRetry={onStartRetry}
        onShowRetryHint={onShowRetryHint}
        onExitRetry={onExitRetry}
        onNextKeyMoment={onNextKeyMoment}
        hasKeyMoments={keyMoments.length > 0}
      />

      <EvalGraph
        moves={moves}
        currentPly={currentPly}
        onSelectPly={onSelectPly}
      />

      {summary && (
        <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-3.5 space-y-3">
          <div className="grid grid-cols-3 items-center text-center gap-2">
            <div>
              <div className="text-xs text-[#a89f91] truncate">
                {meta.white}
                {userColor === 'w' ? ' (You)' : ''}
              </div>
              <div className="mt-1 inline-flex items-center justify-center px-3 py-1 rounded-[4px] bg-[#ede6d6] text-[#14110e] font-mono font-semibold text-base tabular-nums">
                {summary.white.accuracy.toFixed(1)}%
              </div>
            </div>

            <div className="font-mono text-[11px] uppercase tracking-wider text-[#756c60]">
              Accuracy
            </div>

            <div>
              <div className="text-xs text-[#a89f91] truncate">
                {meta.black}
                {userColor === 'b' ? ' (You)' : ''}
              </div>
              <div className="mt-1 inline-flex items-center justify-center px-3 py-1 rounded-[4px] bg-[#1c1815] text-[#ede6d6] border border-[#ede6d6]/15 font-mono font-semibold text-base tabular-nums">
                {summary.black.accuracy.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 items-center text-center gap-2 pt-2.5 border-t border-[#ede6d6]/[0.07]">
            <div className="font-mono font-medium text-sm text-[#ede6d6] tabular-nums">
              {summary.white.estimatedElo}
            </div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
              {skillLevel === 'beginner' ? 'Played Like' : 'Performance Est.'}
            </div>
            <div className="font-mono font-medium text-sm text-[#ede6d6] tabular-nums">
              {summary.black.estimatedElo}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#ede6d6]/[0.07] text-center">
            {[
              {
                label: 'Opening',
                w: summary.white.openingAcc,
                b: summary.black.openingAcc,
              },
              {
                label: 'Middlegame',
                w: summary.white.middlegameAcc,
                b: summary.black.middlegameAcc,
              },
              {
                label: 'Endgame',
                w: summary.white.endgameAcc,
                b: summary.black.endgameAcc,
              },
            ].map((phase) => (
              <div
                key={phase.label}
                className="bg-[#1c1815] rounded-[4px] py-1.5 px-2 border border-[#ede6d6]/[0.06]"
              >
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                  {phase.label}
                </div>
                <div className="font-mono text-xs font-medium text-[#ede6d6] mt-0.5 tabular-nums">
                  {phase.w != null ? `${phase.w.toFixed(0)}%` : '—'}
                  <span className="text-[#756c60] mx-1">/</span>
                  {phase.b != null ? `${phase.b.toFixed(0)}%` : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary && (
        <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-[#ede6d6]/[0.07] flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
              Move Summary
            </span>
            <span className="text-[11px] text-[#756c60]">
              Tap a row to inspect
            </span>
          </div>

          {useGrouped ? (
            <div className="divide-y divide-[#ede6d6]/[0.05]">
              {BEGINNER_GROUPS.map((grp) => {
                const wCount = grp.keys.reduce(
                  (acc, k) => acc + summary.white.counts[k],
                  0,
                );
                const bCount = grp.keys.reduce(
                  (acc, k) => acc + summary.black.counts[k],
                  0,
                );
                const firstHit = grp.keys.find(
                  (k) =>
                    summary.white.counts[k] > 0 || summary.black.counts[k] > 0,
                );
                const hasAny = wCount > 0 || bCount > 0;

                return (
                  <button
                    key={grp.label}
                    type="button"
                    disabled={!hasAny}
                    onClick={() => firstHit && onJumpToClassification(firstHit)}
                    className={`w-full grid grid-cols-[1fr_auto_1fr] items-center min-h-[44px] lg:min-h-0 px-3.5 py-2.5 lg:py-2 text-xs transition ${
                      hasAny
                        ? 'hover:bg-[#1c1815] cursor-pointer'
                        : 'opacity-45 cursor-default'
                    }`}
                  >
                    <span
                      className="text-left font-mono font-medium tabular-nums pl-2"
                      style={{ color: wCount > 0 ? grp.color : '#756c60' }}
                    >
                      {wCount}
                    </span>

                    <span className="inline-flex items-center gap-2 sm:min-w-[160px] justify-center text-[#ede6d6] font-medium">
                      <ClassificationBadge classification={grp.badge} size="xs" />
                      <span>{grp.label}</span>
                    </span>

                    <span
                      className="text-right font-mono font-medium tabular-nums pr-2"
                      style={{ color: bCount > 0 ? grp.color : '#756c60' }}
                    >
                      {bCount}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-[#ede6d6]/[0.05]">
              {CLASSIFICATION_ORDER.map((cls) => {
                const wCount = summary.white.counts[cls];
                const bCount = summary.black.counts[cls];
                const info = CLASSIFICATION_META[cls];
                const hasAny = wCount > 0 || bCount > 0;

                return (
                  <button
                    key={cls}
                    type="button"
                    disabled={!hasAny}
                    onClick={() => onJumpToClassification(cls)}
                    className={`w-full grid grid-cols-[1fr_auto_1fr] items-center min-h-[44px] lg:min-h-0 px-3.5 py-2 lg:py-1.5 text-xs transition ${
                      hasAny
                        ? 'hover:bg-[#1c1815] cursor-pointer'
                        : 'opacity-45 cursor-default'
                    }`}
                  >
                    <span
                      className="text-left font-mono font-medium tabular-nums pl-2"
                      style={{ color: wCount > 0 ? info.color : '#756c60' }}
                    >
                      {wCount}
                    </span>

                    <span className="inline-flex items-center gap-2 min-w-[120px] justify-center text-[#ede6d6] font-medium">
                      <ClassificationBadge classification={cls} size="xs" />
                      <span>{info.label}</span>
                    </span>

                    <span
                      className="text-right font-mono font-medium tabular-nums pr-2"
                      style={{ color: bCount > 0 ? info.color : '#756c60' }}
                    >
                      {bCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {skillLevel === 'beginner' && (
            <button
              type="button"
              onClick={() => setShowDetailedCounts((v) => !v)}
              className="w-full min-h-[44px] lg:min-h-0 py-2.5 lg:py-1.5 border-t border-[#ede6d6]/[0.07] bg-[#1a1613] hover:bg-[#25201b] text-xs lg:text-[11px] font-medium text-[#a89f91] hover:text-[#ede6d6] flex items-center justify-center gap-1 cursor-pointer transition"
            >
              {showDetailedCounts ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show fewer categories
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Show all 10 categories
                </>
              )}
            </button>
          )}
        </div>
      )}

      {keyMoments.length > 0 && (
        <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#a89f91] mb-2">
            <Flag className="w-3.5 h-3.5 text-[#c9964a]" />
            Turning Points ({keyMoments.length})
          </div>
          <div className="flex flex-wrap gap-2 lg:gap-1.5">
            {keyMoments.map((m) => {
              const active = m.ply === currentPly;
              return (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => onSelectPly(m.ply)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-0 px-2.5 lg:px-2 py-2 lg:py-1 rounded-[4px] font-mono text-xs font-medium transition cursor-pointer border ${
                    active
                      ? 'bg-[#c9964a]/20 border-[#c9964a] text-[#ede6d6]'
                      : 'bg-[#1c1815] hover:bg-[#25201b] border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6]'
                  }`}
                >
                  <ClassificationBadge
                    classification={m.classification}
                    size="xs"
                  />
                  <span className="tabular-nums">
                    {m.moveNumber}
                    {m.color === 'w' ? '.' : '...'} {m.san}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
