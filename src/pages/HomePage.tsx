import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bug,
  Download,
  FolderOpen,
  MessageSquarePlus,
  RefreshCw,
} from 'lucide-react';
import {
  BUG_REPORT_URL,
  FEATURE_REQUEST_URL,
  GITHUB_REPO_URL,
  RELEASES_URL,
} from '../constants/links';
import { useGameVault } from '../context/GameVaultContext';
import { buildCoachInsights } from '../engine/weaknessAnalyzer';
import { buildGameReviewUrl } from '../utils/gameRoutes';
import { isNativePlatform } from '../utils/nativePlatform';

export const HomePage: React.FC = () => {
  const {
    userHandle,
    savedGames,
    isLoadingGames,
    defaultGameId,
    skillLevel,
    isSyncing,
    syncStatusMessage,
    syncChessCom,
  } = useGameVault();

  const insights = useMemo(() => buildCoachInsights(savedGames), [savedGames]);
  const latestGame = savedGames[0];
  const latestReviewUrl = buildGameReviewUrl(latestGame?.id ?? defaultGameId);
  const recentGames = savedGames.slice(0, 8);
  const topRecommendations = insights.recommendations.slice(0, 3);

  const eyebrow =
    savedGames.length > 0
      ? `${insights.totalGames} GAMES · ${insights.winRate}% WIN RATE`
      : 'OPEN-SOURCE CHESS STUDY';

  return (
    <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-4 sm:py-8 space-y-5 sm:space-y-6">
      {/* Open Editorial Masthead */}
      <header className="border-b border-[#ede6d6]/[0.09] pb-4 sm:pb-6 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3.5 sm:gap-5">
        <div className="space-y-1.5 sm:space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
            {eyebrow}
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6] leading-tight">
            {userHandle
              ? `Welcome back, ${userHandle}`
              : 'Improve at Chess, One Game at a Time'}
          </h1>
          <p className="text-sm text-[#a89f91] max-w-2xl leading-relaxed">
            {savedGames.length > 0
              ? `Review mistakes in plain English, drill tactics from real positions, or practice openings against the computer.`
              : isLoadingGames
                ? 'Loading your games...'
                : 'Learn fundamentals interactively, solve beginner-friendly puzzles, or import a game from Chess.com, Lichess, or PGN.'}
          </p>
          {syncStatusMessage && (
            <p className="font-mono text-xs text-[#c9964a]">
              {syncStatusMessage}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
          {userHandle && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => syncChessCom()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-55 text-[#14110e] font-semibold text-sm sm:text-xs cursor-pointer transition"
            >
              <RefreshCw
                className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              {isSyncing ? 'Syncing...' : 'Sync Games'}
            </button>
          )}

          <Link
            to="/import"
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-[#ede6d6] font-medium text-sm sm:text-xs border border-[#ede6d6]/[0.12] transition"
          >
            <FolderOpen className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#a89f91]" />
            Import / Sync
          </Link>
        </div>
      </header>

      {/* Numbered Hairline Editorial Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 border-b border-[#ede6d6]/[0.09] divide-y md:divide-y-0 md:divide-x divide-[#ede6d6]/[0.09]">
        <Link
          to={latestReviewUrl}
          className="group py-4 md:py-5 md:pr-6 flex items-start justify-between gap-4 hover:bg-[#161311]/60 transition"
        >
          <div className="space-y-1 min-w-0">
            <span className="font-mono text-[11px] text-[#c9964a]">01</span>
            <div className="font-serif text-xl font-medium text-[#ede6d6] group-hover:text-white transition">
              {latestGame ? 'Review Last Game' : 'Review Sample Game'}
            </div>
            <p className="text-xs text-[#a89f91] leading-relaxed">
              Walk through mistakes and stronger lines step by step.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#c9964a] group-hover:translate-x-0.5 transition shrink-0 mt-1" />
        </Link>

        <Link
          to="/puzzles"
          className="group py-4 md:py-5 md:px-6 flex items-start justify-between gap-4 hover:bg-[#161311]/60 transition"
        >
          <div className="space-y-1 min-w-0">
            <span className="font-mono text-[11px] text-[#c9964a]">02</span>
            <div className="font-serif text-xl font-medium text-[#ede6d6] group-hover:text-white transition">
              Solve Puzzles
            </div>
            <p className="text-xs text-[#a89f91] leading-relaxed">
              Sharpen pattern recognition from real games and classics.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#756c60] group-hover:text-[#c9964a] group-hover:translate-x-0.5 transition shrink-0 mt-1" />
        </Link>

        <Link
          to="/play"
          className="group py-4 md:py-5 md:pl-6 flex items-start justify-between gap-4 hover:bg-[#161311]/60 transition"
        >
          <div className="space-y-1 min-w-0">
            <span className="font-mono text-[11px] text-[#c9964a]">03</span>
            <div className="font-serif text-xl font-medium text-[#ede6d6] group-hover:text-white transition">
              Play vs Computer
            </div>
            <p className="text-xs text-[#a89f91] leading-relaxed">
              Practice openings or play a full game tuned to your level.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#756c60] group-hover:text-[#c9964a] group-hover:translate-x-0.5 transition shrink-0 mt-1" />
        </Link>
      </section>

      {skillLevel === 'beginner' && (
        <Link
          to="/learn"
          className="border-b border-[#ede6d6]/[0.08] min-h-[44px] py-3 flex items-center justify-between gap-3 group hover:bg-[#161311]/40 transition px-1"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-[#c9964a] shrink-0" />
            <span className="text-xs sm:text-sm text-[#ede6d6] leading-snug">
              <span className="hidden sm:inline">
                New to chess or cutting out blunders?{' '}
              </span>
              Try the 5-minute{' '}
              <span className="font-medium underline decoration-[#c9964a]/50 underline-offset-4">
                Chess Basics
              </span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#c9964a] shrink-0 group-hover:translate-x-0.5 transition">
            Open Learn
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      )}

      {/* Compact Inline Stat Ledger */}
      <section className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#ede6d6]/[0.08] sm:divide-x divide-[#ede6d6]/[0.08]">
        <div className="py-3 pr-3 sm:py-3.5 sm:pr-5 border-b border-r border-[#ede6d6]/[0.08] sm:border-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Saved Games
          </div>
          <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
            {insights.totalGames}
          </div>
          <div className="font-mono text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
            {insights.wins}W · {insights.draws}D · {insights.losses}L
          </div>
        </div>

        <div className="py-3 pl-3.5 sm:py-3.5 sm:px-5 border-b border-[#ede6d6]/[0.08] sm:border-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Latest Rating
          </div>
          <div className="font-mono text-2xl font-medium text-[#c9964a] tabular-nums mt-1">
            {insights.latestRating ?? '—'}
          </div>
          <div className="font-mono text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
            Win Rate {insights.winRate}%
          </div>
        </div>

        <div className="py-3 pr-3 sm:py-3.5 sm:px-5 border-r border-[#ede6d6]/[0.08] sm:border-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Games Reviewed
          </div>
          <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
            {insights.reviewedGames}
          </div>
          <div className="text-[11px] text-[#a89f91] mt-0.5 tabular-nums">
            {insights.avgAccuracy != null
              ? `Avg Accuracy ${insights.avgAccuracy}%`
              : 'Open a game to review'}
          </div>
        </div>

        <div className="py-3 pl-3.5 sm:py-3.5 sm:pl-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#756c60]">
            Castled ≤ Move 12
          </div>
          <div className="font-mono text-2xl font-medium text-[#ede6d6] tabular-nums mt-1">
            {insights.castlingRate != null ? `${insights.castlingRate}%` : '—'}
          </div>
          <div className="font-mono text-[11px] text-[#a89f91] mt-0.5">
            W {insights.whiteRecord.winRate}% · B {insights.blackRecord.winRate}%
          </div>
        </div>
      </section>

      {/* Main 2-column Editorial Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] gap-8 items-start pt-1">
        <div className="space-y-6">
          <section>
            <div className="pb-2 sm:pb-3 border-b border-[#ede6d6]/[0.08] flex items-center justify-between">
              <h2 className="font-serif text-xl font-medium text-[#ede6d6]">
                Recent Games
              </h2>
              <Link
                to="/games"
                className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1.5 -mr-1.5 font-mono text-xs text-[#c9964a] hover:text-[#d9aa63] transition"
              >
                View all {savedGames.length}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recentGames.length === 0 ? (
              <div className="py-8 text-sm text-[#a89f91] space-y-2 border-b border-[#ede6d6]/[0.06]">
                <p>No games stored on your device yet.</p>
                <Link
                  to="/import"
                  className="inline-flex items-center min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-medium text-[#c9964a] underline underline-offset-4"
                >
                  Sync from Chess.com / Lichess or paste a PGN →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[#ede6d6]/[0.07]">
                {recentGames.map((g) => {
                  const opponent =
                    g.userColor === 'w' ? g.meta.black : g.meta.white;
                  const oppElo =
                    g.userColor === 'w' ? g.meta.blackElo : g.meta.whiteElo;
                  const resultTone =
                    g.resultForUser === 'win'
                      ? 'text-[#7fa36b] border-[#7fa36b]/35'
                      : g.resultForUser === 'loss'
                        ? 'text-[#c85a4a] border-[#c85a4a]/35'
                        : 'text-[#d18a3b] border-[#d18a3b]/35';

                  return (
                    <Link
                      key={g.id}
                      to={buildGameReviewUrl(g.id)}
                      className="flex items-center justify-between gap-2.5 sm:gap-3 py-3 px-1 hover:bg-[#161311] transition group"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] uppercase border shrink-0 ${resultTone}`}
                          >
                            {g.resultForUser}
                          </span>
                          <span className="text-sm font-medium text-[#ede6d6] truncate min-w-0">
                            vs {opponent}
                            {oppElo ? (
                              <span className="font-mono text-xs text-[#a89f91] ml-1.5">
                                ({oppElo})
                              </span>
                            ) : null}
                          </span>
                          {g.timeClass && (
                            <span className="hidden sm:inline font-mono text-[10px] uppercase text-[#756c60] shrink-0">
                              {g.timeClass}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-[#a89f91] mt-0.5 min-w-0">
                          <span className="truncate min-w-0">
                            {g.userColor === 'w' ? 'White' : 'Black'} ·{' '}
                            {g.openingEco ? `${g.openingEco} ` : ''}
                            {g.openingName}
                          </span>
                          <span className="font-mono text-[#756c60] shrink-0">
                            · {g.meta.date}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-[3px] bg-[#161311] border border-[#ede6d6]/[0.09] font-mono text-xs text-[#ede6d6] tabular-nums">
                          {g.userStats
                            ? `${g.userStats.accuracy.toFixed(1)}%`
                            : 'Review'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#756c60] group-hover:text-[#c9964a] transition" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {insights.ratingTrend.length >= 2 && (
            <section className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4">
              {(() => {
                const ratings = insights.ratingTrend.map((r) => r.rating);
                const minR = Math.min(...ratings);
                const maxR = Math.max(...ratings);
                const span = Math.max(maxR - minR, 40);
                const pts = insights.ratingTrend.map((t, i, arr) => {
                  const x =
                    arr.length === 1 ? 200 : 12 + (i / (arr.length - 1)) * 376;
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
            </section>
          )}
        </div>

        {/* Right: Quiet Study Notes / Focus Areas */}
        <section>
          <div className="pb-2 sm:pb-3 border-b border-[#ede6d6]/[0.08] flex items-center justify-between">
            <h2 className="font-serif text-xl font-medium text-[#ede6d6]">
              What to Work On
            </h2>
            <Link
              to="/insights"
              className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1.5 -mr-1.5 font-mono text-xs text-[#c9964a] hover:text-[#d9aa63] transition"
            >
              Progress
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {topRecommendations.length === 0 ? (
            <div className="py-6 text-xs text-[#a89f91] leading-relaxed border-b border-[#ede6d6]/[0.06]">
              Open any game or run quick game reviews on{' '}
              <Link
                to="/insights"
                className="text-[#c9964a] underline underline-offset-4"
              >
                Progress
              </Link>{' '}
              to surface recurring habits and targeted practice.
            </div>
          ) : (
            <div className="divide-y divide-[#ede6d6]/[0.07]">
              {topRecommendations.map((rec) => {
                const isHigh = rec.severity === 'high';
                const isTip = rec.severity === 'tip';
                const borderColor = isHigh
                  ? 'border-l-[#c85a4a]'
                  : isTip
                    ? 'border-l-[#7fa36b]'
                    : 'border-l-[#d18a3b]';
                const tagColor = isHigh
                  ? 'text-[#c85a4a]'
                  : isTip
                    ? 'text-[#7fa36b]'
                    : 'text-[#d18a3b]';

                return (
                  <div
                    key={rec.id}
                    className={`py-4 pl-3.5 border-l-2 ${borderColor} space-y-1.5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#ede6d6]">
                        {rec.title}
                      </h3>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-wider shrink-0 ${tagColor}`}
                      >
                        {isHigh ? 'Priority' : isTip ? 'Note' : 'Focus'}
                      </span>
                    </div>

                    <div className="font-mono text-[11px] text-[#ede6d6]/85">
                      {rec.metric}
                    </div>

                    <p className="text-xs text-[#a89f91] leading-relaxed">
                      {rec.drill}
                    </p>

                    {rec.examples.length > 0 && (
                      <div className="flex flex-wrap gap-2 sm:gap-1.5 pt-1">
                        {rec.examples.slice(0, 2).map((ex, idx) => (
                          <Link
                            key={`${ex.gameId}-${ex.ply}-${idx}`}
                            to={buildGameReviewUrl(ex.gameId, { ply: ex.ply })}
                            className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-3 py-2 sm:px-2 sm:py-0.5 rounded-[3px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] font-mono text-xs sm:text-[11px] text-[#ede6d6] transition"
                          >
                            <span>
                              {ex.moveNumber}
                              {ex.color === 'w' ? '.' : '...'} {ex.san}
                            </span>
                            {ex.bestMoveSan && (
                              <span className="text-[#7fa36b]">
                                → {ex.bestMoveSan}
                              </span>
                            )}
                            <ArrowUpRight className="w-3 h-3 text-[#756c60]" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Editorial Community & Feature Feedback Strip */}
      <section className="border-t border-[#ede6d6]/[0.09] pt-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#c9964a]">
            OPEN SOURCE · COMMUNITY
          </div>
          <h2 className="font-serif text-lg sm:text-xl font-medium text-[#ede6d6]">
            Have a feature idea or spotted a bug?
          </h2>
          <p className="text-xs text-[#a89f91] max-w-2xl leading-relaxed">
            KnightLens is free, local-first, and built in the open. Request features, report issues, or follow new releases on GitHub.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={FEATURE_REQUEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-[#e3b975] border border-[#c9964a]/45 text-xs font-medium transition"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
            <span>Request a Feature</span>
          </a>

          <a
            href={BUG_REPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-[#ede6d6] border border-[#ede6d6]/[0.12] text-xs font-medium transition"
          >
            <Bug className="w-3.5 h-3.5 text-[#a89f91] shrink-0" />
            <span>Report Bug</span>
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-[#ede6d6] border border-[#ede6d6]/[0.12] text-xs font-medium transition"
          >
            <span>GitHub</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#756c60] shrink-0" />
          </a>

          {!isNativePlatform() && (
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.12] text-xs font-medium transition"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Android APK</span>
            </a>
          )}
        </div>
      </section>
    </main>
  );
};
