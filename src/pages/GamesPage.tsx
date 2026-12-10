import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  Download,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MobileBottomSheet } from '../components/MobileBottomSheet';
import { useGameVault } from '../context/GameVaultContext';
import { exportSavedGamesJson } from '../storage/gameLibrary';
import { buildGameReviewUrl } from '../utils/gameRoutes';

type GameFilter =
  | 'all'
  | 'win'
  | 'loss'
  | 'draw'
  | 'reviewed'
  | 'rapid'
  | 'blitz'
  | 'fork';
type ColorFilter = 'all' | 'w' | 'b';

export const GamesPage: React.FC = () => {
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
    deleteGame,
    importLibraryJson,
  } = useGameVault();

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<GameFilter>('all');
  const [colorFilter, setColorFilter] = useState<ColorFilter>('all');
  const [visibleCount, setVisibleCount] = useState(30);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showMoreActions, setShowMoreActions] = useState(false);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  useEffect(() => {
    document.title = `Your Games (${savedGames.length}) — KnightLens`;
  }, [savedGames.length]);

  const reviewedCount = useMemo(
    () => savedGames.filter((g) => g.userStats != null).length,
    [savedGames],
  );
  const forkCount = useMemo(
    () => savedGames.filter((g) => g.source === 'fork').length,
    [savedGames],
  );
  const unreviewedCount = savedGames.length - reviewedCount;

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedGames.filter((g) => {
      if (filter === 'win' && g.resultForUser !== 'win') return false;
      if (filter === 'loss' && g.resultForUser !== 'loss') return false;
      if (filter === 'draw' && g.resultForUser !== 'draw') return false;
      if (filter === 'reviewed' && g.userStats == null) return false;
      if (filter === 'rapid' && g.timeClass !== 'rapid') return false;
      if (filter === 'blitz' && g.timeClass !== 'blitz') return false;
      if (filter === 'fork' && g.source !== 'fork') return false;
      if (colorFilter !== 'all' && g.userColor !== colorFilter) return false;

      if (!q) return true;
      const opp = (
        g.userColor === 'w' ? g.meta.black : g.meta.white
      ).toLowerCase();
      const op = (g.openingName || '').toLowerCase();
      const eco = (g.openingEco || '').toLowerCase();
      return opp.includes(q) || op.includes(q) || eco.includes(q);
    });
  }, [colorFilter, filter, savedGames, searchQuery]);

  const visibleGames = filteredGames.slice(0, visibleCount);

  const handleExportLibrary = () => {
    const json = exportSavedGamesJson(savedGames);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${userHandle || 'knightlens'}-game-library.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const err = await importLibraryJson(text);
    setImportError(err);
  };

  return (
    <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-4 sm:py-8 space-y-4 sm:space-y-5">
      {/* Open Editorial Header */}
      <header className="border-b border-[#ede6d6]/[0.09] pb-4 sm:pb-5 flex flex-col md:flex-row md:items-end md:justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
            {savedGames.length} ARCHIVED · {reviewedCount} REVIEWED
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6]">
            Your Games
          </h1>
          <p className="text-xs text-[#a89f91]">
            Saved locally on your device
            {syncStatusMessage ? ` · ${syncStatusMessage}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {userHandle ? (
            <>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => syncChessCom()}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-55 text-xs font-semibold text-[#14110e] cursor-pointer transition"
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
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] disabled:opacity-55 text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#a89f91] ${isSyncing ? 'animate-spin' : ''}`}
                />
                Sync Lichess
              </button>
            </>
          ) : (
            <Link
              to="/import"
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-xs font-semibold text-[#14110e]"
            >
              Connect Username / Import
            </Link>
          )}

          {batchStatus?.running ? (
            <button
              type="button"
              onClick={cancelBatchAnalyze}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#c85a4a]/20 hover:bg-[#c85a4a]/30 text-xs font-medium text-[#e79d92] border border-[#c85a4a]/35 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Batch
            </button>
          ) : (
            unreviewedCount > 0 && (
              <button
                type="button"
                onClick={() => batchAnalyzeRecent(5)}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-[#c9964a]" />
                Analyze Next {Math.min(5, unreviewedCount)}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => setShowMoreActions(true)}
            aria-label="More library actions"
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-[#a89f91] cursor-pointer shrink-0"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleExportLibrary}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>

          <label className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import
            <input
              type="file"
              accept=".json"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>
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

      {importError && (
        <div className="text-xs text-[#e79d92] bg-[#c85a4a]/15 border border-[#c85a4a]/35 rounded-[4px] p-3">
          {importError}
        </div>
      )}

      {/* Search & Hairline Filter Controls */}
      <section className="space-y-3 border-b border-[#ede6d6]/[0.08] pb-4">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#756c60] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(30);
              }}
              placeholder="Search opponent, opening, or ECO..."
              className="w-full pl-9 pr-11 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-[4px] bg-[#161311] border border-[#ede6d6]/[0.1] text-base sm:text-sm text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleCount(30);
                }}
                aria-label="Clear search"
                className="absolute right-0 top-0 bottom-0 w-11 flex items-center justify-center text-[#756c60] hover:text-[#ede6d6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-[#161311] p-1 rounded-[4px] border border-[#ede6d6]/[0.09] shrink-0">
            {(
              [
                { id: 'all', label: 'Both' },
                { id: 'w', label: 'White' },
                { id: 'b', label: 'Black' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setColorFilter(c.id);
                  setVisibleCount(30);
                }}
                className={`min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1 rounded-[3px] text-xs font-medium cursor-pointer transition flex items-center justify-center ${
                  colorFilter === c.id
                    ? 'bg-[#25201b] text-[#ede6d6]'
                    : 'text-[#756c60] hover:text-[#ede6d6]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1 -mx-4 px-4 sm:mx-0 sm:px-0 border-t border-[#ede6d6]/[0.05] pt-2">
          {(
            [
              { id: 'all', label: `All (${savedGames.length})` },
              { id: 'win', label: 'Wins' },
              { id: 'loss', label: 'Losses' },
              { id: 'draw', label: 'Draws' },
              { id: 'reviewed', label: `Reviewed (${reviewedCount})` },
              { id: 'rapid', label: 'Rapid' },
              { id: 'blitz', label: 'Blitz' },
              { id: 'fork', label: `Practice (${forkCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                setVisibleCount(30);
              }}
              className={`shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2.5 sm:py-1.5 text-xs font-medium cursor-pointer transition border-b-2 ${
                filter === f.id
                  ? 'border-[#c9964a] text-[#ede6d6]'
                  : 'border-transparent text-[#756c60] hover:text-[#a89f91]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {/* Open Tournament Scoresheet List */}
      <section>
        {visibleGames.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#a89f91]">
            No games match your current search or filter.
          </div>
        ) : (
          <div className="divide-y divide-[#ede6d6]/[0.07]">
            {visibleGames.map((g) => {
              const opponent =
                g.userColor === 'w' ? g.meta.black : g.meta.white;
              const oppElo =
                g.userColor === 'w' ? g.meta.blackElo : g.meta.whiteElo;
              const badgeCls =
                g.resultForUser === 'win'
                  ? 'text-[#7fa36b] border-[#7fa36b]/35'
                  : g.resultForUser === 'loss'
                    ? 'text-[#c85a4a] border-[#c85a4a]/35'
                    : 'text-[#d18a3b] border-[#d18a3b]/35';

              return (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-2 sm:gap-3 py-3 px-1 hover:bg-[#161311] transition group"
                >
                  <Link
                    to={buildGameReviewUrl(g.id)}
                    className="flex-1 min-w-0 flex flex-row items-center justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] uppercase border shrink-0 ${badgeCls}`}
                        >
                          {g.resultForUser}
                        </span>
                        {g.source && (
                          <span
                            className={`hidden sm:inline-block px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] uppercase shrink-0 ${
                              g.source === 'fork'
                                ? 'bg-[#c9964a]/15 text-[#c9964a] border border-[#c9964a]/30'
                                : 'bg-[#161311] text-[#756c60]'
                            }`}
                          >
                            {g.source === 'fork' ? 'Practice' : g.source}
                          </span>
                        )}
                        {g.timeClass && (
                          <span className="hidden sm:inline font-mono text-[10px] uppercase text-[#756c60] shrink-0">
                            {g.timeClass}
                          </span>
                        )}
                        <span className="text-sm font-medium text-[#ede6d6] truncate min-w-0">
                          vs {opponent}
                          {oppElo ? (
                            <span className="font-mono text-xs text-[#a89f91] ml-1.5">
                              ({oppElo})
                            </span>
                          ) : null}
                        </span>
                        <span className="hidden md:inline text-xs text-[#756c60] shrink-0">
                          as {g.userColor === 'w' ? 'White' : 'Black'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-[#a89f91] mt-0.5 min-w-0">
                        <span className="sm:hidden shrink-0 text-[#756c60]">
                          {g.userColor === 'w' ? 'W' : 'B'} ·
                        </span>
                        <span className="truncate min-w-0">
                          {g.openingEco ? `${g.openingEco} · ` : ''}
                          {g.openingName}
                        </span>
                        <span className="font-mono text-[#756c60] shrink-0">
                          · {Math.ceil(g.totalPlies / 2)}m · {g.meta.date}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-[3px] bg-[#161311] border border-[#ede6d6]/[0.09] font-mono text-xs text-[#ede6d6] tabular-nums">
                        {g.userStats
                          ? `${g.userStats.accuracy.toFixed(1)}%`
                          : 'Review'}
                      </span>
                      <ArrowRight className="hidden sm:block w-3.5 h-3.5 text-[#756c60] group-hover:text-[#c9964a] transition" />
                    </div>
                  </Link>

                  {confirmDeleteId === g.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteGame(g.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[44px] px-2.5 rounded-[4px] bg-[#c85a4a]/20 border border-[#c85a4a]/45 text-xs font-semibold text-[#e79d92] cursor-pointer shrink-0"
                    >
                      Delete?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(g.id)}
                      title="Delete from saved games"
                      aria-label={`Delete game vs ${opponent}`}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-2 flex items-center justify-center rounded-[4px] text-[#756c60] hover:text-[#c85a4a] hover:bg-[#1c1815] cursor-pointer transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {filteredGames.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount((n) => n + 30)}
          className="w-full min-h-[44px] sm:min-h-0 py-3 sm:py-2.5 rounded-[4px] bg-[#161311] hover:bg-[#1c1815] border border-[#ede6d6]/[0.09] text-sm sm:text-xs font-medium text-[#ede6d6] cursor-pointer transition"
        >
          Show More ({filteredGames.length - visibleCount} remaining)
        </button>
      )}

      {/* Mobile Library Actions Bottom Sheet */}
      <MobileBottomSheet
        open={showMoreActions}
        onClose={() => setShowMoreActions(false)}
        title="Library Actions"
      >
        <div className="space-y-2">
          {userHandle && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => {
                void syncLichess();
                setShowMoreActions(false);
              }}
              className="w-full min-h-[44px] px-4 rounded-[4px] bg-[#1c1815] disabled:opacity-55 border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#a89f91] ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>Sync Lichess ({userHandle})</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                handleExportLibrary();
                setShowMoreActions(false);
              }}
              className="min-h-[44px] px-4 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#a89f91]" />
              <span>Export JSON</span>
            </button>
            <label className="min-h-[44px] px-4 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.1] text-xs font-medium text-[#ede6d6] inline-flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4 text-[#a89f91]" />
              <span>Import JSON</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  void handleImportFile(e);
                  setShowMoreActions(false);
                }}
                className="hidden"
              />
            </label>
          </div>
          <Link
            to="/import"
            onClick={() => setShowMoreActions(false)}
            className="w-full min-h-[44px] px-4 rounded-[4px] bg-[#c9964a] text-xs font-semibold text-[#14110e] inline-flex items-center justify-center gap-2"
          >
            <span>Open Full Sync &amp; PGN Import</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </MobileBottomSheet>
    </main>
  );
};
