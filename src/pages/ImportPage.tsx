import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  Download,
  FileUp,
  Globe,
  Play,
  RefreshCw,
  RotateCcw,
  Swords,
  Upload,
} from 'lucide-react';
import { DEFAULT_GAME_PGN } from '../data/defaultGame';
import { lookupOpeningPrefix } from '../data/openings';
import { useGameVault } from '../context/GameVaultContext';
import { parseGamePgn, splitMultiGamePgn } from '../engine/pgnUtils';
import {
  computeGameFingerprint,
  exportSavedGamesJson,
  resolveResultForUser,
} from '../storage/gameLibrary';
import { buildForkPlayUrl, buildGameReviewUrl } from '../utils/gameRoutes';

export const ImportPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    userHandle,
    setUserHandle,
    savedGames,
    defaultGameId,
    isSyncing,
    syncStatusMessage,
    syncChessCom,
    syncLichess,
    upsertGame,
    registerTempGame,
    importLibraryJson,
  } = useGameVault();

  const [pgnText, setPgnText] = useState(DEFAULT_GAME_PGN);
  const [handleInput, setHandleInput] = useState(userHandle);
  const [error, setError] = useState<string | null>(null);
  const [multiImportMsg, setMultiImportMsg] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [fenInput, setFenInput] = useState('');
  const [fenError, setFenError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Import & Sync — KnightLens';
  }, []);

  useEffect(() => {
    setHandleInput(userHandle);
  }, [userHandle]);

  const loadAndNavigate = async (rawPgn: string, rawHandle: string) => {
    try {
      const cleanHandle = rawHandle.trim();
      setUserHandle(cleanHandle);
      setMultiImportMsg(null);

      const gameChunks = splitMultiGamePgn(rawPgn);
      if (gameChunks.length > 1) {
        let importedCount = 0;
        let failedCount = 0;
        for (const chunk of gameChunks) {
          try {
            const parsed = parseGamePgn(chunk);
            const id = computeGameFingerprint(parsed.meta, parsed.plies);
            const target = cleanHandle.toLowerCase();
            const userColor =
              target && parsed.meta.black.toLowerCase() === target
                ? ('b' as const)
                : ('w' as const);
            const openingHit = lookupOpeningPrefix(
              parsed.plies.map((p) => p.san),
            );
            await upsertGame(
              {
                id,
                savedAt: new Date().toISOString(),
                pgn: chunk,
                meta: parsed.meta,
                userColor,
                userHandle:
                  cleanHandle ||
                  (userColor === 'w' ? parsed.meta.white : parsed.meta.black),
                resultForUser: resolveResultForUser(
                  parsed.meta.result,
                  userColor,
                ),
                openingEco: parsed.meta.eco || openingHit.eco || '',
                openingName:
                  parsed.meta.opening || openingHit.name || 'Chess Opening',
                totalPlies: parsed.plies.length,
                source: 'pgn',
              },
              { silent: true },
            );
            importedCount++;
          } catch {
            failedCount++;
          }
        }
        if (importedCount === 0) {
          throw new Error('Could not parse any valid games in this multi-game PGN.');
        }
        setError(null);
        setMultiImportMsg(
          `Imported ${importedCount} game${importedCount === 1 ? '' : 's'} into your Archive${failedCount > 0 ? ` (${failedCount} skipped)` : ''}.`,
        );
        return;
      }

      const parsed = parseGamePgn(rawPgn);
      const id = computeGameFingerprint(parsed.meta, parsed.plies);

      const target = cleanHandle.toLowerCase();
      const userColor =
        target && parsed.meta.white.toLowerCase() === target
          ? 'w'
          : target && parsed.meta.black.toLowerCase() === target
            ? 'b'
            : null;

      if (userColor) {
        const openingHit = lookupOpeningPrefix(
          parsed.plies.map((p) => p.san),
        );
        await upsertGame({
          id,
          savedAt: new Date().toISOString(),
          pgn: rawPgn,
          meta: parsed.meta,
          userColor,
          userHandle: cleanHandle,
          resultForUser: resolveResultForUser(parsed.meta.result, userColor),
          openingEco: parsed.meta.eco || openingHit.eco || '',
          openingName:
            parsed.meta.opening || openingHit.name || 'Chess Opening',
          totalPlies: parsed.plies.length,
          source: 'pgn',
        });
      } else {
        registerTempGame(id, rawPgn, parsed.meta);
      }

      setError(null);
      navigate(buildGameReviewUrl(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid PGN');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadAndNavigate(pgnText, handleInput);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPgnText(text);
    await loadAndNavigate(text, handleInput);
  };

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

  const handleImportLibraryFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const err = await importLibraryJson(text);
    setImportError(err);
  };

  const handleOpenFenInPlay = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = fenInput.trim();
    if (!raw) return;
    try {
      const c = new Chess(raw);
      const normalized = c.fen();
      setFenError(null);
      navigate(
        buildForkPlayUrl({
          fen: normalized,
          side: c.turn(),
        }),
      );
    } catch {
      setFenError('Invalid FEN string. Check piece placement and turn.');
    }
  };

  const activeSyncUser = handleInput.trim() || userHandle;

  return (
    <main className="max-w-[1080px] w-full mx-auto px-4 sm:px-8 py-4 sm:py-8 space-y-5 sm:space-y-6">
      <header className="border-b border-[#ede6d6]/[0.09] pb-4 sm:pb-5 space-y-1.5">
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9964a]">
          PGN · ARCHIVES · FEN
        </div>
        <h1 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.02em] text-[#ede6d6]">
          Import &amp; Sync Games
        </h1>
        <p className="text-sm text-[#a89f91]">
          Bring in your Chess.com or Lichess games, paste a PGN, or open a custom FEN position.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#ede6d6]/[0.07] pb-3">
            <h2 className="font-serif text-xl font-medium text-[#ede6d6]">
              Import &amp; Analyze PGN
            </h2>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer">
                <FileUp className="w-3.5 h-3.5 text-[#a89f91]" />
                Upload .pgn
                <input
                  type="file"
                  accept=".pgn,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setPgnText(DEFAULT_GAME_PGN);
                  navigate(buildGameReviewUrl(defaultGameId));
                }}
                className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1.5 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Opera Game
              </button>
            </div>
          </div>

          <div className="hidden md:block">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91] mb-1">
              Your Username (optional — used for archive sync &amp; board side)
            </label>
            <input
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="e.g. your Chess.com or Lichess handle"
              className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-sm text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#a89f91]">
                PGN Text
              </label>
              {pgnText && (
                <button
                  type="button"
                  onClick={() => setPgnText('')}
                  className="min-h-[36px] sm:min-h-0 px-2 text-xs text-[#a89f91] hover:text-[#ede6d6] cursor-pointer"
                >
                  Clear PGN
                </button>
              )}
            </div>
            <textarea
              value={pgnText}
              onChange={(e) => setPgnText(e.target.value)}
              rows={6}
              spellCheck={false}
              placeholder="Paste any standard chess PGN here..."
              className="w-full min-h-[140px] sm:min-h-[220px] px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-xs font-mono text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
            />
          </div>

          {error && (
            <div className="text-xs text-[#e79d92] bg-[#c85a4a]/15 border border-[#c85a4a]/35 rounded-[4px] px-3 py-2">
              {error}
            </div>
          )}

          {multiImportMsg && (
            <div className="flex items-center justify-between gap-2 text-xs text-[#c5d9b8] bg-[#7fa36b]/15 border border-[#7fa36b]/35 rounded-[4px] px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#7fa36b] shrink-0" />
                {multiImportMsg}
              </span>
              <Link
                to="/games"
                className="min-h-[40px] sm:min-h-0 inline-flex items-center px-3 sm:px-2.5 py-2 sm:py-1 rounded-[4px] bg-[#c9964a] text-[#14110e] font-semibold shrink-0"
              >
                Open Archive
              </Link>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-[#14110e] font-semibold text-sm transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Open &amp; Analyze Game
          </button>
        </form>

        <div className="space-y-5 sm:space-y-6 order-first md:order-none">
          <section className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#c9964a]" />
                <h2 className="font-serif text-lg font-medium text-[#ede6d6]">
                  Sync Public Archives
                </h2>
              </div>
              <span className="text-[11px] text-[#756c60] font-mono">
                Saved locally
              </span>
            </div>
            <p className="text-xs text-[#a89f91] leading-relaxed">
              Enter your public Chess.com or Lichess username to sync games to this device.
            </p>

            <div className="md:hidden">
              <input
                type="text"
                aria-label="Chess.com or Lichess username"
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="e.g. your Chess.com or Lichess handle"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSyncing || !activeSyncUser}
                onClick={() => syncChessCom(activeSyncUser)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-45 text-xs font-semibold text-[#14110e] cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                Sync Chess.com
              </button>

              <button
                type="button"
                disabled={isSyncing || !activeSyncUser}
                onClick={() => syncLichess(activeSyncUser)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] disabled:opacity-45 text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#a89f91] ${isSyncing ? 'animate-spin' : ''}`}
                />
                Sync Lichess
              </button>
            </div>

            {!activeSyncUser && (
              <p className="text-[11px] text-[#756c60]">
                Enter a username above or in the field to enable platform sync.
              </p>
            )}

            {syncStatusMessage && (
              <div className="text-xs text-[#c5d9b8] bg-[#7fa36b]/15 border border-[#7fa36b]/30 rounded-[4px] px-3 py-2">
                {syncStatusMessage}
              </div>
            )}
          </section>

          <section className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 sm:p-5 space-y-3">
            <h2 className="font-serif text-lg font-medium text-[#ede6d6]">
              Library Backup{' '}
              <span className="font-mono text-xs text-[#756c60] ml-1">
                ({savedGames.length})
              </span>
            </h2>
            <p className="text-xs text-[#a89f91]">
              Export your entire stored game archive &amp; reviews as JSON, or merge a backup file.
            </p>
            {importError && (
              <div className="text-xs text-[#e79d92] bg-[#c85a4a]/15 border border-[#c85a4a]/35 rounded-[4px] px-3 py-2">
                {importError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportLibrary}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 py-2.5 sm:py-2 px-3 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <label className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 py-2.5 sm:py-2 px-3 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] text-xs font-medium text-[#ede6d6] border border-[#ede6d6]/[0.1] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Import JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportLibraryFile}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          <section className="bg-[#161311] rounded-md border border-[#ede6d6]/[0.09] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#c9964a]" />
              <h2 className="font-serif text-lg font-medium text-[#ede6d6]">
                Load Position (FEN)
              </h2>
            </div>
            <p className="text-xs text-[#a89f91]">
              Paste any FEN position to practice against the computer or explore lines freely.
            </p>
            <form onSubmit={handleOpenFenInPlay} className="flex flex-col sm:flex-row gap-2.5 sm:gap-2">
              <input
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
                className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 px-3 py-2 rounded-[4px] bg-[#12100e] border border-[#ede6d6]/[0.1] text-base sm:text-xs font-mono text-[#ede6d6] placeholder-[#756c60] focus:outline-none focus:border-[#c9964a]"
              />
              <button
                type="submit"
                disabled={!fenInput.trim()}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] disabled:opacity-45 text-sm sm:text-xs font-semibold text-[#14110e] cursor-pointer shrink-0"
              >
                Open in Play
              </button>
            </form>
            {fenError && (
              <p className="text-xs text-[#e79d92]">{fenError}</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};
