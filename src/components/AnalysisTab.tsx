import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Cpu, Eye, RefreshCw } from 'lucide-react';
import type {
  AnalyzedMove,
  EngineLine,
  GameMeta,
  ParsedPly,
  SkillLevel,
} from '../types/chess';
import { evalToDisplay } from '../engine/classifier';
import { ClassificationBadge } from './ClassificationBadge';

interface AnalysisTabProps {
  meta: GameMeta;
  plies: ParsedPly[];
  analyzedMoves: AnalyzedMove[];
  currentPly: number;
  skillLevel: SkillLevel;
  liveLines: EngineLine[];
  isLiveSearching: boolean;
  engineDepth: number;
  onChangeDepth: (depth: number) => void;
  onReanalyze: () => void;
  isAnalyzing: boolean;
  showBestMove: boolean;
  onToggleBestMove: () => void;
  onSelectPly: (ply: number) => void;
  onPreviewUciMove: (uci: string | null) => void;
  onPlayEngineLine: (pvUci: string[], uptoIndex: number) => void;
}

export const AnalysisTab: React.FC<AnalysisTabProps> = ({
  meta,
  plies,
  analyzedMoves,
  currentPly,
  skillLevel,
  liveLines,
  isLiveSearching,
  engineDepth,
  onChangeDepth,
  onReanalyze,
  isAnalyzing,
  showBestMove,
  onToggleBestMove,
  onSelectPly,
  onPreviewUciMove,
  onPlayEngineLine,
}) => {
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const [showEngineOptions, setShowEngineOptions] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
    activeMoveRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [currentPly]);

  const rows: {
    moveNumber: number;
    white?: AnalyzedMove | ParsedPly;
    black?: AnalyzedMove | ParsedPly;
  }[] = [];

  for (let i = 0; i < plies.length; i += 2) {
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: analyzedMoves[i] ?? plies[i],
      black: analyzedMoves[i + 1] ?? plies[i + 1],
    });
  }

  const activeOpening =
    analyzedMoves
      .slice(0, currentPly > 0 ? currentPly : analyzedMoves.length)
      .reverse()
      .find((m) => m.openingName)?.openingName ?? meta.opening;

  const activeEco =
    analyzedMoves
      .slice(0, currentPly > 0 ? currentPly : analyzedMoves.length)
      .reverse()
      .find((m) => m.eco)?.eco ?? meta.eco;

  const topDepth = liveLines[0]?.depth ?? 0;

  return (
    <div className="space-y-3">
      <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#c9964a]" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#ede6d6]">
              Top Lines
            </span>
            {skillLevel !== 'beginner' && (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#1c1815] font-mono text-[10px] text-[#a89f91] tabular-nums">
                {isLiveSearching && topDepth === 0
                  ? 'Searching...'
                  : `Depth ${topDepth}`}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleBestMove}
            className={`inline-flex items-center gap-1 min-h-[40px] lg:min-h-0 px-3 lg:px-2 py-2 lg:py-1 rounded-[4px] text-xs lg:text-[11px] font-medium border cursor-pointer transition ${
              showBestMove
                ? 'bg-[#7fa36b]/20 border-[#7fa36b]/45 text-[#c5d9b8]'
                : 'bg-[#1c1815] border-[#ede6d6]/[0.1] text-[#a89f91] hover:text-[#ede6d6]'
            }`}
          >
            <Eye className="w-3 h-3" />
            Arrow
          </button>
        </div>

        <div className="space-y-1.5">
          {liveLines.length === 0 ? (
            <div className="text-xs text-[#756c60] py-2">
              Checking best moves...
            </div>
          ) : (
            liveLines.map((line) => {
              const evalStr = evalToDisplay(line.score);
              const isWhiteBest =
                line.score.terminalWinner === 'w' ||
                (line.score.mate != null && line.score.mate > 0) ||
                (line.score.cp ?? 0) >= 20;

              return (
                <div
                  key={line.multipv}
                  onMouseEnter={() =>
                    onPreviewUciMove(line.pvUci[0] ?? null)
                  }
                  onMouseLeave={() => onPreviewUciMove(null)}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-[4px] bg-[#12100e] hover:bg-[#1c1815] border border-[#ede6d6]/[0.06] transition"
                >
                  <span
                    className={`px-1.5 py-0.5 rounded-[3px] font-mono text-[11px] font-medium tabular-nums min-w-[44px] text-center shrink-0 ${
                      isWhiteBest
                        ? 'bg-[#ede6d6] text-[#14110e]'
                        : 'bg-[#25201b] text-[#ede6d6]'
                    }`}
                  >
                    {evalStr}
                  </span>

                  <div className="flex items-center gap-1 overflow-x-auto font-mono text-xs text-[#a89f91] whitespace-nowrap">
                    {line.pvSan.length === 0 ? (
                      <span className="text-[#756c60]">Game over</span>
                    ) : (
                      line.pvSan.slice(0, 7).map((san, idx) => (
                        <button
                          key={`${line.multipv}-${idx}`}
                          type="button"
                          onClick={() => onPlayEngineLine(line.pvUci, idx)}
                          className="min-h-[36px] lg:min-h-0 px-2 lg:px-1 py-1.5 lg:py-0.5 rounded-[3px] hover:bg-[#c9964a]/20 hover:text-[#ede6d6] cursor-pointer transition"
                        >
                          {san}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.09] text-xs">
        <BookOpen className="w-4 h-4 text-[#c9964a] shrink-0" />
        <span className="font-medium text-[#ede6d6] truncate">
          {activeEco ? `${activeEco} · ` : ''}
          {activeOpening}
        </span>
      </div>

      <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] overflow-hidden">
        <div className="px-3 py-2 border-b border-[#ede6d6]/[0.07] flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
          <span>Move List</span>
          <span className="tabular-nums">{Math.ceil(plies.length / 2)} moves</span>
        </div>

        <div className="lg:max-h-[300px] lg:overflow-y-auto divide-y divide-[#ede6d6]/[0.05]">
          {rows.map((row) => (
            <div
              key={row.moveNumber}
              className="grid grid-cols-[40px_1fr_1fr] items-center text-xs"
            >
              <div className="px-2.5 py-1.5 text-[#756c60] font-mono tabular-nums bg-[#12100e] h-full flex items-center justify-center">
                {row.moveNumber}.
              </div>

              {[row.white, row.black].map((m, idx) => {
                if (!m) {
                  return <div key={`empty-${idx}`} className="px-2 py-1.5" />;
                }
                const analyzed =
                  'classification' in m ? (m as AnalyzedMove) : null;
                const isActive = m.ply === currentPly;

                return (
                  <button
                    key={m.ply}
                    ref={isActive ? activeMoveRef : undefined}
                    type="button"
                    onClick={() => onSelectPly(m.ply)}
                    className={`flex items-center justify-between gap-1 min-h-[40px] lg:min-h-0 px-2.5 py-2 lg:py-1.5 text-left transition cursor-pointer ${
                      isActive
                        ? 'bg-[#c9964a]/20 text-[#ede6d6] font-semibold'
                        : 'hover:bg-[#1c1815] text-[#a89f91] font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {analyzed && (
                        <ClassificationBadge
                          classification={analyzed.classification}
                          size="xs"
                        />
                      )}
                      <span className="font-mono truncate">{m.san}</span>
                    </span>
                    {analyzed && (
                      <span className="font-mono text-[10px] text-[#756c60] tabular-nums shrink-0">
                        {evalToDisplay(analyzed.evalAfter)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {skillLevel !== 'beginner' || showEngineOptions ? (
        <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#a89f91] mr-1">Accuracy:</span>
            {[
              { label: 'Fast', value: 10 },
              { label: 'Standard', value: 12 },
              { label: 'Deep', value: 15 },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeDepth(opt.value)}
                className={`min-h-[44px] lg:min-h-0 px-3 lg:px-2 py-2 lg:py-1 rounded-[4px] text-xs lg:text-[11px] font-medium cursor-pointer transition border ${
                  engineDepth === opt.value
                    ? 'bg-[#c9964a] border-[#c9964a] text-[#14110e]'
                    : 'bg-[#1c1815] border-[#ede6d6]/[0.09] text-[#a89f91] hover:bg-[#25201b] hover:text-[#ede6d6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onReanalyze}
            className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 px-3 lg:px-2.5 py-2 lg:py-1 rounded-[4px] text-xs font-medium bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-50 text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`}
            />
            Re-run Review
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowEngineOptions(true)}
          className="min-h-[44px] lg:min-h-0 text-xs lg:text-[11px] text-[#756c60] hover:text-[#a89f91] underline cursor-pointer px-1"
        >
          Engine depth &amp; re-run options
        </button>
      )}
    </div>
  );
};
