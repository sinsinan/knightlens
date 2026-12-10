import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Cpu,
  Lightbulb,
  Loader2,
  RefreshCw,
  Square,
  Target,
} from 'lucide-react';
import { useGameVault } from '../context/GameVaultContext';
import { buildCoachInsights } from '../engine/weaknessAnalyzer';
import type { CoachRecommendation } from '../types/chess';
import { buildGameReviewUrl } from '../utils/gameRoutes';

const SEVERITY_STYLES: Record<
  CoachRecommendation['severity'],
  { label: string; border: string; text: string }
> = {
  high: {
    label: 'High Priority',
    border: 'border-l-[#c85a4a]',
    text: 'text-[#c85a4a]',
  },
  medium: {
    label: 'Focus Area',
    border: 'border-l-[#d18a3b]',
    text: 'text-[#d18a3b]',
  },
  tip: {
    label: 'Study Note',
    border: 'border-l-[#7fa36b]',
    text: 'text-[#7fa36b]',
  },
};

export const InsightsPage: React.FC = () => {
  const {
    userHandle,
    savedGames,
    isSyncing,
    syncStatusMessage,
    batchStatus,
    syncChessCom,
    syncLichess,
    batchAnalyzeRecent,
    cancelBatchAnalyze,
  } = useGameVault();

  const [selectedAccuracyPoint, setSelectedAccuracyPoint] = useState<{
    gameId: string;
    opponent: string;
    accuracy: number;
    result: 'win' | 'loss' | 'draw';
  } | null>(null);

  useEffect(() => {
    document.title = `Your Progress${userHandle ? ` (${userHandle})` : ''} — KnightLens`;
  }, [userHandle]);

  const insights = useMemo(() => buildCoachInsights(savedGames), [savedGames]);
  const unreviewedCount = Math.max(
    0,
    insights.totalGames - insights.reviewedGames,
  );

  return (
    <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <header className="border-b border-[#ede6d6]/[0.09] pb-5 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
            {insights.totalGames} GAMES · {insights.reviewedGames} REVIEWED
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6] break-words">
            Your Progress{userHandle ? ` — ${userHandle}` : ''}
          </h1>
          {syncStatusMessage && (
            <p className="font-mono text-xs text-[#c9964a]">
              {syncStatusMessage}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {userHandle && (
            <>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => syncChessCom()}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-55 text-xs font-semibold text-[#14110e] cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                {isSyncing ? 'Syncing...' : 'Sync Chess.com'}
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => syncLichess()}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] disabled:opacity-55 text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#a89f91] ${isSyncing ? 'animate-spin' : ''}`}
                />
                Sync Lichess
              </button>
            </>
          )}

          {batchStatus?.running ? (
            <button
              type="button"
              onClick={cancelBatchAnalyze}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#c85a4a]/20 hover:bg-[#c85a4a]/30 text-xs font-medium text-[#e79d92] border border-[#c85a4a]/35 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Batch
            </button>
          ) : (
            unreviewedCount > 0 && (
              <button
                type="button"
                onClick={() => batchAnalyzeRecent(5)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-[#c9964a]" />
                Review Next {Math.min(5, unreviewedCount)} Games
              </button>
            )
          )}
        </div>
      </header>

      {batchStatus?.running && (
        <div className="bg-[#161311] rounded-md border border-[#c9964a]/35 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#ede6d6]">
            <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c9964a] shrink-0" />
              <span className="truncate">
                Reviewing game {batchStatus.completedGames + 1}/
                {batchStatus.totalGames}: vs {batchStatus.currentOpponent}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[#a89f91] shrink-0 ml-2">
              {batchStatus.currentPly}/{batchStatus.totalPlies}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#25201b] overflow-hidden">
            <div
              className="h-full bg-[#c9964a] transition-all duration-200"
              style={{
                width: `${Math.round(
                  ((batchStatus.completedGames +
                    batchStatus.currentPly /
                      Math.max(batchStatus.totalPlies, 1)) /
                    Math.max(batchStatus.totalGames, 1)) *
                    100,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {savedGames.length === 0 ? (
        <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-8 text-center space-y-3">
          <Target className="w-8 h-8 text-[#c9964a] mx-auto" />
          <h2 className="font-serif text-lg font-medium text-[#ede6d6]">
            No Saved Games Yet
          </h2>
          <p className="text-sm text-[#a89f91] max-w-md mx-auto">
            Sync your Chess.com or Lichess games or{' '}
            <Link to="/import" className="text-[#c9964a] underline underline-offset-4">
              import a PGN
            </Link>{' '}
            to track accuracy and improvement areas.
          </p>
        </div>
      ) : (
        <>
          {/* Inline KPI Ledger */}
          <section className="grid grid-cols-2 sm:grid-cols-5 border-b border-[#ede6d6]/[0.08] sm:divide-x divide-[#ede6d6]/[0.08]">
            <div className="py-3 pr-3 sm:pr-4 border-b border-r border-[#ede6d6]/[0.08] sm:border-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                Total Games
              </div>
              <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
                {insights.totalGames}
              </div>
              <div className="font-mono text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
                {insights.wins}W · {insights.draws}D · {insights.losses}L
              </div>
            </div>

            <div className="py-3 pl-3.5 sm:px-4 border-b border-[#ede6d6]/[0.08] sm:border-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                Win Rate
              </div>
              <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
                {insights.winRate}%
              </div>
              <div className="font-mono text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
                W {insights.whiteRecord.winRate}% · B{' '}
                {insights.blackRecord.winRate}%
              </div>
            </div>

            <div className="py-3 pr-3 sm:px-4 border-r border-[#ede6d6]/[0.08] sm:border-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                Latest Rating
              </div>
              <div className="font-mono text-2xl font-medium text-[#c9964a] tabular-nums mt-1">
                {insights.latestRating ?? '—'}
              </div>
              <div className="font-mono text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
                {insights.avgEstimatedElo != null
                  ? `Est: ${insights.avgEstimatedElo}`
                  : 'Synced rating'}
              </div>
            </div>

            <div className="py-3 pl-3.5 sm:px-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                Avg Accuracy
              </div>
              <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
                {insights.avgAccuracy != null
                  ? `${insights.avgAccuracy}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
                {insights.reviewedGames} game
                {insights.reviewedGames === 1 ? '' : 's'} reviewed
              </div>
            </div>

            <div className="py-3 col-span-2 sm:col-span-1 sm:pl-4 flex items-center justify-between sm:block border-t border-[#ede6d6]/[0.08] sm:border-t-0">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
                  Castled ≤ 12
                </div>
                <div className="text-[11px] text-[#a89f91] mt-0.5 sm:hidden">
                  King safety rate
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums sm:mt-1 text-right sm:text-left">
                  {insights.castlingRate != null
                    ? `${insights.castlingRate}%`
                    : '—'}
                </div>
                <div className="hidden sm:block text-[11px] text-[#a89f91] mt-0.5">
                  King safety rate
                </div>
              </div>
            </div>
          </section>

          {/* Charts Row */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {insights.ratingTrend.length >= 2 && (
              <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4">
                {(() => {
                  const ratings = insights.ratingTrend.map((r) => r.rating);
                  const minR = Math.min(...ratings);
                  const maxR = Math.max(...ratings);
                  const span = Math.max(maxR - minR, 40);
                  const pts = insights.ratingTrend.map((t, i, arr) => {
                    const x =
                      arr.length === 1
                        ? 200
                        : 12 + (i / (arr.length - 1)) * 376;
                    const y = 76 - ((t.rating - minR) / span) * 62;
                    return { ...t, x, y };
                  });
                  const pathD = pts
                    .map(
                      (p, i) =>
                        `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`,
                    )
                    .join(' ');
                  const areaD = `${pathD} L ${pts[pts.length - 1].x.toFixed(1)},86 L ${pts[0].x.toFixed(1)},86 Z`;
                  return (
                    <>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                          Rating History
                        </span>
                        <span className="font-mono text-xs text-[#756c60] tabular-nums">
                          Low {minR} · Peak {maxR}
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 400 86"
                        className="w-full h-24 bg-[#12100e] rounded-[4px] border border-[#ede6d6]/[0.06] overflow-visible"
                      >
                        <path d={areaD} fill="#c9964a" fillOpacity="0.16" />
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#c9964a"
                          strokeWidth="1.8"
                        />
                      </svg>
                    </>
                  );
                })()}
              </div>
            )}

            {insights.accuracyTrend.length >= 2 && (
              <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                    Accuracy Trend ({insights.accuracyTrend.length})
                  </span>
                  <span className="font-mono text-xs text-[#756c60] tabular-nums">
                    Best {insights.bestAccuracy}%
                  </span>
                </div>
                <svg
                  viewBox="0 0 400 86"
                  className="w-full h-24 bg-[#12100e] rounded-[4px] border border-[#ede6d6]/[0.06] overflow-visible"
                >
                  <text x="6" y="16" fontSize="9" fill="#756c60" fontFamily="monospace">
                    100%
                  </text>
                  <line
                    x1={0}
                    y1={43}
                    x2={400}
                    y2={43}
                    stroke="#332c25"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text x="6" y="40" fontSize="9" fill="#756c60" fontFamily="monospace">
                    50%
                  </text>
                  {(() => {
                    const pts = insights.accuracyTrend.map((t, i, arr) => {
                      const x =
                        arr.length === 1
                          ? 200
                          : 16 + (i / (arr.length - 1)) * 368;
                      const y =
                        74 - (Math.max(0, Math.min(100, t.accuracy)) / 100) * 60;
                      return { ...t, x, y };
                    });
                    const pathD = pts
                      .map(
                        (p, i) =>
                          `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`,
                      )
                      .join(' ');
                    return (
                      <>
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#6d8ea0"
                          strokeWidth="1.8"
                        />
                        {pts.map((p) => (
                          <g key={p.gameId}>
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="4.2"
                              fill={
                                p.result === 'win'
                                  ? '#7fa36b'
                                  : p.result === 'loss'
                                    ? '#c85a4a'
                                    : '#d18a3b'
                              }
                              stroke="#12100e"
                              strokeWidth="1.2"
                            />
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="12"
                              fill="transparent"
                              className="cursor-pointer"
                              onClick={() =>
                                setSelectedAccuracyPoint({
                                  gameId: p.gameId,
                                  opponent: p.opponent,
                                  accuracy: p.accuracy,
                                  result: p.result,
                                })
                              }
                            >
                              <title>{`vs ${p.opponent}: ${p.accuracy}% (${p.result})`}</title>
                            </circle>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
                {selectedAccuracyPoint && (
                  <div className="mt-2 pt-2 border-t border-[#ede6d6]/[0.07] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#a89f91] truncate">
                      vs <strong className="text-[#ede6d6]">{selectedAccuracyPoint.opponent}</strong> ·{' '}
                      <span className="font-mono text-[#c9964a] tabular-nums">
                        {selectedAccuracyPoint.accuracy}%
                      </span>
                    </span>
                    <Link
                      to={buildGameReviewUrl(selectedAccuracyPoint.gameId)}
                      className="text-xs font-medium text-[#c9964a] shrink-0"
                    >
                      Open →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Breakdown Row */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {insights.timeControls.length > 0 && (
              <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                  By Time Control
                </div>
                <div className="divide-y divide-[#ede6d6]/[0.06]">
                  {insights.timeControls.map((tc) => (
                    <div
                      key={tc.timeClass}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span className="capitalize font-medium text-[#ede6d6]">
                        {tc.timeClass} ({tc.games})
                      </span>
                      <span className="font-mono text-[#a89f91] tabular-nums">
                        {tc.wins}W-{tc.draws}D-{tc.losses}L ·{' '}
                        <strong className="text-[#c9964a] font-medium">
                          {tc.winRate}%
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {insights.lossBreakdown.totalLosses > 0 && (
              <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 space-y-3">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                  How Losses Happen ({insights.lossBreakdown.totalLosses})
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#12100e]">
                  {[
                    {
                      label: 'Checkmated',
                      count: insights.lossBreakdown.checkmated,
                      color: '#c85a4a',
                    },
                    {
                      label: 'Timeout',
                      count: insights.lossBreakdown.timeout,
                      color: '#d18a3b',
                    },
                    {
                      label: 'Resigned',
                      count: insights.lossBreakdown.resigned,
                      color: '#6d8ea0',
                    },
                    {
                      label: 'Abandoned/Other',
                      count:
                        insights.lossBreakdown.abandoned +
                        insights.lossBreakdown.other,
                      color: '#756c60',
                    },
                  ].map((seg) =>
                    seg.count > 0 ? (
                      <div
                        key={seg.label}
                        title={`${seg.label}: ${seg.count}`}
                        style={{
                          width: `${(seg.count / insights.lossBreakdown.totalLosses) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                      />
                    ) : null,
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-[#a89f91] tabular-nums">
                  <span className="whitespace-nowrap">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#c85a4a] mr-1.5" />
                    Checkmated: {insights.lossBreakdown.checkmated}
                  </span>
                  <span className="whitespace-nowrap">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#d18a3b] mr-1.5" />
                    Timeout: {insights.lossBreakdown.timeout}
                  </span>
                  <span className="whitespace-nowrap">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#6d8ea0] mr-1.5" />
                    Resigned: {insights.lossBreakdown.resigned}
                  </span>
                  <span className="whitespace-nowrap">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#756c60] mr-1.5" />
                    Other:{' '}
                    {insights.lossBreakdown.abandoned +
                      insights.lossBreakdown.other}
                  </span>
                </div>
              </div>
            )}

            {insights.reviewedGames > 0 && (
              <div className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#a89f91]">
                    Accuracy by Phase
                  </span>
                  {insights.phaseAvg.weakestPhase && (
                    <span className="font-mono text-[10px] uppercase text-[#d18a3b]">
                      Weakest: {insights.phaseAvg.weakestPhase}
                    </span>
                  )}
                </div>
                {(
                  [
                    {
                      key: 'opening',
                      label: 'Opening',
                      val: insights.phaseAvg.opening,
                    },
                    {
                      key: 'middlegame',
                      label: 'Middlegame',
                      val: insights.phaseAvg.middlegame,
                    },
                    {
                      key: 'endgame',
                      label: 'Endgame',
                      val: insights.phaseAvg.endgame,
                    },
                  ] as const
                ).map((phase) => {
                  const isWeakest =
                    insights.phaseAvg.weakestPhase === phase.key;
                  const pct = phase.val ?? 0;
                  return (
                    <div key={phase.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#ede6d6] font-medium">
                          {phase.label}
                        </span>
                        <span
                          className={`font-mono font-medium tabular-nums ${
                            isWeakest ? 'text-[#d18a3b]' : 'text-[#ede6d6]'
                          }`}
                        >
                          {phase.val != null ? `${phase.val}%` : '—'}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#12100e] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: isWeakest ? '#d18a3b' : '#7fa36b',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Weak Points & Practice Focus */}
          <section className="space-y-3 pt-1">
            <h2 className="font-serif text-xl font-medium text-[#ede6d6] pb-2 border-b border-[#ede6d6]/[0.08]">
              Weak Points &amp; Practice Focus
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {insights.recommendations.map((rec) => {
                const style = SEVERITY_STYLES[rec.severity];
                return (
                  <div
                    key={rec.id}
                    className={`bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] border-l-2 ${style.border} p-4 space-y-2.5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {rec.severity === 'tip' ? (
                          <Lightbulb className="w-4 h-4 text-[#7fa36b] shrink-0" />
                        ) : (
                          <AlertTriangle
                            className={`w-4 h-4 ${style.text} shrink-0`}
                          />
                        )}
                        <h3 className="text-sm font-semibold text-[#ede6d6] leading-snug">
                          {rec.title}
                        </h3>
                      </div>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-wider shrink-0 ${style.text}`}
                      >
                        {style.label}
                      </span>
                    </div>

                    <div className="font-mono text-[11px] text-[#ede6d6]/90">
                      {rec.metric}
                    </div>

                    <p className="text-xs leading-relaxed text-[#a89f91]">
                      {rec.explanation}
                    </p>

                    <div className="rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.08] p-2.5 text-xs text-[#ede6d6]">
                      <span className="font-medium text-[#c9964a]">
                        Practice Focus:{' '}
                      </span>
                      {rec.drill}
                    </div>

                    {rec.examples.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-2 sm:gap-1.5">
                        {rec.examples.map((ex, idx) => (
                          <Link
                            key={`${ex.gameId}-${ex.ply}-${idx}`}
                            to={buildGameReviewUrl(ex.gameId, { ply: ex.ply })}
                            title={ex.note}
                            className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:px-2 sm:py-1 rounded-[3px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.09] font-mono text-xs sm:text-[11px] text-[#ede6d6] max-w-full transition"
                          >
                            <span className="tabular-nums shrink-0">
                              {ex.moveNumber}
                              {ex.color === 'w' ? '.' : '...'} {ex.san}
                            </span>
                            {ex.bestMoveSan && (
                              <span className="text-[#7fa36b] shrink-0">
                                → {ex.bestMoveSan}
                              </span>
                            )}
                            <span className="text-[#756c60] truncate max-w-[110px] sm:max-w-none">
                              · vs {ex.opponent}
                            </span>
                            <ArrowUpRight className="w-3 h-3 text-[#a89f91] shrink-0" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Opening Repertoire */}
          {insights.openings.length > 0 && (
            <section className="space-y-2 pt-1">
              <h2 className="font-serif text-xl font-medium text-[#ede6d6] pb-2 border-b border-[#ede6d6]/[0.08]">
                Opening Repertoire ({insights.openings.length})
              </h2>
              <div className="divide-y divide-[#ede6d6]/[0.06]">
                {insights.openings.slice(0, 12).map((op) => {
                  const opWin = Math.round(
                    (op.wins / Math.max(op.games, 1)) * 100,
                  );
                  return (
                    <div
                      key={op.name}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-[#ede6d6] font-medium line-clamp-2 sm:truncate">
                          {op.eco ? `${op.eco} · ` : ''}
                          {op.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#756c60] tabular-nums">
                          {op.games} game{op.games > 1 ? 's' : ''} ({op.wins}W-
                          {op.draws}D-{op.losses}L)
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-[11px] text-[#a89f91] tabular-nums">
                          {opWin}% W
                        </span>
                        {op.avgAccuracy != null && (
                          <span className="px-2 py-0.5 rounded-[3px] bg-[#161311] border border-[#ede6d6]/[0.09] font-mono text-[#c9964a] tabular-nums">
                            {op.avgAccuracy}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
};
